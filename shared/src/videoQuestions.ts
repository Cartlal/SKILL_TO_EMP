import { z } from 'zod';

/**
 * Questions that appear while a lesson video plays. The learner sees the question and options;
 * the right answer and the explanation come back only after they answer.
 */
const options = z.array(z.string().trim().min(1).max(200)).length(4);

export const videoAnswerResultSchema = z.object({
  chosenIndex: z.number().int().min(0).max(3),
  correct: z.boolean(),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string()
});

export const playerQuestionSchema = z.object({
  id: z.string(),
  atSeconds: z.number().int(),
  text: z.string(),
  options,
  /** Null until the learner has answered. */
  answered: videoAnswerResultSchema.nullable()
});

export const playerVideoSchema = z.object({
  videoId: z.string(),
  title: z.string(),
  channel: z.string(),
  duration: z.string(),
  durationSeconds: z.number().int(),
  embedUrl: z.string(),
  thumbnail: z.string(),
  questions: z.array(playerQuestionSchema)
});

export const topicVideosSchema = z.object({
  slug: z.string(),
  title: z.string(),
  /** False when the admin has switched questions off for everything or for this video. */
  videos: z.array(playerVideoSchema.extend({ questionsOn: z.boolean() }))
});

export const answerVideoQuestionBodySchema = z.object({ chosenIndex: z.number().int().min(0).max(3) });

// Admin
export const videoQuestionBodySchema = z.object({
  topicSlug: z.string().regex(/^[a-z0-9-]{1,140}$/),
  videoId: z.string().regex(/^[A-Za-z0-9_-]{6,20}$/),
  atSeconds: z.number().int().min(0).max(36000),
  text: z.string().trim().min(5).max(400),
  options,
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().trim().max(600).default(''),
  active: z.boolean().default(true)
});

export const videoQuestionPatchSchema = videoQuestionBodySchema.omit({ topicSlug: true, videoId: true }).partial();

export const adminVideoQuestionSchema = z.object({
  id: z.string(),
  topicSlug: z.string(),
  videoId: z.string(),
  atSeconds: z.number().int(),
  text: z.string(),
  options,
  correctIndex: z.number().int(),
  explanation: z.string(),
  active: z.boolean(),
  source: z.enum(['ai', 'admin']),
  /** What the model read when it wrote this: captions, or only the title. Null for hand-written. */
  basis: z.enum(['transcript', 'title']).nullable(),
  /** Hand-written questions are approved. Model-written ones wait for an admin before students see them. */
  review: z.enum(['pending', 'approved', 'rejected']),
  /** How many learners answered, and how many of those were right. */
  answered: z.number().int(),
  correct: z.number().int()
});

export const adminTopicVideosSchema = z.object({
  slug: z.string(),
  title: z.string(),
  globalOn: z.boolean(),
  /** True when the server has a model key, so Generate will work. */
  canGenerate: z.boolean(),
  videos: z.array(z.object({
    videoId: z.string(), title: z.string(), channel: z.string(), duration: z.string(), durationSeconds: z.number().int(),
    embedUrl: z.string(), on: z.boolean(), questions: z.array(adminVideoQuestionSchema)
  }))
});

export const adminVideoTopicsQuerySchema = z.object({ q: z.string().trim().max(80).optional(), category: z.string().max(120).optional() });

export const adminVideoTopicsSchema = z.object({
  globalOn: z.boolean(),
  items: z.array(z.object({ slug: z.string(), title: z.string(), category: z.string(), videos: z.number().int(), questions: z.number().int() })),
  totals: z.object({ topics: z.number().int(), videos: z.number().int(), questions: z.number().int(), pending: z.number().int() })
});

export const generateVideoQuestionBodySchema = z.object({
  topicSlug: z.string().regex(/^[a-z0-9-]{1,140}$/),
  videoId: z.string().regex(/^[A-Za-z0-9_-]{6,20}$/),
  /** Replace this one question with a fresh one at the same time. Omit to fill the video with 5. */
  replaceQuestionId: z.string().max(64).optional()
});

export const videoSwitchBodySchema = z.object({
  scope: z.enum(['global', 'video']),
  videoId: z.string().regex(/^[A-Za-z0-9_-]{6,20}$/).optional(),
  enabled: z.boolean()
}).refine((b) => b.scope === 'global' || !!b.videoId, { message: 'videoId is required for a video switch' });

export const videoSwitchResultSchema = z.object({ scope: z.string(), enabled: z.boolean() });

export const videoTopicParamsSchema = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,140}$/) });
