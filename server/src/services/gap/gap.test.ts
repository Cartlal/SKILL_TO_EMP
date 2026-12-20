import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitScore, gapRows, readiness } from './gap.js';
import { orderGaps, pickResources, planWeeks } from './roadmap.js';

// Full Stack style role: required level per skill, with weights.
const role = [
  { skillId: 'PROG', minLevel: 4, weight: 2 },
  { skillId: 'REACT', minLevel: 4, weight: 2 },
  { skillId: 'NODE', minLevel: 4, weight: 1 },
  { skillId: 'MONGO', minLevel: 3, weight: 1 },
  { skillId: 'GIT', minLevel: 3, weight: 1 }
];
const proven = [
  { skillId: 'PROG', level: 3, source: 'challenge-verified' },
  { skillId: 'REACT', level: 2, source: 'challenge-verified' },
  { skillId: 'NODE', level: 4, source: 'challenge-verified' },
  { skillId: 'GIT', level: 4, source: 'challenge-verified' },
  { skillId: 'MONGO', level: 3, source: 'project' }
];

test('gap rows mark met, above and gap states', () => {
  const s = Object.fromEntries(gapRows(role, proven).map((r) => [r.skillId, r.state]));
  assert.deepEqual(s, { PROG: 'gap', REACT: 'gap', NODE: 'met', MONGO: 'met', GIT: 'above' });
});

test('a skill with no evidence is a gap at level 0 (claims never count)', () => {
  const [row] = gapRows([{ skillId: 'X', minLevel: 1 }], []);
  assert.equal(row?.level, 0);
  assert.equal(row?.state, 'gap');
});

test('project evidence can be excluded from the gap view', () => {
  const row = gapRows(role, proven, false).find((r) => r.skillId === 'MONGO');
  assert.equal(row?.state, 'gap');
});

test('readiness gives half credit one level below and none further away', () => {
  // weights: PROG 2 (half = 1), REACT 2 (0), NODE 1, MONGO 1, GIT 1 => 4 of 7
  assert.equal(readiness(role, proven).percent, Math.round((100 * 4) / 7));
});

test('fit score rises when the learner improves', () => {
  const better = proven.map((p) => (p.skillId === 'REACT' ? { ...p, level: 4 } : p));
  assert.ok(fitScore(role, better) > fitScore(role, proven));
});

const skills = [
  { _id: 'REACT', prereqs: ['JS'] },
  { _id: 'JS', prereqs: [] },
  { _id: 'NODE', prereqs: ['JS'] }
];

test('roadmap orders prerequisites first and pulls in unproven ones', () => {
  const order = orderGaps(
    [{ skillId: 'REACT', from: 2, to: 4, weight: 2 }, { skillId: 'NODE', from: 3, to: 4, weight: 1 }],
    skills,
    new Map()
  ).map((g) => g.skillId);
  assert.equal(order[0], 'JS');
  assert.deepEqual(order.slice(1), ['REACT', 'NODE']);
});

test('roadmap is deterministic and does not lose skills on a prerequisite cycle', () => {
  const cyc = [{ _id: 'A', prereqs: ['B'] }, { _id: 'B', prereqs: ['A'] }];
  const gaps = [{ skillId: 'A', from: 0, to: 2, weight: 1 }, { skillId: 'B', from: 0, to: 2, weight: 1 }];
  const out = orderGaps(gaps, cyc, new Map());
  assert.equal(out.length, 2);
});

test('resources prefer the learner language and a level that reaches the target', () => {
  const res = [
    { _id: 'r1', skillId: 'REACT', teachesUpToLevel: 2, minutes: 30, lang: 'English', dataUse: 'low' },
    { _id: 'r2', skillId: 'REACT', teachesUpToLevel: 4, minutes: 90, lang: 'English', dataUse: 'high' },
    { _id: 'r3', skillId: 'REACT', teachesUpToLevel: 4, minutes: 120, lang: 'Kannada', dataUse: 'high' }
  ];
  assert.deepEqual(pickResources('REACT', 4, res, 'kn', false).map((r) => r._id), ['r3', 'r2']);
});

test('planWeeks numbers weeks from 1, one skill each', () => {
  const weeks = planWeeks([{ skillId: 'JS', from: 0, to: 1, weight: 0 }, { skillId: 'REACT', from: 2, to: 4, weight: 2 }], [], 'en', false);
  assert.deepEqual(weeks.map((w) => w.n), [1, 2]);
  assert.equal(weeks[1]?.skills[0]?.to, 4);
});
