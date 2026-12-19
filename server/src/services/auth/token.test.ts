import assert from 'node:assert/strict';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';
import { readPack, readSession, signPack, signSession } from './token.js';

const SECRET = 'test-secret-with-at-least-thirty-two-chars';

test('a pack token round-trips its items and owner', () => {
  const claims = readPack(signPack('learner1', [{ c: 'C1', s: 7 }], SECRET), SECRET);
  assert.equal(claims?.sub, 'learner1');
  assert.deepEqual(claims?.items, [{ c: 'C1', s: 7 }]);
});

test('a pack token signed with another secret is refused', () => {
  assert.equal(readPack(signPack('learner1', [], 'another-secret-another-secret-0000'), SECRET), null);
});

test('a session token is not accepted as a pack token, and the reverse', () => {
  assert.equal(readPack(signSession({ sub: 'u', role: 'learner' }, SECRET, 60_000), SECRET), null);
  assert.equal(readSession(signPack('learner1', [], SECRET), SECRET), null);
});

test('an expired pack is still readable so the caller can compare finish times', () => {
  const old = jwt.sign({ typ: 'offline-pack', items: [] }, SECRET, { algorithm: 'HS256', subject: 'l', expiresIn: -10 });
  assert.ok(readPack(old, SECRET));
});

test('a forged algorithm none token is refused', () => {
  const none = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from('{"typ":"offline-pack","sub":"l","exp":9999999999,"items":[]}').toString('base64url')}.`;
  assert.equal(readPack(none, SECRET), null);
});
