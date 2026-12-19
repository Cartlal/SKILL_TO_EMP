import assert from 'node:assert/strict';
import { test } from 'node:test';
import { displayDifficulty, pickNext, shouldStop, updateTheta, warmStart } from './engine.js';

test('a correct answer raises ability and a wrong one lowers it', () => {
  assert.ok(updateTheta(0, 0, true) > 0);
  assert.ok(updateTheta(0, 0, false) < 0);
});

test('beating a hard item moves ability more than beating an easy one', () => {
  assert.ok(updateTheta(0, 2, true) > updateTheta(0, -2, true));
});

test('warm start is zero with no history', () => {
  assert.equal(warmStart([]), 0);
});

test('pickNext skips seen items and prefers difficulty near ability', () => {
  const items = [
    { _id: 'a', irtB: -2, type: 'mcq' },
    { _id: 'b', irtB: 0.1, type: 'mcq' },
    { _id: 'c', irtB: 2, type: 'mcq' }
  ];
  assert.equal(pickNext(items, new Set(), 0)?._id, 'b');
  assert.equal(pickNext(items, new Set(['b']), 0)?._id === 'b', false);
  assert.equal(pickNext(items, new Set(['a', 'b', 'c']), 0), null);
});

test('display difficulty stays on the 1 to 5 scale', () => {
  assert.equal(displayDifficulty(-100), 1);
  assert.equal(displayDifficulty(100), 5);
});

test('a short run does not stop early', () => {
  assert.equal(shouldStop([0]), false);
});
