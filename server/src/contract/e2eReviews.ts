import 'dotenv/config';
import mongoose from 'mongoose';
import { Learner } from '../models/Learner.js';
import { ReviewRequest } from '../models/Support.js';
import { SkillProfile } from '../models/SkillProfile.js';

/**
 * Walks the review flow: a learner asks, an admin sees the evidence, asks for a second opinion, and decides.
 * Usage: npm run e2e:reviews [-- http://localhost:5000]. Uses learner L004 and restores the level it changes.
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
    const json = (await res.json().catch(() => ({}))) as { data?: any; error?: { message: string; code?: string } };
    return { status: res.status, data: json.data, error: json.error };
  }
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI ?? '');
  const learner = new Client();
  const admin = new Client();
  await learner.call('POST', '/auth/login', { email: 'l004@demo.test', password: PASSWORD, role: 'learner' });
  await admin.call('POST', '/auth/login', { email: 'admin@demo.test', password: PASSWORD, role: 'admin' });

  const l004 = await Learner.findOne({ kitId: 'L004' }).lean();
  const profile = await SkillProfile.findOne({ learnerId: l004!._id }).lean();
  const before = JSON.parse(JSON.stringify(profile));
  const original = profile?.skills.find((s) => s.skillId === 'S02')?.level ?? 0;
  const created: string[] = [];

  const a = await learner.call('POST', '/reviews', { skillId: 'S02', reason: 'My explanation covered complexity and edge cases.' });
  check('learner requests a review', a.status === 201, a.error?.message);
  created.push(a.data.id);
  const mine = await learner.call('GET', '/reviews/me');
  check('the learner sees it as open', mine.data.items.some((r: any) => r.id === a.data.id && r.status === 'open' && r.decision === null));

  check('a learner cannot open the admin review', (await learner.call('GET', `/admin/reviews/${a.data.id}`)).status === 403);
  const d = await admin.call('GET', `/admin/reviews/${a.data.id}`);
  check('admin gets the evidence', d.status === 200 && d.data.skillId === 'S02', d.error?.message);
  check('the evidence has the answer and a rubric result', !!d.data.attempt && d.data.attempt.ticks.length > 0 && typeof d.data.attempt.explanation === 'string', JSON.stringify({ has: !!d.data.attempt, ticks: d.data.attempt?.ticks?.length }));
  check('the evidence shows the current level and score', typeof d.data.currentLevel === 'number' && d.data.attempt?.score !== undefined, `level ${d.data.currentLevel}, score ${d.data.attempt?.score}`);
  check('the evidence uses the pseudonym, not a name', /^Candidate \d{4}$/.test(d.data.pseudonym), d.data.pseudonym);

  const rc = await admin.call('POST', `/admin/reviews/${a.data.id}/recheck`);
  check('a second opinion is returned', rc.status === 200 && typeof rc.data.available === 'boolean', rc.error?.message);
  console.log(`     recheck: ${rc.data?.message} | level ${rc.data?.level} (stored ${d.data.attempt?.level}) | differs ${rc.data?.differs}`);
  const same = await admin.call('GET', `/admin/reviews/${a.data.id}`);
  check('asking for a second opinion changes nothing', same.data.currentLevel === d.data.currentLevel && same.data.status === 'open');

  check('"change" without a level is refused', (await admin.call('PATCH', `/admin/reviews/${a.data.id}`, { resolution: 'Raise it', decision: 'change' })).status === 422);
  check('a level with "confirm" is refused', (await admin.call('PATCH', `/admin/reviews/${a.data.id}`, { resolution: 'Keep it', decision: 'confirm', newLevel: 3 })).status === 422);
  check('a note is required', (await admin.call('PATCH', `/admin/reviews/${a.data.id}`, { resolution: '', decision: 'confirm' })).status === 422);

  const rej = await admin.call('PATCH', `/admin/reviews/${a.data.id}`, { resolution: 'The explanation does not mention complexity.', decision: 'reject' });
  check('reject resolves without changing the level', rej.status === 200 && (await levelNow(l004!._id)) === original);
  check('a resolved review cannot be resolved again', (await admin.call('PATCH', `/admin/reviews/${a.data.id}`, { resolution: 'again', decision: 'confirm' })).status === 409);
  const mine2 = await learner.call('GET', '/reviews/me');
  const seen = mine2.data.items.find((r: any) => r.id === a.data.id);
  check('the learner sees the decision and the reason', seen?.decision === 'reject' && seen?.resolution.includes('complexity'), JSON.stringify(seen));

  const b = await learner.call('POST', '/reviews', { skillId: 'S02', reason: 'Please look at my level again.' });
  created.push(b.data.id);
  const target = Math.min(4, original + 1);
  const ch = await admin.call('PATCH', `/admin/reviews/${b.data.id}`, { resolution: 'Edge cases and complexity were both covered.', decision: 'change', newLevel: target });
  check('change sets the new level', ch.status === 200 && (await levelNow(l004!._id)) === target, `${original} to ${target}`);
  const hist = await SkillProfile.findOne({ learnerId: l004!._id }).lean();
  check('the change adds a growth snapshot', (hist?.snapshots.length ?? 0) > (profile?.snapshots.length ?? 0));
  const audit = await admin.call('GET', '/admin/audit-log?page=1&pageSize=5');
  check('the audit log says what changed', audit.data.items.some((i: any) => i.action === 'resolve-review' && /level \d+ to \d+/.test(i.target)), audit.data.items[0]?.target);

  // Restore
  await SkillProfile.replaceOne({ _id: before._id }, before);
  await ReviewRequest.deleteMany({ _id: { $in: created } });
  check('the level is restored', (await levelNow(l004!._id)) === original);
  await mongoose.disconnect();
  console.log(failed === 0 ? '\nAll review checks passed' : `\n${failed} check(s) failed`);
  process.exit(failed === 0 ? 0 : 1);
}

async function levelNow(id: unknown) {
  const p = await SkillProfile.findOne({ learnerId: id }).lean();
  return p?.skills.find((s) => s.skillId === 'S02')?.level ?? 0;
}

main().catch((err) => { console.error(err); process.exit(1); });
