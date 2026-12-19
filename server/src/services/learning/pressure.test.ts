import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RubricTick } from '../scorer/scorer.js';
import { deadlineFor, fillTopic, hasPassed, isLate, pickCheck, RULES, stageScore, stageTask, totalScore, wordCount } from './pressure.js';
import { PRESSURE_CHECKS } from './bank.js';

const tick = (met: RubricTick['met']): RubricTick => ({ criterion: 'c', met, quote: null, note: '' });

test('stage score counts yes as 1 and partial as half', () => {
  assert.equal(stageScore([tick('yes'), tick('partial'), tick('no')]), 0.5);
  assert.equal(stageScore([tick('yes'), tick('yes')]), 1);
  assert.equal(stageScore([]), 0);
});

test('total weighs stage 1 at 60 percent and stage 2 at 40 percent', () => {
  assert.equal(totalScore(1, 0), 60);
  assert.equal(totalScore(0, 1), 40);
  assert.equal(totalScore(1, 1), 100);
});

test('passing needs both stages in time and 60 or more', () => {
  assert.equal(hasPassed(60, [true, true]), true);
  assert.equal(hasPassed(59, [true, true]), false);
  assert.equal(hasPassed(100, [false, true]), false);
  assert.equal(hasPassed(100, [true, false]), false);
});

test('an answer is late only after the deadline plus the grace period', () => {
  const start = new Date('2026-12-20T10:00:00Z');
  const deadline = deadlineFor(start, 240);
  assert.equal(isLate(new Date(deadline.getTime() + (RULES.graceSeconds - 1) * 1000), deadline), false);
  assert.equal(isLate(new Date(deadline.getTime() + (RULES.graceSeconds + 1) * 1000), deadline), true);
});

test('word count ignores extra spaces and empty text', () => {
  assert.equal(wordCount('  one   two\nthree '), 3);
  assert.equal(wordCount('   '), 0);
});

test('a retry after a failure is a different scene, and the choice is stable', () => {
  const a = pickCheck(11, 'learner-1', 'budgeting', 0);
  const b = pickCheck(11, 'learner-1', 'budgeting', 1);
  assert.ok(a && b);
  assert.notEqual(a.id, b.id);
  assert.equal(pickCheck(11, 'learner-1', 'budgeting', 0)?.id, a.id);
  assert.equal(pickCheck(11, 'learner-1', 'budgeting', 2)?.id, a.id);
});

test('the task text fills in the topic and adds the twist only for stage 2', () => {
  const check = PRESSURE_CHECKS.find((c) => c.id === '11-b');
  assert.ok(check);
  const one = stageTask(check, 1, 'Interest and loans');
  const two = stageTask(check, 2, 'Interest and loans');
  assert.ok(one.includes('Interest and loans'));
  assert.ok(!one.includes('New information'));
  assert.ok(two.includes('New information') && two.includes('1,500'));
  assert.equal(fillTopic('a {topic} b {topic}', 'X'), 'a X b X');
});
