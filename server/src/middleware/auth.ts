import type { RequestHandler } from 'express';
import type { UserRole } from 'shared';
import { env } from '../config/env.js';
import { forbidden, unauthorized } from '../lib/http.js';
import { readSession, SESSION_COOKIE, type SessionClaims } from '../services/auth/token.js';

declare module 'express-serve-static-core' {
  interface Request {
    session?: SessionClaims;
  }
}

/** Reads the session cookie; rejects with 401 when it is missing or invalid. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const cookies = req.cookies as Record<string, string | undefined>;
  const claims = readSession(cookies[SESSION_COOKIE], env.JWT_SECRET);
  if (!claims) {
    next(unauthorized());
    return;
  }
  req.session = claims;
  next();
};

/** Allows only the listed roles. Use after requireAuth. */
export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.session) {
      next(unauthorized());
      return;
    }
    next(roles.includes(req.session.role) ? undefined : forbidden());
  };
}
