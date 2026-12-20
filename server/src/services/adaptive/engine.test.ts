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

test('pickNext picks at random among items of similar difficulty', () => {
  const items = [
    { _id: 'x', irtB: 0, type: 'mcq' },
    { _id: 'y', irtB: 0.2, type: 'mcq' },
    { _id: 'z', irtB: 0.3, type: 'mcq' },
    { _id: 'far', irtB: 3, type: 'mcq' }
  ];
  assert.equal(pickNext(items, new Set(), 0, { rng: () => 0 })?._id, 'x');
  assert.equal(pickNext(items, new Set(), 0, { rng: () => 0.99 })?._id, 'z');
  const seenFirst = new Set(Array.from({ length: 60 }, () => pickNext(items, new Set(), 0)?._id));
  assert.ok(seenFirst.size > 1, 'repeated starts should not always open with the same item');
  assert.equal(seenFirst.has('far'), false, 'an item far from the ability is never picked while close ones remain');
});

test('pickNext avoids recent items while fresh ones remain', () => {
  const items = [
    { _id: 'old', irtB: 0, type: 'mcq' },
    { _id: 'new', irtB: 1.5, type: 'mcq' }
  ];
  assert.equal(pickNext(items, new Set(), 0, { recent: new Set(['old']) })?._id, 'new');
  assert.equal(pickNext(items, new Set(['new']), 0, { recent: new Set(['old']) })?._id, 'old');
});

test('display difficulty stays on the 1 to 5 scale', () => {
  assert.equal(displayDifficulty(-100), 1);
  assert.equal(displayDifficulty(100), 5);
});

test('a short run does not stop early', () => {
  assert.equal(shouldStop([0]), false);
});
