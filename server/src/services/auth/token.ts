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
