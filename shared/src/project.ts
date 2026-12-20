import { z } from 'zod';
import { explanationSchema, isoDateSchema, levelSchema, localizedSchema, objectIdSchema, skillIdSchema } from './common.js';
import { integritySignalsSchema } from './integrity.js';

const stepState = z.enum(['done', 'active', 'locked']);

/** POST /projects. Public GitHub repositories only; zip upload comes later as multipart. */
export const createProjectBodySchema = z.object({
  repoUrl: z
    .string()
    .trim()
    .url()
    .regex(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/, 'Use a link like https://github.com/user/repo')
});

/** GET /projects/:id (W2). */
export const projectSchema = z.object({
  id: objectIdSchema,
  repoUrl: z.string(),
  steps: z.object({ submit: stepState, skills: stepState, explain: stepState, live: stepState }),
  stats: z.object({ files: z.number().int(), lines: z.number().int(), jsPercent: z.number() }).nullable(),
  detected: z.array(
    z.object({ skillId: skillIdSchema, name: localizedSchema, topic: z.string(), level: levelSchema, file: z.string(), line: z.number().int() })
  ),
  questions: z.array(
    z.object({
      n: z.number().int().min(1),
      file: z.string(),
      code: z.string(),
      prompt: z.string(),
      criteria: z.array(z.object({ key: z.string(), label: z.string(), met: z.boolean().nullable() })),
      state: z.enum(['open', 'answered', 'skipped']),
      /** `ai` when the model wrote the question from this code, `template` for the fixed fallback. */
      source: z.enum(['ai', 'template']).default('template')
    })
  ),
  liveChange: z.object({
    task: z.string(),
    minutes: z.number().int(),
    state: z.enum(['locked', 'ready', 'running', 'done']),
    deadline: isoDateSchema.nullable(),
    testsPassed: z.number().int().nullable(),
    testsTotal: z.number().int().nullable()
  }),
  /** Present once the live change is done: what was credited and, in plain words, why or why not. */
  result: z
    .object({
      passed: z.number().int(),
      total: z.number().int(),
      credited: z.array(z.object({ skillId: skillIdSchema, name: localizedSchema, level: levelSchema })),
      reasons: z.array(z.string())
    })
    .nullable()
});
export type Project = z.infer<typeof projectSchema>;

/** POST /projects/:id/answers: answer or skip one question. */
export const projectAnswerBodySchema = z
  .object({ questionN: z.number().int().min(1), answer: explanationSchema.optional(), skip: z.boolean().optional() })
  .refine((b) => Boolean(b.answer) !== Boolean(b.skip), { message: 'Send an answer or skip: true, not both' });

export const liveChangeStartSchema = z.object({ task: z.string(), starterCode: z.string(), deadline: isoDateSchema });
/** `signals` carries the focus-mode and camera counters for the whole project proof. Counts only, never images. */
export const liveChangeSubmitBodySchema = z.object({ code: z.string().min(1).max(20000), signals: integritySignalsSchema.optional() });
export const liveChangeResultSchema = z.object({
  passed: z.number().int(),
  total: z.number().int(),
  inTime: z.boolean(),
  credited: z.array(z.object({ skillId: skillIdSchema, level: levelSchema }))
});
