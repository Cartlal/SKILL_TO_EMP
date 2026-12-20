import { z } from 'zod';
import { isoDateSchema, pseudonymSchema } from './common.js';

/**
 * Recruiter verification, the credential manager and the review queue for model-written video
 * questions. A recruiter can send invites only once an admin has approved their company.
 */
export const verificationStatusSchema = z.enum(['none', 'pending', 'approved', 'rejected']);

export const verificationBodySchema = z.object({
  company: z.string().trim().min(2).max(120),
  website: z.string().trim().url().max(200).optional().or(z.literal('')),
  about: z.string().trim().min(20, 'Say a little about what you hire for').max(600)
});

export const myVerificationSchema = z.object({
  status: verificationStatusSchema,
  company: z.string(),
  website: z.string(),
  about: z.string(),
  /** The admin's note when rejected, so the recruiter knows what to fix. */
  decisionNote: z.string(),
  submittedAt: isoDateSchema.nullable()
});

export const adminRecruitersQuerySchema = z.object({ status: z.enum(['pending', 'approved', 'rejected', 'all']).default('pending') });

export const adminRecruiterSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  email: z.string(),
  company: z.string(),
  website: z.string(),
  about: z.string(),
  status: verificationStatusSchema,
  decisionNote: z.string(),
  submittedAt: isoDateSchema.nullable(),
  decidedAt: isoDateSchema.nullable(),
  jobs: z.number().int(),
  invitesSent: z.number().int()
});
export const adminRecruitersSchema = z.object({ items: z.array(adminRecruiterSchema), counts: z.record(z.string(), z.number().int()) });

export const recruiterDecisionBodySchema = z.object({
  approve: z.boolean(),
  note: z.string().trim().max(300).default('')
}).refine((b) => b.approve || b.note.length >= 3, { message: 'Say why when rejecting' });

// Credential manager
export const adminCredentialsQuerySchema = z.object({
  q: z.string().trim().max(60).optional(),
  status: z.enum(['active', 'revoked', 'all']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25)
});

export const adminCredentialSchema = z.object({
  id: z.string(),
  pseudonym: pseudonymSchema.or(z.string()),
  roleId: z.string(),
  skills: z.number().int(),
  status: z.enum(['active', 'revoked']),
  issuedAt: isoDateSchema,
  revokedAt: isoDateSchema.nullable(),
  revokeReason: z.string().nullable(),
  /** The server's own Ed25519 check of the stored payload against the stored signature. */
  signatureValid: z.boolean()
});
export const adminCredentialsSchema = z.object({ total: z.number().int(), page: z.number().int(), pageSize: z.number().int(), items: z.array(adminCredentialSchema) });
export const reinstateBodySchema = z.object({ reason: z.string().trim().min(3).max(300) });

// Review queue for model-written video questions
export const pendingQuestionsQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20)
});
export const pendingQuestionSchema = z.object({
  id: z.string(),
  topicSlug: z.string(),
  topicTitle: z.string(),
  videoId: z.string(),
  videoTitle: z.string(),
  atSeconds: z.number().int(),
  text: z.string(),
  options: z.array(z.string()),
  correctIndex: z.number().int(),
  explanation: z.string(),
  basis: z.enum(['transcript', 'title']).nullable()
});
export const pendingQuestionsSchema = z.object({ total: z.number().int(), page: z.number().int(), pageSize: z.number().int(), items: z.array(pendingQuestionSchema) });
export const reviewQuestionsBodySchema = z.object({
  ids: z.array(z.string().max(64)).max(500).optional(),
  all: z.boolean().optional(),
  decision: z.enum(['approve', 'reject'])
}).refine((b) => b.all === true || (b.ids !== undefined && b.ids.length > 0), { message: 'Pick questions, or approve all pending' });
export const reviewQuestionsResultSchema = z.object({ changed: z.number().int(), pending: z.number().int() });
