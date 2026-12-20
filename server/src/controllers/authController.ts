import type { CookieOptions, Request, Response } from 'express';
import type { LoginRequest, RegisterRequest } from 'shared';
import { asyncHandler, ok, unauthorized } from '../lib/http.js';
import type { AuthService } from '../services/auth/authService.js';
import { SESSION_COOKIE } from '../services/auth/token.js';

/** httpOnly so page scripts cannot read it; Lax so it is not sent on cross-site form posts. */
function cookieOptions(secure: boolean): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', secure, path: '/' };
}

export function createAuthController(auth: AuthService, secureCookies: boolean) {
  return {
    login: asyncHandler(async (req: Request, res: Response) => {
      const { token, ttlMs, user } = await auth.login(req.body as LoginRequest);
      res.cookie(SESSION_COOKIE, token, { ...cookieOptions(secureCookies), maxAge: ttlMs });
      ok(res, { user });
    }),

    register: asyncHandler(async (req: Request, res: Response) => {
      const { token, ttlMs, user } = await auth.register(req.body as RegisterRequest);
      res.cookie(SESSION_COOKIE, token, { ...cookieOptions(secureCookies), maxAge: ttlMs });
      ok(res, { user }, 201);
    }),

    logout: (_req: Request, res: Response) => {
      res.clearCookie(SESSION_COOKIE, cookieOptions(secureCookies));
      ok(res, { signedOut: true });
    },

    me: asyncHandler(async (req: Request, res: Response) => {
      if (!req.session) throw unauthorized();
      ok(res, { user: await auth.me(req.session.sub) });
    }),

    forgotPassword: (_req: Request, res: Response) => {
      res.status(501).json({
        success: false,
        error: { message: 'Demo accounts only: ask the team for the demo password', code: 'NOT_IMPLEMENTED' }
      });
    }
  };
}
