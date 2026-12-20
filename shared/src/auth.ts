import { z } from 'zod';

/** The four sign-in tabs on W0. */
export const USER_ROLES = ['learner', 'recruiter', 'institution', 'admin'] as const;
export const userRoleSchema = z.enum(USER_ROLES);
export type UserRole = z.infer<typeof userRoleSchema>;

export const loginRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
  role: userRoleSchema,
  keepSignedIn: z.boolean().default(false)
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

/** POST /auth/register: a learner creates their own account. Other roles are created by the team. */
export const registerRequestSchema = z.object({
  displayName: z.string().trim().min(2, 'Enter your name').max(80),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z
    .string()
    .min(10, 'Use at least 10 characters')
    .max(128)
    .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Use letters and at least one number'),
  lang: z.enum(['en', 'kn', 'hi', 'mr']).default('en'),
  /** Must be true: the learner has read how scores, credentials and data are used. */
  acceptTerms: z.literal(true, { errorMap: () => ({ message: 'Please accept to continue' }) })
});
export type RegisterRequest = z.infer<typeof registerRequestSchema>;

export const sessionUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: userRoleSchema,
  displayName: z.string(),
  learnerId: z.string().nullable(),
  /** False for a learner who has signed up but not finished the profile steps. True for every other account. */
  profileComplete: z.boolean()
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

/** `data` of POST /auth/login and GET /auth/me. */
export const sessionResponseSchema = z.object({ user: sessionUserSchema });
