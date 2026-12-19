import 'dotenv/config';
import mongoose from 'mongoose';
import { Challenge } from '../models/Challenge.js';
import { GeneratedChallenge } from '../models/GeneratedChallenge.js';
import { runCode } from '../services/runner/runner.js';
import { verifyDraft, type CodeDraft } from '../services/generation/codeChallenge.js';

/**
 * Generates code tasks with the live model, checks that the server verifies them, and walks the review step.
 * Usage: npm run e2e:challenges [-- http://localhost:5000]. The approved test task is removed again at the end.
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
  const admin = new Client();
  const learner = new Client();
  check('admin signs in', (await admin.call('POST', '/auth/login', { email: 'admin@demo.test', password: PASSWORD, role: 'admin' })).status === 200);
  await learner.call('POST', '/auth/login', { email: 'l006@demo.test', password: PASSWORD, role: 'learner' });
  check('a learner cannot generate tasks', (await learner.call('POST', '/admin/challenges/generate', { skillId: 'S02', difficulty: 2 })).status === 403);
  check('a learner cannot list or approve', (await learner.call('GET', '/admin/challenges/generated')).status === 403);

  const made: string[] = [];
  let approvedChallenge: string | null = null;
  for (const difficulty of [1, 2, 3]) {
    const r = await admin.call('POST', '/admin/challenges/generate', { skillId: 'S02', difficulty });
    if (r.status !== 201) { check(`generate difficulty ${difficulty}`, false, `${r.status} ${r.error?.message}`); continue; }
    const g = r.data;
    made.push(g.id);
    const bad = g.checks.filter((c: { ok: boolean }) => !c.ok).map((c: { name: string; detail: string }) => `${c.name} (${c.detail})`);
    console.log(`     d${difficulty}: ${g.title} | ${g.entry} | ${g.status} | ${g.tests.length} tests`);
    console.log(`        ${g.prompt.slice(0, 170)}`);
    if (bad.length) console.log(`        failed: ${bad.join('; ')}`);
    check(`d${difficulty}: the server ran the checks`, g.checks.length >= 9, `${g.checks.length} checks`);
    check(`d${difficulty}: status matches the checks`, (g.status === 'pending-review') === (bad.length === 0));
    if (g.status === 'pending-review') {
      // Independent re-verification straight from the stored draft.
      const doc = await GeneratedChallenge.findById(g.id).lean();
      const again = await verifyDraft(doc!.draft as CodeDraft, runCode);
      check(`d${difficulty}: checks pass again when re-run`, again.ok);
      if (!approvedChallenge) {
        const ap = await admin.call('POST', `/admin/challenges/generated/${g.id}/approve`);
        check('approving copies it into the bank', ap.status === 200 && ap.data.status === 'approved' && !!ap.data.challengeId, ap.error?.message);
        approvedChallenge = ap.data?.challengeId ?? null;
        const row = approvedChallenge ? await Challenge.findById(approvedChallenge).lean() : null;
        check('the bank item is marked generated and has hidden tests', !!row && row.generated === true && (row.hiddenTests?.length ?? 0) >= 6);
        const twice = await admin.call('POST', `/admin/challenges/generated/${g.id}/approve`);
        check('approving twice is refused', twice.status === 409, twice.error?.code);
      }
    } else {
      const ap = await admin.call('POST', `/admin/challenges/generated/${g.id}/approve`);
      check(`d${difficulty}: a task that failed verification cannot be approved`, ap.status === 409, ap.error?.code);
    }
  }
  check('at least one generated task passed every server check', (await GeneratedChallenge.countDocuments({ _id: { $in: made }, status: { $in: ['pending-review', 'approved'] } })) >= 1);

  const toReject = made.length ? await GeneratedChallenge.findOne({ _id: { $in: made }, status: 'pending-review' }).lean() : null;
  if (toReject) {
    const rj = await admin.call('POST', `/admin/challenges/generated/${toReject._id}/reject`, { note: 'test rejection' });
    check('a reviewer can reject with a note', rj.status === 200 && rj.data.status === 'rejected');
  }
  const list = await admin.call('GET', '/admin/challenges/generated');
  check('the list returns the generated tasks', list.status === 200 && list.data.items.length >= made.length);
  const audit = await admin.call('GET', '/admin/audit-log?page=1&pageSize=10');
  check('approval is in the audit log', audit.data?.items?.some((i: { action: string }) => i.action === 'approve-challenge'));

  // Cleanup: the test task must not stay in the bank.
  if (approvedChallenge) await Challenge.deleteOne({ _id: approvedChallenge });
  await GeneratedChallenge.deleteMany({ _id: { $in: made } });
  await mongoose.disconnect();
  console.log(failed === 0 ? '\nAll code-challenge generation checks passed' : `\n${failed} check(s) failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => { console.error(err); process.exit(1); });
