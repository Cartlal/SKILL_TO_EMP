import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROLE_ROADMAPS, SKILL_ROADMAPS, roleReference, skillReference } from './referenceRoadmaps.js';

test('every mapped role and skill gives a roadmap.sh https link', () => {
  for (const id of Object.keys(ROLE_ROADMAPS)) assert.match(roleReference(id)?.url ?? '', /^https:\/\/roadmap\.sh\/[a-z0-9-]+$/);
  for (const id of Object.keys(SKILL_ROADMAPS)) assert.match(skillReference(id)?.url ?? '', /^https:\/\/roadmap\.sh\/[a-z0-9-]+$/);
});

test('unmapped ids give no link', () => {
  assert.equal(roleReference('J06'), null);
  assert.equal(skillReference('S18'), null);
  assert.equal(skillReference('constructor'), null);
});

test('a known role resolves to its guide', () => {
  assert.deepEqual(roleReference('J02'), { title: 'Frontend roadmap', url: 'https://roadmap.sh/frontend' });
});
