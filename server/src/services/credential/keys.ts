import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, type KeyObject } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface IssuerKey { kid: string; privateKey: KeyObject; publicKey: KeyObject; publicRaw: string; fingerprint: string }

const b64url = (b: Buffer) => b.toString('base64url');

/** Writes a new Ed25519 key pair (PKCS8 PEM, mode 600). Used by `npm run keys`. */
export function generateIssuerKey(file: string): void {
  const { privateKey } = generateKeyPairSync('ed25519');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
}

/**
 * Loads the issuer key. When the file does not exist (a fresh clone), one is generated, so the
 * demo works without a manual step; the key folder is git-ignored and never leaves the machine.
 */
export function loadIssuerKey(file: string): IssuerKey {
  if (!fs.existsSync(file)) generateIssuerKey(file);
  const privateKey = createPrivateKey(fs.readFileSync(file));
  const publicKey = createPublicKey(privateKey);
  const jwk = publicKey.export({ format: 'jwk' }) as { x: string };
  const raw = Buffer.from(jwk.x, 'base64url');
  const fingerprint = createHash('sha256').update(raw).digest('hex');
  return { kid: `ed25519-${fingerprint.slice(0, 12)}`, privateKey, publicKey, publicRaw: b64url(raw), fingerprint };
}
