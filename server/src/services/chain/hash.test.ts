import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashableFields } from './append.js';
import { GENESIS_HASH, linkHash } from './hash.js';

test('the same fields in a different order give the same link hash', () => {
  assert.equal(linkHash(GENESIS_HASH, { a: 1, b: 2 }), linkHash(GENESIS_HASH, { b: 2, a: 1 }));
});

test('changing a field, or the previous hash, changes the link hash', () => {
  const base = linkHash(GENESIS_HASH, { correct: true });
  assert.notEqual(base, linkHash(GENESIS_HASH, { correct: false }));
  assert.notEqual(base, linkHash('other', { correct: true }));
});

test('a rewritten early link breaks every later hash', () => {
  const first = linkHash(GENESIS_HASH, { n: 1 });
  const second = linkHash(first, { n: 2 });
  const forgedFirst = linkHash(GENESIS_HASH, { n: 99 });
  assert.notEqual(linkHash(forgedFirst, { n: 2 }), second);
});

test('links, ids and timestamps are not hashed', () => {
  assert.deepEqual(hashableFields({ _id: 'x', hash: 'h', prevHash: 'p', createdAt: 'c', correct: true, gone: undefined }), { correct: true });
});
