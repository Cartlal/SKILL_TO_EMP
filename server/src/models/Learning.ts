import { model, Schema, type InferSchemaType } from 'mongoose';

/**
 * One document per topic of the youth-employability learning map (25 categories, 381 topics).
 * The map comes from the reference portal's topic list; free lessons are found with `searchQuery`.
 */
const learningTopicSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    category: { type: String, required: true },
    categorySlug: { type: String, required: true, index: true },
    categoryOrder: { type: Number, required: true },
    categoryNote: { type: String, default: '' },
    order: { type: Number, required: true },
    searchQuery: { type: String, required: true }
  },
  { versionKey: false }
);
export type LearningTopicDoc = InferSchemaType<typeof learningTopicSchema>;
export const LearningTopic = model('LearningTopic', learningTopicSchema);

/** Where one learner is on one topic. `readyAt` is when the pressure check unlocks. */
const learningProgressSchema = new Schema(
  {
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true },
    topicSlug: { type: String, required: true },
    status: { type: String, enum: ['studying', 'completed'], default: 'studying' },
    openedAt: { type: Date, required: true },
    readyAt: { type: Date, required: true },
    completedAt: { type: Date, default: null },
    bestScore: { type: Number, default: null },
    attempts: { type: Number, default: 0 },
    failedChecks: { type: Number, default: 0 },
    lastFailedAt: { type: Date, default: null }
  },
  { versionKey: false, timestamps: true }
);
learningProgressSchema.index({ learnerId: 1, topicSlug: 1 }, { unique: true });
learningProgressSchema.index({ learnerId: 1, status: 1, completedAt: -1 });
export type LearningProgressDoc = InferSchemaType<typeof learningProgressSchema>;
export const LearningProgress = model('LearningProgress', learningProgressSchema);

/** One timed check. Answers keep the evaluator's ticks so the result can be shown again. */
const learningCheckSchema = new Schema(
  {
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true },
    topicSlug: { type: String, required: true },
    checkKey: { type: String, required: true },
    /** The question exactly as asked (written or generated), so scoring uses what the learner saw. */
    def: { type: Schema.Types.Mixed },
    source: { type: String, enum: ['ai', 'bank'], default: 'bank' },
    state: { type: String, enum: ['stage1', 'stage2', 'passed', 'failed'], default: 'stage1' },
    stageStartedAt: { type: Date, required: true },
    deadline: { type: Date, required: true },
    answers: [
      {
        _id: false,
        stage: { type: Number, enum: [1, 2], required: true },
        text: { type: String, required: true },
        inTime: { type: Boolean, required: true },
        score: { type: Number, required: true },
        ticks: [{ _id: false, criterion: String, met: String, note: String }],
        answeredAt: { type: Date, required: true }
      }
    ],
    score: { type: Number, default: null },
    scoredBy: { type: String, default: null }
  },
  { versionKey: false, timestamps: true }
);
learningCheckSchema.index({ learnerId: 1, topicSlug: 1, state: 1 });
export type LearningCheckDoc = InferSchemaType<typeof learningCheckSchema>;
export const LearningCheck = model('LearningCheck', learningCheckSchema);
