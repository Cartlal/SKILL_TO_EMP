import { z } from 'zod';
import type { RunOutcome, RunRequest } from '../runner/runner.js';

/**
 * Model-written code tasks and the checks that decide whether one may reach a person for review.
 * Hidden tests grade learners with no one reading the code, so a wrong test would fail an honest
 * learner. These checks make a wrong test unlikely; the review step catches what they cannot.
 */

const testSchema = z.object({
  args: z.array(z.unknown()).max(4),
  expected: z.unknown(),
  label: z.string().min(3).max(80)
});

export const draftSchema = z.object({
  title: z.string().min(3).max(80),
  prompt: z.string().min(40).max(1200),
  entry: z.string().regex(/^[A-Za-z_$][\w$]{2,40}$/),
  starterCode: z.string().min(10).max(600),
  tests: z.array(testSchema).min(6).max(12),
  /** Extra inputs, without expected values. Two independent solutions must agree on them. */
  probes: z.array(z.array(z.unknown()).max(4)).min(4).max(10),
  solutionA: z.string().min(20).max(2500),
  solutionB: z.string().min(20).max(2500)
});
export type CodeDraft = z.infer<typeof draftSchema>;

export interface Check { name: string; ok: boolean; detail: string }
type Run = (req: RunRequest) => Promise<RunOutcome>;

const json = (v: unknown) => JSON.stringify(v);
const sameJson = (a: unknown, b: unknown) => json(a) === json(b);

/** Values that cannot be compared fairly: objects with 2 or more keys (key order) and non-integers (rounding). */
export function unsafeExpected(value: unknown): string | null {
  if (typeof value === 'number' && !Number.isInteger(value)) return 'a decimal number';
  if (Array.isArray(value)) {
    for (const v of value) { const bad = unsafeExpected(v); if (bad) return bad; }
    return null;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value);
    if (entries.length > 1) return 'an object with several keys';
    for (const [, v] of entries) { const bad = unsafeExpected(v); if (bad) return bad; }
  }
  return null;
}

const defines = (code: string, name: string) => new RegExp(`(function\\s+${name}\\b|(const|let|var)\\s+${name}\\s*=)`).test(code);

/**
 * Runs every check. `ok` is true only when all pass. Nothing here trusts the model: the reference
 * solutions are executed in the same sandbox learners use, and compared with each other.
 */
export async function verifyDraft(draft: CodeDraft, run: Run): Promise<{ ok: boolean; checks: Check[] }> {
  const checks: Check[] = [];
  const add = (name: string, ok: boolean, detail = '') => { checks.push({ name, ok, detail }); return ok; };

  add('Function named in the task and in every code block', [draft.starterCode, draft.solutionA, draft.solutionB].every((c) => defines(c, draft.entry)) && draft.prompt.includes(draft.entry), draft.entry);
  const roundTrips = draft.tests.every((t) => sameJson(JSON.parse(json(t.args)), t.args) && sameJson(JSON.parse(json(t.expected ?? null)), t.expected ?? null));
  add('Inputs and expected values are plain data', roundTrips);
  const unsafe = draft.tests.map((t) => unsafeExpected(t.expected)).find(Boolean) ?? null;
  add('Expected values are safe to compare (no decimals, no multi-key objects)', unsafe === null, unsafe ?? '');
  add('Expected values are not all the same', new Set(draft.tests.map((t) => json(t.expected ?? null))).size >= 3, '');
  add('Test labels are unique', new Set(draft.tests.map((t) => t.label)).size === draft.tests.length, '');
  if (checks.some((c) => !c.ok)) return { ok: false, checks };

  const tests = draft.tests.map((t) => ({ args: t.args, expected: t.expected ?? null, label: { en: t.label } }));
  const probes = draft.probes.map((args, i) => ({ args, expected: null, label: { en: `probe ${i + 1}` } }));
  const base = { harness: '', entry: draft.entry };

  const a = await run({ ...base, code: draft.solutionA, tests, collect: true });
  add('Solution A passes every test', a.passed === a.total && a.stopped === null, `${a.passed} of ${a.total}${a.failedLabels.length ? `; failed: ${a.failedLabels.join(', ')}` : ''}`);
  const b = await run({ ...base, code: draft.solutionB, tests, collect: true });
  add('Independent solution B passes every test', b.passed === b.total && b.stopped === null, `${b.passed} of ${b.total}${b.failedLabels.length ? `; failed: ${b.failedLabels.join(', ')}` : ''}`);

  const pa = await run({ ...base, code: draft.solutionA, tests: probes, collect: true });
  const pb = await run({ ...base, code: draft.solutionB, tests: probes, collect: true });
  const disagree = probes.map((_, i) => i).filter((i) => !sameJson(pa.values?.[i], pb.values?.[i]));
  add('Solutions A and B agree on extra inputs', pa.stopped === null && pb.stopped === null && disagree.length === 0, disagree.length ? `differ on probe ${disagree.map((i) => i + 1).join(', ')}` : `${probes.length} inputs`);
  add('Probe outputs are safe to compare', (pa.values ?? []).every((v) => unsafeExpected(v) === null), '');

  const again = await run({ ...base, code: draft.solutionA, tests, collect: true });
  add('Same result on a second run (no randomness or time)', sameJson(a.values, again.values), '');

  const stub = await run({ ...base, code: draft.starterCode, tests });
  add('Starter code does not already pass', stub.passed < Math.ceil(stub.total / 2), `${stub.passed} of ${stub.total} pass before any work`);

  return { ok: checks.every((c) => c.ok), checks };
}

export const CODE_SYSTEM = [
  'You write one small JavaScript coding task for a skills assessment, with hidden tests and two independent reference solutions.',
  'Rules for the task: one pure function that takes JSON data and returns JSON data. No input or output, no network, no randomness, no dates, no classes. Synchronous only.',
  'Return only integers, strings, booleans, null and arrays. Never return decimals. Never return an object with two or more keys, because key order would make correct answers fail.',
  'If the order of a returned array matters, the prompt must state the order exactly (for example "sorted from low to high").',
  'Keep the prompt under 900 characters. The prompt must name the function and describe every input and the exact result, including what to return for empty or missing input. A learner reading only the prompt must be able to get every test right.',
  'Tests: 6 to 12, each with args (an array), expected, and a short unique label. Include at least one empty or minimal case, one ordinary case, and one tricky case. Do not repeat the same expected value for every test.',
  'probes: 4 to 10 more argument lists, with no expected value, including odd inputs the tests do not cover.',
  'solutionA and solutionB: two complete, correct implementations written in different styles (for example a loop and a reduce). Each defines the function by the same name.',
  'starterCode: the function signature with a comment and no solution.',
  'Reply with JSON only: {"title":string,"prompt":string,"entry":string,"starterCode":string,"tests":[{"args":[],"expected":any,"label":string}],"probes":[[]],"solutionA":string,"solutionB":string}'
].join('\n');

export const DIFFICULTY_NOTES: Record<number, string> = {
  1: 'Difficulty 1 of 5: one loop or one array method, a single idea.',
  2: 'Difficulty 2 of 5: arrays and objects, two steps, a simple edge case.',
  3: 'Difficulty 3 of 5: combine two ideas (for example grouping then counting), several edge cases.',
  4: 'Difficulty 4 of 5: a small algorithm with a trap in the edge cases.',
  5: 'Difficulty 5 of 5: a harder algorithm, still under 25 lines of solution code.'
};
