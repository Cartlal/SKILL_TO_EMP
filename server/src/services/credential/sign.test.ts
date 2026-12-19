import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';
import { payloadHash, signPayload, verifyPayload } from './sign.js';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const payload = { id: 'cred_1', skills: [{ skillId: 'S02', level: 3 }], issuedAt: '2026-12-20T00:00:00.000Z' };

test('a signed payload verifies', () => {
  assert.equal(verifyPayload(payload, signPayload(payload, privateKey).signature, publicKey), true);
});

test('key order does not change the hash', () => {
  assert.equal(payloadHash({ a: 1, b: 2 }), payloadHash({ b: 2, a: 1 }));
});

test('any edited field fails verification', () => {
  const { signature } = signPayload(payload, privateKey);
  const edited = { ...payload, skills: [{ skillId: 'S02', level: 4 }] };
  assert.equal(verifyPayload(edited, signature, publicKey), false);
});

test('a signature from a different key fails, and garbage does not throw', () => {
  const other = generateKeyPairSync('ed25519');
  assert.equal(verifyPayload(payload, signPayload(payload, other.privateKey).signature, publicKey), false);
  assert.equal(verifyPayload(payload, '%%%not-base64%%%', publicKey), false);
});
