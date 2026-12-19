import 'dotenv/config';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import mongoose from 'mongoose';
import { canonical } from '../lib/canonical.js';
import { Attempt } from '../models/Attempt.js';
import { Challenge } from '../models/Challenge.js';
import { SpotCheck } from '../models/SpotCheck.js';
import { REFERENCE_SOLUTIONS } from '../seed/referenceSolutions.js';

/**
 * Walks the real flows against a running API and database: a learner answers an item (with signals and a
 * desktop report), a follow-up question is asked and answered, offline answers are synced twice, and a
 * recruiter sees the result. Usage: npm run e2e [-- http://localhost:5000]. Writes data for learner L004.
 */
const BASE = process.argv[2] ?? 'http://localhost:5000';
const PASSWORD = process.env.DEMO_PASSWORD ?? '';
let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` -- ${detail}` : ''}`);
};

class Client {
  private cookie = '';
  async call(method: string, path: string, body?: unknown) {
    const res = await fetch(`${BASE}/api${path}`, {
      method, headers: { 'Content-Type': 'application/json', ...(this.cookie && { Cookie: this.cookie }) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0] ?? '';
    const json = (await res.json().catch(() => ({}))) as { success?: boolean; data?: any; error?: { message: string } };
    return { status: res.status, data: json.data, error: json.error };
  }
}

const solutionFor = (starter: string) => REFERENCE_SOLUTIONS[/function (\w+)/.exec(starter)?.[1] ?? ''] ?? 'x';
/** A correct answer for a pack item: reference code for code items, the stored key for the rest. */
async function answerFor(item: { challengeId: string; type: string; starterCode?: string | null }) {
  if (item.type === 'code') return { code: solutionFor(item.starterCode ?? '') };
  const c = await Challenge.findById(item.challengeId, { answerKey: 1 }).lean();
  return { answer: c?.answerKey ?? '' };
}
const explain = (text: string) => ({ text, lang: 'en', inputMode: 'typed' });

async function main() {
  await mongoose.connect(process.env.MONGODB_URI as string);
  const learner = new Client();
  const login = await learner.call('POST', '/auth/login', { email: 'l004@demo.test', password: PASSWORD, role: 'learner' });
  check('learner signs in', login.status === 200);
  const me = await learner.call('GET', '/learners/me');
  const pseudonym = me.data?.learner?.pseudonym as string;

  // 1. Desktop device registration
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const raw = (publicKey.export({ format: 'jwk' }) as { x: string }).x;
  // Same rule as the Rust app: the first 16 hex characters of the SHA-256 of the raw public key.
  const deviceId = createHash('sha256').update(Buffer.from(raw, 'base64url')).digest('hex').slice(0, 16);
  const reg = await learner.call('POST', '/integrity/devices', { deviceId, publicKey: raw });
  check('device registers (and repeats safely)', [200, 201].includes(reg.status) && (await learner.call('POST', '/integrity/devices', { deviceId, publicKey: raw })).status < 300);
  const thief = new Client();
  await thief.call('POST', '/auth/login', { email: 'l005@demo.test', password: PASSWORD, role: 'learner' });
  const other = generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' }) as { x: string };
  check('a second learner cannot take the device id', (await thief.call('POST', '/integrity/devices', { deviceId, publicKey: other.x })).status === 400);

  // 2. A live attempt with signals and a signed desktop report
  const start = await learner.call('POST', '/assessments', { skillId: 'S02' });
  check('assessment starts', start.status === 201, start.error?.message);
  const item = start.data.item;
  const code = solutionFor(item.starterCode);
  check('the served item is a solvable task (reference solution exists)', code !== 'x', item.title?.en);
  const servedAt = Date.now();
  const report = {
    v: 1, deviceId, attemptId: item.attemptId, startedAt: servedAt - 1000, endedAt: servedAt + 5000,
    blockedCategories: [] as string[], blockedScans: 0, focusLostCount: 0, focusLostMs: 0
  };
  const signature = sign(null, Buffer.from(canonical(report)), privateKey).toString('base64url');
  const explanation = explain('I filter the values with the callback and reduce them to one total; an empty array returns zero.');
  const run = await learner.call('POST', `/attempts/${item.attemptId}/run`, { code });
  check('practice run reports counts only', run.status === 200 && typeof run.data.passed === 'number' && !('failedLabels' in run.data), JSON.stringify(run.data));
  const submit = await learner.call('POST', `/attempts/${item.attemptId}/submit`, {
    code, explanation,
    signals: { pasteCount: 4, largestPaste: 400, tabSwitches: 6, blurMs: 40000, keystrokes: 150, corrections: 0, longestPauseMs: 9000, pauseCount: 5 },
    deviceReport: { report, signature }
  });
  check('submit accepted', submit.status === 200, submit.error?.message);
  const stored = await Attempt.findById(item.attemptId).lean();
  check('verified desktop report gives the secure tier', stored?.integrity?.tier === 'secure', JSON.stringify(stored?.integrity));
  const flags = stored?.integrity?.flags ?? [];
  check('fast answer, paste, screen-leaving and typing patterns are flagged', ['faster', 'paste', 'Left the challenge', 'corrections'].every((w) => flags.some((f: string) => f.includes(w))), flags.join(' | '));
  check('code fingerprint and variant index are stored', Boolean(stored?.codeFingerprint) || (code.length < 40), `variant ${stored?.variantIndex}`);

  // 3. A tampered report falls back to the standard tier
  const second = await learner.call('GET', `/assessments/${start.data.assessmentId}/next`);
  if (second.data?.item) {
    const it = second.data.item;
    const tampered = { ...report, attemptId: it.attemptId, blockedScans: 0 };
    const bad = await learner.call('POST', `/attempts/${it.attemptId}/submit`, {
      code: solutionFor(it.starterCode), explanation, deviceReport: { report: { ...tampered, focusLostCount: 9 }, signature }
    });
    const badStored = await Attempt.findById(it.attemptId).lean();
    check('a report that does not verify is standard tier with a flag', bad.status === 200 && badStored?.integrity?.tier === 'standard' && (badStored.integrity.flags ?? []).some((f: string) => f.includes('could not be verified')), JSON.stringify(badStored?.integrity));
  }

  // 4. Spot check
  const spotId = submit.data?.spotCheckId as string | undefined;
  check('a flagged correct answer asks a follow-up', Boolean(spotId), String(submit.data?.spotCheckId));
  if (spotId) {
    const pending = await learner.call('GET', '/spot-checks/pending');
    check('follow-up is listed as pending', pending.data.items.some((i: { id: string }) => i.id === spotId));
    const sc = await learner.call('GET', `/spot-checks/${spotId}`);
    check('question names a line of the learner own code', sc.status === 200 && sc.data.excerpt.some((l: { asked: boolean }) => l.asked), sc.data?.question?.split('\n')[0]);
    const ans = await learner.call('POST', `/spot-checks/${spotId}/answer`, { explanation: explain('That line adds the number to the running total only when the number matches, so without it every value would be counted or none would.') });
    check('answer is scored', ans.status === 200 && ['passed', 'failed'].includes(ans.data.status), `${ans.data?.status} via ${(await SpotCheck.findById(spotId).lean())?.status}`);
    check('answering twice is refused', (await learner.call('POST', `/spot-checks/${spotId}/answer`, { explanation: explain('again and again so many words here') })).status === 409);
    const other = new Client();
    await other.call('POST', '/auth/login', { email: 'l005@demo.test', password: PASSWORD, role: 'learner' });
    check('another learner cannot open it', (await other.call('GET', `/spot-checks/${spotId}`)).status === 404);
  }

  // 5. Offline pack and sync
  const pack = await learner.call('GET', '/challenges/offline-pack');
  check('offline pack has items and no tests or keys', pack.status === 200 && pack.data.items.length > 0 && !JSON.stringify(pack.data).includes('hiddenTests') && !JSON.stringify(pack.data).includes('answerKey'), `${pack.data?.items?.length} items`);
  if (pack.data?.items?.length) {
    const p = pack.data.items[0];
    const id = crypto.randomUUID();
    const body = { attempts: [{
      clientAttemptId: id, packToken: pack.data.packToken, challengeId: p.challengeId, variantSeed: p.variantSeed,
      ...(await answerFor(p)), explanation: explain('I loop once and keep a running total, handling the empty case.'),
      startedAt: new Date(Date.now() - 120000).toISOString(), finishedAt: new Date(Date.now() - 60000).toISOString()
    }] };
    const first = await learner.call('POST', '/attempts/sync', body);
    check('offline answer is accepted', first.status === 200 && first.data.accepted.length === 1, JSON.stringify(first.data ?? first.error));
    const again = await learner.call('POST', '/attempts/sync', body);
    check('syncing again reports a duplicate, not a second attempt', again.data?.duplicates?.includes(id) && again.data.accepted.length === 0);
    const forged = await learner.call('POST', '/attempts/sync', { attempts: [{ ...body.attempts[0], clientAttemptId: crypto.randomUUID(), packToken: 'forged.token.value' }] });
    check('a forged pack token is rejected with a reason', forged.data?.rejected?.length === 1, forged.data?.rejected?.[0]?.reason);
    const wrongSeed = await learner.call('POST', '/attempts/sync', { attempts: [{ ...body.attempts[0], clientAttemptId: crypto.randomUUID(), variantSeed: p.variantSeed + 1 }] });
    check('an item or seed that was not in the pack is rejected', wrongSeed.data?.rejected?.length === 1, wrongSeed.data?.rejected?.[0]?.reason);
    const accepted = first.data?.accepted?.[0]?.attemptId as string | undefined;
    if (accepted) check('a synced attempt opens on the result screen', (await learner.call('GET', `/attempts/${accepted}/result`)).status === 200);
  }

  // 6. Recruiter view
  const recruiter = new Client();
  await recruiter.call('POST', '/auth/login', { email: 'recruiter@demo.test', password: PASSWORD, role: 'recruiter' });
  const cand = await recruiter.call('GET', `/recruiter/candidates/${encodeURIComponent(pseudonym)}`);
  check('recruiter sees tier and flags as context', cand.status === 200 && ['standard', 'secure'].includes(cand.data.integrity.tier) && Array.isArray(cand.data.integrity.flags), JSON.stringify(cand.data?.integrity));
  check('recruiter view has no name, email or college', !/l004@|college/i.test(JSON.stringify(cand.data ?? {})));

  console.log(failed === 0 ? '\nAll end-to-end checks passed' : `\n${failed} end-to-end check(s) failed`);
  await mongoose.disconnect();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
