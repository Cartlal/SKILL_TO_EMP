import type { LoginRequest, SessionUser } from 'shared';
import { HttpError, unauthorized } from '../../lib/http.js';
import type { User } from '../../models/User.js';
import { checkPassword, DUMMY_HASH } from './password.js';
import { LONG_SESSION_MS, SHORT_SESSION_MS, signSession } from './token.js';

export interface AuthDeps {
  users: typeof User;
  jwtSecret: string;
  now?: () => Date;
}

/** One message for every sign-in failure, so a caller cannot learn which part was wrong. */
const BAD_LOGIN = new HttpError(401, 'BAD_LOGIN', 'Email, password or account type is not right');

type UserLike = { _id: { toString(): string }; email: string; role: string; displayName: string; learnerId?: unknown };

export function toSessionUser(u: UserLike): SessionUser {
  return {
    id: u._id.toString(),
    email: u.email,
    role: u.role as SessionUser['role'],
    displayName: u.displayName,
    learnerId: u.learnerId ? String(u.learnerId) : null
  };
}

export function createAuthService(deps: AuthDeps) {
  const now = deps.now ?? (() => new Date());

  async function login(input: LoginRequest) {
    const user = await deps.users.findOne({ email: input.email }).select('+passwordHash');
    const passwordOk = await checkPassword(input.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !passwordOk || user.role !== input.role) throw BAD_LOGIN;

    user.lastLoginAt = now();
    await user.save();
    const ttlMs = input.keepSignedIn ? LONG_SESSION_MS : SHORT_SESSION_MS;
    const token = signSession({ sub: user._id.toString(), role: input.role }, deps.jwtSecret, ttlMs);
    return { token, ttlMs, user: toSessionUser(user) };
  }

  async function me(userId: string): Promise<SessionUser> {
    const user = await deps.users.findById(userId).lean();
    if (!user) throw unauthorized('Your account no longer exists, sign in again');
    return toSessionUser(user);
  }

  return { login, me };
}

export type AuthService = ReturnType<typeof createAuthService>;
