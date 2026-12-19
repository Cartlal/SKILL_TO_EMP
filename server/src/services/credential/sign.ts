import { createHash, sign as edSign, verify as edVerify, type KeyObject } from 'node:crypto';
import { canonical } from '../../lib/canonical.js';

/** sha256 of the canonical payload, written as "sha256:<hex>". This string is what gets signed. */
export function payloadHash(payload: unknown): string {
  return `sha256:${createHash('sha256').update(canonical(payload)).digest('hex')}`;
}

export function signPayload(payload: unknown, privateKey: KeyObject) {
  const hash = payloadHash(payload);
  return { payloadHash: hash, signature: edSign(null, Buffer.from(hash), privateKey).toString('base64url') };
}

/** True only when the signature matches this exact payload. Any edited field changes the hash. */
export function verifyPayload(payload: unknown, signature: string, publicKey: KeyObject): boolean {
  try {
    return edVerify(null, Buffer.from(payloadHash(payload)), publicKey, Buffer.from(signature, 'base64url'));
  } catch {
    return false;
  }
}

/** The share link carries the holder's copy in the fragment, which browsers never send to a server. */
export function shareFragment(payload: unknown, signature: string): string {
  return `#p=${Buffer.from(canonical(payload)).toString('base64url')}&s=${signature}`;
}
