import 'dotenv/config';
import { ROUTES, type RouteSpec } from './routes.js';

/**
 * Calls every route in the registry against a running API, signed in with the right role, and
 * checks the status and the X-Stub header. Usage: npm run smoke [-- http://localhost:5000]
 */
const BASE = process.argv[2] ?? 'http://localhost:5000';
const PASSWORD = process.env.DEMO_PASSWORD ?? '';
const ACCOUNTS = { learner: 'l004@demo.test', recruiter: 'recruiter@demo.test', institution: 'institution@demo.test', admin: 'admin@demo.test' } as const;

const SAMPLE_PARAMS: Record<string, string> = {
  id: '64b000000000000000000a01', skillId: 'S02', n: '2', pseudonym: 'Candidate 4821'
};
const SAMPLE_BODIES: Record<string, unknown> = {
  'post /auth/login': { email: ACCOUNTS.learner, password: PASSWORD, role: 'learner' },
  'patch /learners/me': { lang: 'kn' },
  'post /reviews': { skillId: 'S02', reason: 'My explanation covered complexity.' },
  'post /assessments': { skillId: 'S02' },
  'post /attempts/:id/run': { code: 'async function fetchTotals(ids) { return 0; }' },
  'post /attempts/:id/submit': { code: 'x', explanation: { text: 'I use Promise.all', lang: 'en', inputMode: 'typed' } },
  'post /attempts/sync': { attempts: [{ clientAttemptId: '0b0c5a6e-0000-4000-8000-000000000001', packToken: 't', challengeId: 'C-S02-001', variantSeed: 1, code: 'x', startedAt: '2026-12-20T08:00:00.000Z', finishedAt: '2026-12-20T08:10:00.000Z' }] },
  'post /integrity/devices': { deviceId: '0123456789abcdef', publicKey: '83q897FYXs7e39fiZuNOfjVylovmC6n-x8dA_NITOoc' },
  'post /spot-checks/:id/answer': { explanation: { text: 'It keeps only the even numbers.', lang: 'en', inputMode: 'typed' } },
  'post /learning/checks/:id/answer': { stage: 1, text: 'x' },
  'post /projects': { repoUrl: 'https://github.com/asha-demo/shop-inventory' },
  'post /projects/:id/answers': { questionN: 1, skip: true },
  'post /projects/:id/live-change/submit': { code: 'x' },
  'post /admin/credentials/:id/revoke': { reason: 'issued in error' },
  // The demo email is taken, so the route is reached and refused with 409 and no account is created.
  'post /auth/register': { displayName: 'Smoke Test', email: 'l004@demo.test', password: 'smoke-test-1234', lang: 'en', acceptTerms: true },
  // PDF bytes claimed as a PNG: refused with 400 before any model call.
  'post /profile/resume-scan': { mimeType: 'image/png', dataBase64: 'JVBERi0xLjQK'.repeat(10) },
  // A username that does not exist keeps the smoke run from spending GitHub's rate limit on a real listing.
  'post /profile/github-import': { username: 'no-such-user-udyog-setu-smoke-0000' },
  'post /jobs/:id/apply': { note: 'I would like to apply.', shareContact: true },
  'post /recruiter/search': { roleId: 'J02', skills: [{ skillId: 'S02', minLevel: 2 }], need: 'JS developer who speaks Kannada' },
  'post /recruiter/shortlist': { roleId: 'J02', pseudonym: 'Candidate 4821' },
  'patch /admin/reviews/:id': { resolution: 'Level confirmed after review' },
  // An unknown skill keeps the smoke run from spending model calls; the route is still reached and guarded.
  'post /admin/challenges/generate': { skillId: 'S99', difficulty: 1 },
  'post /admin/challenges/generated/:id/reject': { note: 'not needed' }
};

const STATEFUL = new Set([
  'post /jobs/:id/apply', 'post /applications/:id/withdraw',
  'post /profile/resume-scan', 'post /profile/github-import',
  'post /auth/register', 'post /roadmaps/me/weeks/:n/milestone', 'post /credentials', 'post /projects/:id/live-change/start', 'post /projects/:id/live-change/submit', 'post /admin/challenges/generate'
]);

/** Picks a valid sample for each path parameter, by route family. */
function sampleParam(path: string, key: string): string {
  if (path.startsWith('/roles/')) return 'J02';
  // Never revoke the demo credential: an unknown id still proves the route is reachable and guarded.
  if (path.includes('/revoke')) return 'cred_000000';
  if (path.startsWith('/verify/') || path.includes('credentials/:id')) return 'cred_8f2a91';
  return SAMPLE_PARAMS[key] ?? 'x';
}

const fillPath = (path: string) =>
  path.replace(/:(\w+)/g, (_m, key: string) => encodeURIComponent(sampleParam(path, key)));

async function signIn(role: keyof typeof ACCOUNTS): Promise<string> {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: ACCOUNTS[role], password: PASSWORD, role })
  });
  if (!res.ok) throw new Error(`Sign-in as ${role} failed: ${res.status}`);
  return (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
}

function cookieFor(spec: RouteSpec, cookies: Record<string, string>): string | undefined {
  if (spec.access === 'public') return undefined;
  return spec.access === 'any' ? cookies.learner : cookies[spec.access[0] ?? 'learner'];
}

async function main(): Promise<void> {
  const cookies: Record<string, string> = {};
  for (const role of Object.keys(ACCOUNTS) as (keyof typeof ACCOUNTS)[]) cookies[role] = await signIn(role);
  let failures = 0;
  for (const spec of ROUTES.filter((r) => !['/auth/logout', '/auth/forgot-password'].includes(r.path))) {
    const body = SAMPLE_BODIES[`${spec.method} ${spec.path}`];
    const cookie = cookieFor(spec, cookies);
    const res = await fetch(`${BASE}/api${fillPath(spec.path)}`, {
      method: spec.method.toUpperCase(),
      headers: { 'content-type': 'application/json', ...(cookie && { cookie }) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const expected = spec.stubStatus ?? 200;
    // Live routes that depend on the learner's state may refuse with 400 or 409: reachable and guarded.
    const stateRefusal = spec.status === 'live' && STATEFUL.has(`${spec.method} ${spec.path}`) && [400, 404, 409].includes(res.status);
    // A live route given a sample id that does not exist answers 404: reachable and guarded.
    const liveMissingId = spec.status === 'live' && spec.path.includes(':') && res.status === 404;
    const good = (res.status === expected || liveMissingId || stateRefusal) && (spec.status === 'live' || res.headers.has('x-stub'));
    if (!good) failures += 1;
    const note = good ? '' : `  <- expected ${expected}: ${(await res.text()).slice(0, 160)}`;
    console.log(`${good ? 'ok  ' : 'FAIL'} ${res.status} ${spec.method.toUpperCase().padEnd(6)} ${spec.path}${note}`);
  }
  console.log(`\n${ROUTES.length - 2 - failures} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
}

void main();
