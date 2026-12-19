import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildTopicRows } from '../../seed/learning/topics.js';
import { PRESSURE_CHECKS } from './bank.js';

test('every category has exactly two checks, so a retry always has another scene', () => {
  const orders = new Set(buildTopicRows().map((r) => r.categoryOrder));
  assert.equal(orders.size, 25);
  for (const order of orders) {
    assert.equal(PRESSURE_CHECKS.filter((c) => c.categoryOrder === order).length, 2, `category ${order}`);
  }
});

test('no check belongs to a category that does not exist', () => {
  const orders = new Set(buildTopicRows().map((r) => r.categoryOrder));
  for (const c of PRESSURE_CHECKS) assert.ok(orders.has(c.categoryOrder), c.id);
});

test('check ids are unique and match their category', () => {
  const ids = PRESSURE_CHECKS.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const c of PRESSURE_CHECKS) assert.ok(c.id.startsWith(`${c.categoryOrder}-`), c.id);
});

test('every check ties the scene to the studied topic and has a twist with a fresh rubric', () => {
  for (const c of PRESSURE_CHECKS) {
    assert.ok(c.prompt.includes('{topic}'), `${c.id} prompt has no {topic}`);
    assert.ok(c.twist.length > 20, `${c.id} twist`);
    assert.equal(c.stage1.length, 3, `${c.id} stage 1 criteria`);
    assert.equal(c.stage2.length, 2, `${c.id} stage 2 criteria`);
    for (const k of [...c.stage1, ...c.stage2]) assert.ok(k.description.length > 15, `${c.id} ${k.criterion}`);
  }
});

test('no check is multiple choice', () => {
  for (const c of PRESSURE_CHECKS) {
    assert.ok(!/\b(option|choose one of|\(a\)|\(b\)|which of the following)\b/i.test(c.prompt + c.twist), c.id);
  }
});

test('the time allowed is short enough to feel pressure and long enough to write', () => {
  for (const c of PRESSURE_CHECKS) {
    assert.ok(c.seconds[0] >= 180 && c.seconds[0] <= 300, c.id);
    assert.ok(c.seconds[1] >= 90 && c.seconds[1] <= 150, c.id);
  }
});

test('topic slugs are unique and safe for a URL', () => {
  const rows = buildTopicRows();
  assert.equal(rows.length, 381);
  assert.equal(new Set(rows.map((r) => r.slug)).size, rows.length);
  for (const r of rows) assert.match(r.slug, /^[a-z0-9-]{1,140}$/);
});
