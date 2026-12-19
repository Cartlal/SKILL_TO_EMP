import jwt from 'jsonwebtoken';
import { userRoleSchema, type UserRole } from 'shared';
import { z } from 'zod';

export const SESSION_COOKIE = 'ste_session';
export const SHORT_SESSION_MS = 8 * 60 * 60 * 1000;
export const LONG_SESSION_MS = 7 * 24 * 60 * 60 * 1000;

const claimsSchema = z.object({ sub: z.string(), role: userRoleSchema });
export type SessionClaims = { sub: string; role: UserRole };

export function signSession(claims: SessionClaims, secret: string, ttlMs: number): string {
  return jwt.sign(claims, secret, { algorithm: 'HS256', expiresIn: Math.floor(ttlMs / 1000) });
}

/** Returns the claims, or null for a missing, expired, forged or malformed token. */
export function readSession(token: string | undefined, secret: string): SessionClaims | null {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    const parsed = claimsSchema.safeParse(decoded);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export const PACK_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const packClaimsSchema = z.object({
  typ: z.literal('offline-pack'),
  sub: z.string(),
  exp: z.number(),
  items: z.array(z.object({ c: z.string(), s: z.number().int() })).max(3)
});
export type PackClaims = z.infer<typeof packClaimsSchema>;

/** Signs the list of items and seeds handed out for offline use, so sync can tell what was really served. */
export function signPack(learnerId: string, items: { c: string; s: number }[], secret: string): string {
  return jwt.sign({ typ: 'offline-pack', items }, secret, { algorithm: 'HS256', subject: learnerId, expiresIn: Math.floor(PACK_TTL_MS / 1000) });
}

/**
 * Returns the claims of a pack token, or null when it is forged or malformed. An expired pack is still
 * returned: the caller compares the answer's finish time with `exp`, since a learner may sync days later.
 */
export function readPack(token: string, secret: string): PackClaims | null {
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'], ignoreExpiration: true });
    const parsed = packClaimsSchema.safeParse(decoded);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
