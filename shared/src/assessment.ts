import { z } from 'zod';
import { integritySignalsSchema, signedReportSchema } from './integrity.js';
import {
  explanationSchema, isoDateSchema, levelLabelSchema, levelSchema, localizedSchema, objectIdSchema, skillIdSchema
} from './common.js';

export const challengeTypeSchema = z.enum(['code', 'explain', 'predict-output', 'mcq']);

/** One served item on M2. Hidden tests and answer keys are never part of it. */
export const challengeItemSchema = z.object({
  attemptId: objectIdSchema,
  assessmentId: objectIdSchema,
  challengeId: z.string(),
  index: z.number().int().min(1),
  total: z.number().int().min(1),
  difficulty: z.number().int().min(1).max(5),
  type: challengeTypeSchema,
  skillId: skillIdSchema,
  topic: z.string(),
  title: localizedSchema,
  prompt: localizedSchema,
  starterCode: z.string().nullable(),
  fileName: z.string().nullable(),
  options: z.array(z.string()).nullable(),
  untimed: z.boolean()
});
export type ChallengeItem = z.infer<typeof challengeItemSchema>;

/** POST /assessments */
export const startAssessmentBodySchema = z.object({ skillId: skillIdSchema, untimed: z.boolean().optional() });
/** Skills that have at least one graded challenge, so the picker never offers an empty one. */
export const availableSkillsSchema = z.object({ skillIds: z.array(z.string()) });
export const startAssessmentSchema = z.object({ assessmentId: objectIdSchema, item: challengeItemSchema });

/** GET /assessments/:id/next */
export const nextItemSchema = z.object({ done: z.boolean(), item: challengeItemSchema.nullable() });

/** POST /attempts/:id/run: a practice run. Counts only, never the hidden inputs. */
export const runBodySchema = z.object({ code: z.string().max(20000) });
export const runResultSchema = z.object({ passed: z.number().int(), total: z.number().int(), failed: z.number().int() });

/** POST /attempts/:id/submit */
export const submitBodySchema = z
  .object({
    code: z.string().max(20000).optional(),
    answer: z.string().max(2000).optional(),
    explanation: explanationSchema.optional(),
    signals: integritySignalsSchema.optional(),
    deviceReport: signedReportSchema.optional()
  })
  .refine((b) => b.code !== undefined || b.answer !== undefined, { message: 'Send code or answer' });
export const submitResultSchema = z.object({
  attemptId: objectIdSchema,
  resultReady: z.boolean(),
  hasNext: z.boolean(),
  /** Whether this answer passed, so the learner sees the outcome of each item straight away. */
  correct: z.boolean().optional(),
  testsPassed: z.number().int().nullable().optional(),
  testsTotal: z.number().int().nullable().optional(),
  /** Set when a short follow-up question about the learner's own code is waiting (see spot checks). */
  spotCheckId: z.string().optional()
});

/** GET /attempts/:id/result and GET /skills/me/:skillId/why (M3). */
export const attemptResultSchema = z.object({
  attemptId: objectIdSchema,
  skillId: skillIdSchema,
  topic: z.string(),
  verified: z.boolean(),
  score: z.number().int().min(0).max(100),
  level: levelSchema,
  levelLabel: levelLabelSchema,
  components: z.array(
    z.object({
      key: z.enum(['tests', 'difficulty', 'rubric']),
      label: z.string(),
      weight: z.number(),
      points: z.number(),
      sentence: z.string()
    })
  ),
  rubric: z.array(
    z.object({ criterion: z.string(), met: z.enum(['yes', 'partial', 'no']), quote: z.string().nullable(), note: z.string() })
  ),
  failedLabels: z.array(z.string()),
  languageNote: z.string(),
  scoredBy: z.enum(['llm', 'keyword-fallback'])
});
export type AttemptResult = z.infer<typeof attemptResultSchema>;

/** GET /challenges/offline-pack */
export const offlinePackSchema = z.object({
  packToken: z.string(),
  expiresAt: isoDateSchema,
  items: z.array(challengeItemSchema.omit({ attemptId: true, assessmentId: true }).extend({ variantSeed: z.number().int() })).max(3)
});

/** POST /attempts/sync: offline answers. Idempotent on clientAttemptId. */
export const syncBodySchema = z.object({
  attempts: z
    .array(
      z.object({
        clientAttemptId: z.string().uuid(),
        packToken: z.string(),
        challengeId: z.string(),
        variantSeed: z.number().int(),
        code: z.string().max(20000).optional(),
        answer: z.string().max(2000).optional(),
        explanation: explanationSchema.optional(),
        startedAt: isoDateSchema,
        finishedAt: isoDateSchema
      })
    )
    .min(1)
    .max(20)
});
export type SyncBody = z.infer<typeof syncBodySchema>;
export const syncResultSchema = z.object({
  accepted: z.array(z.object({ clientAttemptId: z.string(), attemptId: objectIdSchema })),
  duplicates: z.array(z.string()),
  rejected: z.array(z.object({ clientAttemptId: z.string(), reason: z.string() }))
});
