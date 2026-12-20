import { z } from 'zod';
import {
  credentialIdSchema, evidenceSourceSchema, isoDateSchema, levelLabelSchema, levelSchema,
  localizedSchema, objectIdSchema, pseudonymSchema, roleIdSchema, skillIdSchema, skillRefSchema, uiLangSchema
} from './common.js';

/** One row of the skill table (M6 "Skills at a glance", W1 "Skill levels"). */
export const skillRowSchema = skillRefSchema.extend({
  level: levelSchema,
  levelLabel: levelLabelSchema,
  requiredLevel: levelSchema,
  score: z.number().min(0).max(100).nullable(),
  source: evidenceSourceSchema.nullable()
});
export type SkillRow = z.infer<typeof skillRowSchema>;

export const growthPointSchema = z.object({
  at: isoDateSchema,
  week: z.number().int().min(1),
  levels: z.record(skillIdSchema, levelSchema)
});

export const roadmapWeekSummarySchema = z.object({
  n: z.number().int().min(1),
  title: z.string(),
  skillIds: z.array(skillIdSchema),
  status: z.enum(['done', 'in-progress', 'locked'])
});

/** GET /learners/me/dashboard: everything M6 and W1 need in one call. */
export const dashboardSchema = z.object({
  learner: z.object({
    pseudonym: pseudonymSchema,
    displayName: z.string(),
    lang: uiLangSchema,
    day: z.number().int().min(1),
    hoursPerWeek: z.number().int(),
    role: z.object({ id: roleIdSchema, title: z.string() })
  }),
  readiness: z.object({
    percent: z.number().min(0).max(100),
    provenCount: z.number().int(),
    requiredCount: z.number().int()
  }),
  verified: z.object({ total: z.number().int(), challenge: z.number().int(), project: z.number().int() }),
  nextMilestone: z
    .object({ week: z.number().int(), skillId: skillIdSchema, title: z.string(), minutes: z.number().int(), state: z.enum(['ready', 'locked']) })
    .nullable(),
  activeCredential: z.object({ id: credentialIdSchema, status: z.enum(['active', 'revoked']), issuedAt: isoDateSchema }).nullable(),
  gapMap: z.array(z.object({ skillId: skillIdSchema, name: localizedSchema, required: levelSchema, proven: levelSchema })),
  skills: z.array(skillRowSchema),
  roadmapNext: z.array(roadmapWeekSummarySchema).max(3),
  growth: z.array(growthPointSchema),
  offlinePack: z.object({ saved: z.number().int().min(0) }),
  /** Every graded challenge answer counts here. This is practice, not proof: only `verified` and `readiness` feed credentials. */
  practice: z.object({ answered: z.number().int(), correct: z.number().int(), today: z.number().int(), accuracy: z.number().min(0).max(100) })
});
export type Dashboard = z.infer<typeof dashboardSchema>;

/** GET /skills/me */
export const learnerSkillsSchema = z.object({ skills: z.array(skillRowSchema) });

/** GET /skills/me/:skillId/why: the "why this level" card. Same shape as an attempt result. */
export const whyParamsSchema = z.object({ skillId: skillIdSchema });

/** POST /reviews */
export const reviewRequestBodySchema = z.object({
  skillId: skillIdSchema,
  attemptId: objectIdSchema.optional(),
  reason: z.string().trim().min(5).max(500)
});
export const reviewRequestSchema = z.object({
  id: objectIdSchema,
  skillId: skillIdSchema,
  status: z.enum(['open', 'resolved']),
  createdAt: isoDateSchema
});
