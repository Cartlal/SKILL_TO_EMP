import assert from 'node:assert/strict';
import { test } from 'node:test';
import { excerptAround, pickLine, questionFor, shouldSpotCheck, spotCheckPassed } from './question.js';

const code = `function sumEven(nums) {\n  // add the evens\n  let total = 0;\n  for (const n of nums) {\n    if (n % 2 === 0) total += n;\n  }\n  return total;\n}`;

test('the asked line is a working line, never a brace, signature or comment', () => {
  const line = pickLine(code);
  assert.ok(line);
  assert.match(line.text, /n % 2 === 0/);
  assert.equal(line.no, 5);
});

test('a one-line function with its body can still be asked about', () => {
  const line = pickLine('async function f(ids){ const r = await Promise.all(ids.map((id) => get(id))); return r; }');
  assert.equal(line?.no, 1);
});

test('the same code always asks the same question', () => {
  assert.deepEqual(pickLine(code), pickLine(code));
});

test('code with no working line gives no question', () => {
  assert.equal(pickLine('function f() {\n}\n'), null);
});

test('the excerpt marks the asked line and stays inside the file', () => {
  const ex = excerptAround(code, 5);
  assert.equal(ex.filter((l) => l.asked).length, 1);
  assert.equal(excerptAround(code, 1)[0]?.no, 1);
  assert.ok(questionFor({ no: 5, text: 'x' }).includes('line 5'));
});

test('a check is asked for strong, jumped or flagged correct code answers only', () => {
  const base = { type: 'code', correct: true, level: 2, previousLevel: 2, flagged: false };
  assert.equal(shouldSpotCheck(base), false);
  assert.equal(shouldSpotCheck({ ...base, level: 3 }), true);
  assert.equal(shouldSpotCheck({ ...base, level: 2, previousLevel: 0 }), true);
  assert.equal(shouldSpotCheck({ ...base, flagged: true }), true);
  assert.equal(shouldSpotCheck({ ...base, level: 4, correct: false }), false);
  assert.equal(shouldSpotCheck({ ...base, level: 4, type: 'mcq' }), false);
});

test('a pass needs one point across the two criteria', () => {
  assert.equal(spotCheckPassed([{ met: 'yes' }, { met: 'no' }]), true);
  assert.equal(spotCheckPassed([{ met: 'partial' }, { met: 'partial' }]), true);
  assert.equal(spotCheckPassed([{ met: 'partial' }, { met: 'no' }]), false);
});
