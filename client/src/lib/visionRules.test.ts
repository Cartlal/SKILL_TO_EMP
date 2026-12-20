import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  VISION_RULES, VisionMonitor, boxOf, deviceInView, gazeFromBlendshapes, handIssue, isBlocked, isGazeAway, meanLuma, overlapOfFace
} from './visionRules.js';

const none = { gaze: false, hands: false, device: false, blocked: false };

test('a gaze away shorter than the wait is not counted', () => {
  const m = new VisionMonitor();
  assert.equal(m.update({ ...none, gaze: true }, 0), 'ok');
  assert.equal(m.update({ ...none, gaze: true }, VISION_RULES.gazeAwayAfterMs - 1), 'ok');
  assert.equal(m.counters.gazeAwayCount, 0);
});

test('a sustained gaze away counts once per episode, then again after a break', () => {
  const m = new VisionMonitor();
  m.update({ ...none, gaze: true }, 0);
  assert.equal(m.update({ ...none, gaze: true }, 4000), 'gaze');
  m.update({ ...none, gaze: true }, 9000);
  assert.equal(m.counters.gazeAwayCount, 1);
  m.update(none, 9500);
  m.update({ ...none, gaze: true }, 10000);
  m.update({ ...none, gaze: true }, 14000);
  assert.equal(m.counters.gazeAwayCount, 2);
});

test('each kind keeps its own counter', () => {
  const m = new VisionMonitor();
  const all = { gaze: true, hands: true, device: true, blocked: true };
  m.update(all, 0);
  m.update(all, 5000);
  assert.deepEqual(m.counters, { gazeAwayCount: 1, handAnomalyCount: 1, deviceSeenCount: 1, cameraBlockedCount: 1 });
});

test('looking to the side is gaze away, looking down is not', () => {
  const side = gazeFromBlendshapes([
    { categoryName: 'eyeLookOutLeft', score: 0.8 }, { categoryName: 'eyeLookInRight', score: 0.7 }
  ]);
  assert.ok(isGazeAway(side));
  const down = gazeFromBlendshapes([
    { categoryName: 'eyeLookDownLeft', score: 0.9 }, { categoryName: 'eyeLookDownRight', score: 0.9 }
  ]);
  assert.equal(isGazeAway(down), false);
  const up = gazeFromBlendshapes([
    { categoryName: 'eyeLookUpLeft', score: 0.8 }, { categoryName: 'eyeLookUpRight', score: 0.8 }
  ]);
  assert.ok(isGazeAway(up));
});

test('a glance that is only slightly sideways does not count', () => {
  const small = gazeFromBlendshapes([
    { categoryName: 'eyeLookOutLeft', score: 0.3 }, { categoryName: 'eyeLookInRight', score: 0.3 }
  ]);
  assert.equal(isGazeAway(small), false);
});

const square = (x: number, y: number, s: number) => [{ x, y }, { x: x + s, y: y + s }];

test('three hands in frame is an anomaly, two typing hands are not', () => {
  const face = { x: 0.35, y: 0.1, w: 0.3, h: 0.4 };
  assert.equal(handIssue([square(0.1, 0.8, 0.1), square(0.7, 0.8, 0.1)], face), null);
  assert.equal(handIssue([square(0.1, 0.8, 0.1), square(0.7, 0.8, 0.1), square(0.45, 0.85, 0.1)], face), 'many');
});

test('a hand over the face is an anomaly, a hand below the chin is not', () => {
  const face = { x: 0.35, y: 0.1, w: 0.3, h: 0.4 };
  assert.equal(handIssue([square(0.38, 0.15, 0.25)], face), 'covering');
  assert.equal(handIssue([square(0.4, 0.7, 0.2)], face), null);
  assert.equal(handIssue([square(0.4, 0.2, 0.2)], null), null);
});

test('overlap and box helpers behave on edge cases', () => {
  assert.equal(boxOf([]), null);
  assert.equal(overlapOfFace({ x: 0, y: 0, w: 0.2, h: 0.2 }, { x: 0.5, y: 0.5, w: 0.1, h: 0.1 }), 0);
  assert.equal(overlapOfFace({ x: 0, y: 0, w: 0, h: 0 }, { x: 0, y: 0, w: 0.1, h: 0.1 }), 0);
});

test('a phone or a book counts when confident, other objects do not', () => {
  assert.ok(deviceInView([{ categories: [{ categoryName: 'cell phone', score: 0.7 }] }]));
  assert.ok(deviceInView([{ categories: [{ categoryName: 'book', score: 0.55 }] }]));
  assert.equal(deviceInView([{ categories: [{ categoryName: 'cell phone', score: 0.3 }] }]), false);
  assert.equal(deviceInView([{ categories: [{ categoryName: 'cup', score: 0.9 }] }]), false);
});

test('a black frame is a blocked lens and a normal frame is not', () => {
  const black = new Uint8ClampedArray(4 * 64).fill(0);
  const room = new Uint8ClampedArray(4 * 64).fill(120);
  assert.ok(isBlocked(meanLuma(black)));
  assert.equal(isBlocked(meanLuma(room)), false);
  assert.equal(isBlocked(meanLuma([])), false);
});
