import { z } from 'zod';
import { isoDateSchema, levelSchema, localizedSchema, objectIdSchema, skillIdSchema } from './common.js';

const ratio = z.object({ value: z.number(), flag: z.boolean() });

/** GET /admin/fairness/latest and POST /admin/fairness/run (W7). Group rates only, never a learner. */
export const fairnessRunSchema = z.object({
  id: objectIdSchema,
  at: isoDateSchema,
  sampleSize: z.number().int(),
  overallPassRate: z.number(),
  headline: z.object({ languageRatio: ratio, deviceRatio: ratio, languageScoreGap: z.number() }),
  groups: z.array(
    z.object({
      dimension: z.enum(['language', 'device', 'connectivity', 'gender', 'collegeTier']),
      group: z.string(),
      learners: z.number().int(),
      passRate: z.number(),
      ratio: z.number(),
      flag: z.boolean()
    })
  ),
  counterfactual: z.array(z.object({ sample: z.string(), enScore: z.number(), knScore: z.number(), gap: z.number() })),
  probeInvariance: z.array(z.object({ setId: z.string(), scores: z.array(z.number()), identical: z.boolean() })),
  scorerAgreement: z
    .object({ answers: z.number().int(), exact: z.number(), withinOne: z.number(), byLanguage: z.record(z.string(), z.number()) })
    .nullable(),
  limits: z.array(z.string())
});

export const itemStatsSchema = z.object({
  items: z.array(
    z.object({
      challengeId: z.string(),
      title: z.string(),
      skillId: skillIdSchema,
      skillName: localizedSchema,
      difficulty: z.number().int().min(1).max(5),
      attempts: z.number().int(),
      passRate: z.number(),
      flag: z.enum(['ok', 'too-hard', 'too-easy'])
    })
  )
});

export const adminReviewsSchema = z.object({
  items: z.array(
    z.object({
      id: objectIdSchema,
      pseudonym: z.string(),
      skillId: skillIdSchema,
      currentLevel: levelSchema,
      reason: z.string(),
      status: z.enum(['open', 'resolved']),
      createdAt: isoDateSchema
    })
  )
});

export const resolveReviewBodySchema = z
  .object({
    /** Plain-language reason. It is stored, written to the audit log and shown to the learner. */
    resolution: z.string().trim().min(3).max(500),
    /** confirm keeps the level, change sets `newLevel`, reject declines the request. Omitted means confirm (older clients). */
    decision: z.enum(['confirm', 'change', 'reject']).optional(),
    newLevel: levelSchema.optional()
  })
  .refine((b) => b.decision !== 'change' || b.newLevel !== undefined, { message: 'Choose the new level', path: ['newLevel'] })
  .refine((b) => b.decision === 'change' || b.decision === undefined || b.newLevel === undefined, { message: 'A new level is only for a change', path: ['newLevel'] });

const tickSchema = z.object({ criterion: z.string(), met: z.enum(['yes', 'partial', 'no']), quote: z.string(), note: z.string() });

/** The evidence behind a review: what the learner wrote and how it was scored. */
export const reviewDetailSchema = z.object({
  id: objectIdSchema,
  pseudonym: z.string(),
  skillId: skillIdSchema,
  skillName: z.string(),
  currentLevel: levelSchema,
  reason: z.string(),
  status: z.enum(['open', 'resolved']),
  decision: z.enum(['confirm', 'change', 'reject']).nullable(),
  resolution: z.string().nullable(),
  newLevel: levelSchema.nullable(),
  createdAt: isoDateSchema,
  attempt: z
    .object({
      id: objectIdSchema,
      challengeTitle: z.string(),
      task: z.string(),
      code: z.string().nullable(),
      explanation: z.string().nullable(),
      testsPassed: z.number().int().nullable(),
      testsTotal: z.number().int().nullable(),
      score: z.number().nullable(),
      level: levelSchema.nullable(),
      scoredBy: z.string().nullable(),
      ticks: z.array(tickSchema),
      integrityFlags: z.array(z.string())
    })
    .nullable()
});

/** A second model opinion on the same attempt. Nothing is changed by asking for it. */
export const reviewRecheckSchema = z.object({
  available: z.boolean(),
  message: z.string(),
  score: z.number().nullable(),
  level: levelSchema.nullable(),
  scoredBy: z.string().nullable(),
  ticks: z.array(tickSchema),
  /** True when the second opinion gives a different level than the stored one. */
  differs: z.boolean()
});

/** A learner's own review requests with the outcome and the reviewer's note. */
export const myReviewsSchema = z.object({
  items: z.array(
    z.object({
      id: objectIdSchema,
      skillId: skillIdSchema,
      reason: z.string(),
      status: z.enum(['open', 'resolved']),
      decision: z.enum(['confirm', 'change', 'reject']).nullable(),
      resolution: z.string().nullable(),
      newLevel: levelSchema.nullable(),
      createdAt: isoDateSchema
    })
  )
});

export const auditLogSchema = z.object({
  total: z.number().int(),
  page: z.number().int(),
  items: z.array(
    z.object({
      at: isoDateSchema,
      actor: z.string(),
      action: z.enum(['view-profile', 'issue-credential', 'revoke-credential', 'export', 'resolve-review', 'approve-challenge', 'reject-challenge', 'send-invite', 'reveal-contact', 'verify-recruiter', 'reinstate-credential', 'stage-change', 'bulk-action', 'offer', 'team', 'analyze-resume', 'delete-job', 'password-change', 'review-questions']),
      target: z.string()
    })
  )
});

/** A code task written by the model. `solution` is the reference answer and is shown to admins only. */
export const generatedChallengeSchema = z.object({
  id: z.string(),
  skillId: skillIdSchema,
  difficulty: z.number().int().min(1).max(5),
  status: z.enum(['pending-review', 'approved', 'rejected', 'failed-verification']),
  title: z.string(),
  prompt: z.string(),
  entry: z.string(),
  starterCode: z.string(),
  tests: z.array(z.object({ args: z.array(z.unknown()), expected: z.unknown(), label: z.string() })),
  solution: z.string(),
  /** Each server check with its result, so a reviewer sees why a task failed or what was proved. */
  checks: z.array(z.object({ name: z.string(), ok: z.boolean(), detail: z.string() })),
  challengeId: z.string().nullable(),
  note: z.string().nullable(),
  createdAt: isoDateSchema
});

export const generatedChallengesSchema = z.object({ items: z.array(generatedChallengeSchema) });
export const generateChallengeBodySchema = z.object({ skillId: skillIdSchema, difficulty: z.number().int().min(1).max(5) });
export const rejectChallengeBodySchema = z.object({ note: z.string().trim().min(3).max(300) });
