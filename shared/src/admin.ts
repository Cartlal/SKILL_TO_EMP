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

export const resolveReviewBodySchema = z.object({
  resolution: z.string().trim().min(3).max(500),
  newLevel: levelSchema.optional()
});

export const auditLogSchema = z.object({
  total: z.number().int(),
  page: z.number().int(),
  items: z.array(
    z.object({
      at: isoDateSchema,
      actor: z.string(),
      action: z.enum(['view-profile', 'issue-credential', 'revoke-credential', 'export', 'resolve-review']),
      target: z.string()
    })
  )
});
