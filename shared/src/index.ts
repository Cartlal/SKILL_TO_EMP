import { z } from 'zod';

/** Standard error body returned by every failing API call. */
export const apiErrorSchema = z.object({
  success: z.literal(false),
  error: z.object({
    message: z.string(),
    details: z.unknown().optional(),
    code: z.string()
  })
});

export type ApiError = z.infer<typeof apiErrorSchema>;

/** Standard success body: `{ success: true, data }`. */
export function apiSuccessSchema<T extends z.ZodTypeAny>(data: T) {
  return z.object({ success: z.literal(true), data });
}

export * from './common.js';
export * from './auth.js';
export * from './learner.js';
export * from './dashboard.js';
export * from './assessment.js';
export * from './roadmap.js';
export * from './project.js';
export * from './credential.js';
export * from './recruiter.js';
export * from './institution.js';
export * from './admin.js';
export * from './integrity.js';
export * from './spotcheck.js';
export * from './learning.js';
export * from './profile.js';
export * from './videoQuestions.js';
export * from './jobs.js';
export * from './verification.js';
export * from './hiring.js';
