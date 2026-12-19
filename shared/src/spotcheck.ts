import { z } from 'zod';
import { explanationSchema, isoDateSchema, skillIdSchema } from './common.js';

/** A short question about the learner's own submitted code. See docs/DESKTOP_AND_INTEGRITY.md. */
export const spotCheckStatusSchema = z.enum(['pending', 'passed', 'failed']);

export const spotCheckSchema = z.object({
  id: z.string(),
  skillId: skillIdSchema,
  status: spotCheckStatusSchema,
  question: z.string(),
  /** A few lines of the learner's own code around the line being asked about. */
  excerpt: z.array(z.object({ no: z.number().int(), text: z.string(), asked: z.boolean() })),
  createdAt: isoDateSchema
});
export type SpotCheck = z.infer<typeof spotCheckSchema>;

/** GET /spot-checks/pending */
export const pendingSpotChecksSchema = z.object({ items: z.array(z.object({ id: z.string(), skillId: skillIdSchema, createdAt: isoDateSchema })) });

/** POST /spot-checks/:id/answer */
export const spotCheckAnswerBodySchema = z.object({ explanation: explanationSchema });
export const spotCheckResultSchema = z.object({
  status: spotCheckStatusSchema,
  ticks: z.array(z.object({ criterion: z.string(), met: z.enum(['yes', 'partial', 'no']) })),
  /** Plain words for the learner. A failed check never lowers a level; it offers a human review. */
  message: z.string()
});
