import nacl from 'tweetnacl';
import type { CredentialPayload } from 'shared';

export interface IssuerKeyInfo {
  kid: string;
  alg: 'Ed25519';
  publicKey: string;
  fingerprint: string;
}

export interface IssuerDocument {
  issuer: string;
  keys: IssuerKeyInfo[];
}

export interface VerifyRecord {
  id: string;
  status: 'active' | 'revoked';
  payload: CredentialPayload;
  payloadHash: string;
  signature: string;
  issuerKeyId: string;
  revokedAt: string | null;
  revokeReason: string | null;
  checkedAt: string;
}

export type Verdict = 'valid' | 'tampered' | 'revoked';

export interface SignatureCheckResult {
  verdict: Verdict;
  computedHash: string;
  hashMatches: boolean;
  signatureValid: boolean;
  fragmentPresent: boolean;
  fragmentMatches: boolean;
  keyFingerprint: string | null;
}

/**
 * Produces deterministic canonical JSON with sorted object keys and no whitespace.
 * Matches the server canonicaliser so SHA-256 hashes are identical byte-for-byte.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

/** Decodes a base64url string into raw bytes, returning null on malformed input. */
export function decodeBase64Url(input: string): Uint8Array | null {
  if (!input || !/^[A-Za-z0-9_-]+={0,2}$/.test(input)) return null;
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/** Decodes `#p=<base64url>&s=<sig>` from the URL fragment using strict UTF-8 decoding. */
export function parseShareFragment(hash: string): {
  present: boolean;
  validEncoding: boolean;
  payload: unknown | null;
  signature: string | null;
} {
  const raw = hash.replace(/^#/, '');
  if (!raw) return { present: false, validEncoding: true, payload: null, signature: null };
  const params = new URLSearchParams(raw);
  const p = params.get('p');
  const s = params.get('s');
  if (p === null && s === null) return { present: false, validEncoding: true, payload: null, signature: null };
  if (p === null) return { present: true, validEncoding: true, payload: null, signature: s };
  const bytes = decodeBase64Url(p);
  if (!bytes) return { present: true, validEncoding: false, payload: null, signature: s };
  try {
    const jsonText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { present: true, validEncoding: true, payload: JSON.parse(jsonText) as unknown, signature: s };
  } catch {
    return { present: true, validEncoding: false, payload: null, signature: s };
  }
}

/** Recomputes `sha256:<hex>` over the UTF-8 canonical JSON representation of a payload. */
export async function computePayloadHash(payload: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(payload));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return `sha256:${hex}`;
}

/** Verifies an Ed25519 signature over the `sha256:<hex>` string with tweetnacl. */
export function verifyEd25519(hashString: string, signatureB64Url: string, publicKeyB64Url: string): boolean {
  const sig = decodeBase64Url(signatureB64Url);
  const pub = decodeBase64Url(publicKeyB64Url);
  if (!sig || !pub) return false;
  if (sig.length !== nacl.sign.signatureLength || pub.length !== nacl.sign.publicKeyLength) return false;
  const message = new TextEncoder().encode(hashString);
  return nacl.sign.detached.verify(message, sig, pub);
}

/**
 * Checks a credential against the published issuer key and any `#p=` / `#s=` share fragment.
 * Returns Tampered whenever hash, Ed25519 signature or fragment integrity fails.
 */
export async function checkCredentialSignature(
  record: VerifyRecord,
  issuer: IssuerDocument,
  hash: string
): Promise<SignatureCheckResult> {
  const frag = parseShareFragment(hash);
  const key = issuer.keys.find((k) => k.kid === record.issuerKeyId && k.alg === 'Ed25519') ?? null;
  if (!frag.validEncoding) {
    const fallbackHash = await computePayloadHash(record.payload);
    return {
      verdict: 'tampered',
      computedHash: fallbackHash,
      hashMatches: false,
      signatureValid: false,
      fragmentPresent: true,
      fragmentMatches: false,
      keyFingerprint: key?.fingerprint ?? null
    };
  }
  const targetPayload = frag.payload ?? record.payload;
  const targetSig = frag.signature ?? record.signature;
  const computedHash = await computePayloadHash(targetPayload);
  const hashMatches = computedHash === record.payloadHash;
  const fragmentMatches =
    !frag.present ||
    ((frag.payload === null || canonicalJson(frag.payload) === canonicalJson(record.payload)) &&
      (frag.signature === null || frag.signature === record.signature));
  const signatureValid = key ? verifyEd25519(computedHash, targetSig, key.publicKey) : false;

  if (!hashMatches || !signatureValid || !fragmentMatches) {
    return {
      verdict: 'tampered',
      computedHash,
      hashMatches,
      signatureValid,
      fragmentPresent: frag.present,
      fragmentMatches,
      keyFingerprint: key?.fingerprint ?? null
    };
  }
  return {
    verdict: record.status === 'revoked' ? 'revoked' : 'valid',
    computedHash,
    hashMatches: true,
    signatureValid: true,
    fragmentPresent: frag.present,
    fragmentMatches: true,
    keyFingerprint: key?.fingerprint ?? null
  };
}
