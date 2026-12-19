import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calibrateItems, difficultyFromCounts, MIN_RESPONSES_FOR_CALIBRATION } from './calibrate.js';

const answers = (itemId: string, correct: number, total: number) =>
  Array.from({ length: total }, (_, i) => ({ itemId, correct: i < correct }));

test('an item most people pass is easy (negative b), one most fail is hard (positive b)', () => {
  assert.ok(difficultyFromCounts(18, 20) < 0);
  assert.ok(difficultyFromCounts(3, 20) > 0);
});

test('a 50 percent pass rate sits at zero', () => {
  assert.equal(difficultyFromCounts(10, 20), 0);
});

test('perfect and empty records stay finite', () => {
  assert.ok(Number.isFinite(difficultyFromCounts(20, 20)));
  assert.ok(Number.isFinite(difficultyFromCounts(0, 20)));
});

test('items with too few answers keep the kit difficulty', () => {
  const out = calibrateItems([...answers('I1', 10, MIN_RESPONSES_FOR_CALIBRATION - 1), ...answers('I2', 10, MIN_RESPONSES_FOR_CALIBRATION)]);
  assert.equal(out.has('I1'), false);
  assert.equal(out.has('I2'), true);
});

test('harder items get a higher b', () => {
  const out = calibrateItems([...answers('easy', 18, 20), ...answers('hard', 4, 20)]);
  assert.ok((out.get('hard') ?? 0) > (out.get('easy') ?? 0));
});
