import { z } from 'zod';
import { isoDateSchema } from './common.js';

/**
 * Learning library and pressure checks. A topic counts as completed only when the learner has
 * studied it and then passed a timed, written, two-stage check. See docs/LEARNING.md.
 */
export const topicStatusSchema = z.enum(['new', 'studying', 'ready', 'completed']);
export type TopicStatus = z.infer<typeof topicStatusSchema>;

export const learningCategorySchema = z.object({
  slug: z.string(),
  name: z.string(),
  note: z.string(),
  topics: z.number().int(),
  completed: z.number().int()
});

export const learningCategoriesSchema = z.object({
  categories: z.array(learningCategorySchema),
  totals: z.object({ topics: z.number().int(), completed: z.number().int(), studying: z.number().int() })
});

export const learningTopicSchema = z.object({
  slug: z.string(),
  title: z.string(),
  categorySlug: z.string(),
  category: z.string(),
  /** Words to search for free lessons. The client builds the search link. */
  searchQuery: z.string(),
  /** How many lesson videos the topic has. Zero means none are stored yet. */
  videoCount: z.number().int().default(0),
  status: topicStatusSchema,
  openedAt: isoDateSchema.nullable(),
  /** When the check unlocks. Null until the topic is opened. */
  readyAt: isoDateSchema.nullable(),
  completedAt: isoDateSchema.nullable(),
  bestScore: z.number().int().nullable(),
  attempts: z.number().int()
});
export type LearningTopic = z.infer<typeof learningTopicSchema>;

export const learningTopicsQuerySchema = z.object({
  category: z.string().max(120).optional(),
  q: z.string().trim().max(80).optional()
});

export const learningTopicsSchema = z.object({ items: z.array(learningTopicSchema) });

export const topicParamsSchema = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,140}$/) });

/** The check as the learner sees it. The twist and the rubric stay hidden until they are due. */
export const learningCheckSchema = z.object({
  id: z.string(),
  topicSlug: z.string(),
  topicTitle: z.string(),
  kind: z.enum(['scenario', 'estimate', 'spot-the-flaw', 'prioritise']),
  /** `ai` when the model wrote this scene for the topic, `bank` for a written one. */
  source: z.enum(['ai', 'bank']),
  state: z.enum(['stage1', 'stage2', 'passed', 'failed']),
  stage: z.union([z.literal(1), z.literal(2)]),
  prompt: z.string(),
  /** Stage 2 only: the new fact the learner must react to. */
  twist: z.string().nullable(),
  seconds: z.number().int(),
  deadline: isoDateSchema,
  minWords: z.number().int()
});
export type LearningCheck = z.infer<typeof learningCheckSchema>;

export const answerStageBodySchema = z.object({
  stage: z.union([z.literal(1), z.literal(2)]),
  text: z.string().trim().min(1).max(3000)
});

const tickSchema = z.object({ criterion: z.string(), met: z.enum(['yes', 'partial', 'no']), note: z.string() });

export const checkOutcomeSchema = z.object({
  /** The check to continue (stage 2 after stage 1), or null once it is finished. */
  next: learningCheckSchema.nullable(),
  /** Set when the check is finished. */
  result: z
    .object({
      passed: z.boolean(),
      score: z.number().int(),
      stages: z.array(z.object({ stage: z.union([z.literal(1), z.literal(2)]), inTime: z.boolean(), score: z.number().int(), ticks: z.array(tickSchema) })),
      message: z.string(),
      topic: learningTopicSchema
    })
    .nullable()
});

export const learningProgressSchema = z.object({
  completed: z.number().int(),
  studying: z.number().int(),
  total: z.number().int(),
  percent: z.number().int(),
  recent: z.array(z.object({ slug: z.string(), title: z.string(), completedAt: isoDateSchema, score: z.number().int() }))
});

/** GET /learning/recommended: library videos ranked by the skills the learner's role needs and they have not proven. */
export const recommendedQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(60).default(20) });
const gapSkillSchema = z.object({
  skillId: z.string(),
  name: z.object({ en: z.string(), kn: z.string().optional(), hi: z.string().optional() }),
  level: z.number().int(),
  requiredLevel: z.number().int()
});
export const recommendedVideoSchema = z.object({
  videoId: z.string(),
  title: z.string(),
  channel: z.string(),
  duration: z.string(),
  thumbnail: z.string(),
  topicSlug: z.string(),
  topicTitle: z.string(),
  category: z.string(),
  /** Higher first: the size of the gaps it closes, how directly the topic teaches them, and whether it is new to the learner. */
  score: z.number(),
  questions: z.number().int(),
  answered: z.number().int(),
  /** Every pop-up question answered: the video has been watched through. */
  watched: z.boolean(),
  topicCompleted: z.boolean(),
  /** The missing skills this video helps with, biggest help first. */
  forSkills: z.array(gapSkillSchema)
});
export const recommendedSchema = z.object({
  gaps: z.array(gapSkillSchema.extend({ topics: z.number().int() })),
  items: z.array(recommendedVideoSchema)
});
