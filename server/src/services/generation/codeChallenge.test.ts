import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runCode } from '../runner/runner.js';
import { draftSchema, unsafeExpected, verifyDraft, type CodeDraft } from './codeChallenge.js';

const cases: [unknown[], unknown, string][] = [
  [[[1, 2, 3, 4]], 6, 'mixed numbers'],
  [[[]], 0, 'empty list'],
  [[[-2, -3]], -2, 'negative numbers'],
  [[[1, 3, 5]], 0, 'no even numbers'],
  [[[2, 2, 2]], 6, 'repeated values'],
  [[[10, 7, 8]], 18, 'larger values']
];

const good: CodeDraft = {
  title: 'Total of even numbers',
  prompt: 'Write sumEven(nums). Return the sum of the even numbers in the array, and 0 for an empty array.',
  entry: 'sumEven',
  starterCode: 'function sumEven(nums) {\n  // your code\n}\n',
  tests: cases.map(([args, expected, label]) => ({ args, expected, label })),
  probes: [[[0]], [[1]], [[-4, 4]], [[100, 1, 1]]],
  solutionA: 'function sumEven(nums){ let t=0; for (const n of nums) if (n%2===0) t+=n; return t; }',
  solutionB: 'function sumEven(nums){ return nums.filter(n=>n%2===0).reduce((a,b)=>a+b,0); }'
};

const failing = (r: { checks: { name: string; ok: boolean }[] }) => r.checks.filter((c) => !c.ok).map((c) => c.name);

test('a correct task with two agreeing solutions passes every check', async () => {
  const r = await verifyDraft(good, runCode);
  assert.deepEqual(failing(r), []);
  assert.equal(r.ok, true);
});

test('a wrong expected value is caught because both solutions disagree with it', async () => {
  const bad = { ...good, tests: good.tests.map((t, i) => (i === 0 ? { ...t, expected: 7 } : t)) };
  const r = await verifyDraft(bad, runCode);
  assert.equal(r.ok, false);
  assert.ok(failing(r).includes('Solution A passes every test'));
  assert.ok(failing(r).includes('Independent solution B passes every test'));
});

test('two solutions that differ on an extra input are rejected', async () => {
  const bad = { ...good, solutionB: 'function sumEven(nums){ return nums.filter(n=>n>0 && n%2===0).reduce((a,b)=>a+b,0); }' };
  const r = await verifyDraft(bad, runCode);
  assert.equal(r.ok, false);
  assert.ok(failing(r).some((n) => /B passes|agree/.test(n)));
});

test('a starter that already passes the tests is rejected', async () => {
  const r = await verifyDraft({ ...good, starterCode: good.solutionA }, runCode);
  assert.equal(r.ok, false);
  assert.ok(failing(r).some((n) => /Starter/.test(n)));
});

test('values that cannot be compared fairly are refused before running anything', async () => {
  assert.equal(unsafeExpected(0.5), 'a decimal number');
  assert.equal(unsafeExpected({ a: 1, b: 2 }), 'an object with several keys');
  assert.equal(unsafeExpected({ a: [1, 2] }), null);
  const r = await verifyDraft({ ...good, tests: good.tests.map((t, i) => (i === 0 ? { ...t, expected: 6.5 } : t)) }, runCode);
  assert.equal(r.ok, false);
  assert.equal(r.checks.length <= 5, true);
});

test('the function name must appear in the prompt and in all code', async () => {
  const r = await verifyDraft({ ...good, prompt: 'Write a function that adds up the even numbers in the list given to you.' }, runCode);
  assert.equal(r.ok, false);
});

test('the draft shape needs at least six tests and four probes', () => {
  assert.equal(draftSchema.safeParse({ ...good, tests: good.tests.slice(0, 3) }).success, false);
  assert.equal(draftSchema.safeParse(good).success, true);
});
