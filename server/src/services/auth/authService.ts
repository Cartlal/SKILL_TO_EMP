import { randomBytes } from 'node:crypto';
import type { LoginRequest, RegisterRequest, SessionUser } from 'shared';
import { HttpError, unauthorized } from '../../lib/http.js';
import type { Learner } from '../../models/Learner.js';
import type { Role } from '../../models/Role.js';
import type { User } from '../../models/User.js';
import { checkPassword, DUMMY_HASH, hashPassword } from './password.js';
import { LONG_SESSION_MS, SHORT_SESSION_MS, signSession } from './token.js';

export interface AuthDeps {
  users: typeof User;
  learners: typeof Learner;
  roles: typeof Role;
  jwtSecret: string;
  now?: () => Date;
}

/** One message for every sign-in failure, so a caller cannot learn which part was wrong. */
const BAD_LOGIN = new HttpError(401, 'BAD_LOGIN', 'Email, password or account type is not right');

type UserLike = { _id: { toString(): string }; email: string; role: string; displayName: string; learnerId?: unknown };

export function toSessionUser(u: UserLike, profileComplete = true): SessionUser {
  return {
    id: u._id.toString(),
    email: u.email,
    role: u.role as SessionUser['role'],
    displayName: u.displayName,
    learnerId: u.learnerId ? String(u.learnerId) : null,
    profileComplete
  };
}

export function createAuthService(deps: AuthDeps) {
  const now = deps.now ?? (() => new Date());

  /** True unless the user is a learner who has not finished the profile steps. */
  async function isProfileComplete(u: UserLike): Promise<boolean> {
    if (u.role !== 'learner' || !u.learnerId) return true;
    const learner = await deps.learners.findById(u.learnerId, { profileComplete: 1 }).lean();
    return learner?.profileComplete !== false;
  }

  /** A four-digit pseudonym that no other learner has, so recruiters see a stable anonymous name. */
  async function freshPseudonym(): Promise<string> {
    for (let i = 0; i < 20; i++) {
      const name = `Candidate ${1000 + (randomBytes(2).readUInt16BE() % 9000)}`;
      if (!(await deps.learners.exists({ pseudonym: name }))) return name;
    }
    throw new HttpError(503, 'TRY_AGAIN', 'Could not finish sign up, please try again');
  }

  /**
   * Creates a learner account and its starting profile, then signs the learner in. The profile holds
   * neutral defaults; the learner replaces them in the profile steps that follow.
   */
  async function register(input: RegisterRequest) {
    if (await deps.users.exists({ email: input.email })) {
      throw new HttpError(409, 'EMAIL_TAKEN', 'An account with this email already exists. Sign in instead.');
    }
    const firstRole = await deps.roles.findOne().sort({ _id: 1 }).lean();
    if (!firstRole) throw new HttpError(503, 'NOT_READY', 'The role catalogue is empty');
    const language = { en: 'English', kn: 'Kannada', hi: 'Hindi', mr: 'Marathi' }[input.lang];
    const learner = await deps.learners.create({
      kitId: `SELF-${randomBytes(5).toString('hex')}`,
      pseudonym: await freshPseudonym(),
      displayName: input.displayName,
      preferredLanguage: language,
      lang: input.lang,
      workLanguages: [input.lang],
      deviceClass: 'mid-phone',
      connectivity: 'stable',
      hoursPerWeek: 5,
      targetRoleId: firstRole._id,
      section: 'self',
      profileComplete: false,
      consentAt: now()
    });
    let user;
    try {
      user = await deps.users.create({
        email: input.email,
        passwordHash: await hashPassword(input.password),
        role: 'learner',
        displayName: input.displayName,
        learnerId: learner._id
      });
    } catch (err) {
      await deps.learners.deleteOne({ _id: learner._id });
      // A second sign up with the same email at the same moment loses the race on the unique index.
      if ((err as { code?: number }).code === 11000) throw new HttpError(409, 'EMAIL_TAKEN', 'An account with this email already exists. Sign in instead.');
      throw err;
    }
    learner.userId = user._id;
    await learner.save();
    const token = signSession({ sub: user._id.toString(), role: 'learner' }, deps.jwtSecret, SHORT_SESSION_MS);
    return { token, ttlMs: SHORT_SESSION_MS, user: toSessionUser(user, false) };
  }

  async function login(input: LoginRequest) {
    const user = await deps.users.findOne({ email: input.email }).select('+passwordHash');
    const passwordOk = await checkPassword(input.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !passwordOk || user.role !== input.role) throw BAD_LOGIN;

    user.lastLoginAt = now();
    await user.save();
    const ttlMs = input.keepSignedIn ? LONG_SESSION_MS : SHORT_SESSION_MS;
    const token = signSession({ sub: user._id.toString(), role: input.role }, deps.jwtSecret, ttlMs);
    return { token, ttlMs, user: toSessionUser(user, await isProfileComplete(user)) };
  }

  async function me(userId: string): Promise<SessionUser> {
    const user = await deps.users.findById(userId).lean();
    if (!user) throw unauthorized('Your account no longer exists, sign in again');
    return toSessionUser(user, await isProfileComplete(user));
  }

  return { login, register, me };
}

export type AuthService = ReturnType<typeof createAuthService>;
