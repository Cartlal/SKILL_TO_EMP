import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { computeFlags } from './flags.js';
import { codeFingerprint, explanationMentionsCode } from './fingerprint.js';

const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const a = `function sumEven(nums) {\n  // add up the evens\n  return nums.filter((n) => n % 2 === 0).reduce((t, n) => t + n, 0);\n}`;
const renamed = `function total(list) {\n  return list.filter((x) => x % 2 === 0).reduce((acc, x) => acc + x, 0); // done\n}`;
const different = `function sumEven(nums) {\n  let s = 0;\n  for (const n of nums) { if (n % 2 === 0) s += n; }\n  return s;\n}`;

test('renamed variables, spacing and comments give the same fingerprint', () => {
  assert.equal(codeFingerprint(a, sha), codeFingerprint(renamed, sha));
});

test('a genuinely different solution gets a different fingerprint', () => {
  assert.notEqual(codeFingerprint(a, sha), codeFingerprint(different, sha));
});

test('code too short to compare fairly has no fingerprint', () => {
  assert.equal(codeFingerprint('return 1;', sha), null);
});

test('an explanation that names something from the code passes the mention check', () => {
  assert.equal(explanationMentionsCode('I filter the nums array and keep evens', a), true);
  assert.equal(explanationMentionsCode('It is a good and clean solution overall really', a), false);
});

test('typing, similarity and mention flags read in plain words', () => {
  const flags = computeFlags({
    type: 'code', secondsTaken: 300, signals: { keystrokes: 120, corrections: 0 }, similarLearners: 2, explanationMentionsCode: false
  });
  assert.deepEqual(flags, [
    'Long answer typed in one run with almost no corrections',
    "Code has the same shape as 2 other learners' answers",
    'The explanation does not mention anything from the code'
  ]);
  assert.deepEqual(computeFlags({ type: 'code', secondsTaken: 300, signals: { keystrokes: 120, corrections: 9 } }), []);
});
