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

export const sessionUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: userRoleSchema,
  displayName: z.string(),
  learnerId: z.string().nullable()
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

/** `data` of POST /auth/login and GET /auth/me. */
export const sessionResponseSchema = z.object({ user: sessionUserSchema });
