import { createPublicKey, verify, type KeyObject } from 'node:crypto';
import type { DeviceReport } from 'shared';
import { canonical } from '../../lib/canonical.js';

/** Public key as stored: 32 raw bytes, base64url. Returns null when it is not a valid Ed25519 key. */
export function publicKeyFromRaw(raw: string): KeyObject | null {
  try {
    if (Buffer.from(raw, 'base64url').length !== 32) return null;
    return createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: raw }, format: 'jwk' });
  } catch {
    return null;
  }
}

/** True only when the signature covers exactly this report. The app signs the canonical JSON bytes. */
export function reportSignatureValid(report: DeviceReport, signature: string, publicKey: KeyObject): boolean {
  try {
    return verify(null, Buffer.from(canonical(report)), publicKey, Buffer.from(signature, 'base64url'));
  } catch {
    return false;
  }
}

/** The report must belong to this attempt and cover the time the answer was given. */
export function reportFitsAttempt(report: DeviceReport, attemptId: string, servedAt: number, submittedAt: number, slackMs = 120_000): boolean {
  return report.attemptId === attemptId && report.startedAt <= submittedAt + slackMs && report.endedAt >= servedAt - slackMs && report.endedAt >= report.startedAt;
}
