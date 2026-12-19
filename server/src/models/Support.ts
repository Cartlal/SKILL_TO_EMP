import { Schema, model } from 'mongoose';

/**
 * Evaluator results keyed by a hash of (task, criteria, explanation). An identical answer always
 * gets identical ticks, even though the model itself can vary slightly between calls.
 */
const evalCacheSchema = new Schema(
  {
    _id: { type: String, required: true },
    ticks: { type: [{ _id: false, criterion: String, met: String, quote: String, note: String }], required: true },
    scoredBy: { type: String, required: true },
    model: { type: String }
  },
  { versionKey: false, timestamps: { createdAt: true, updatedAt: false } }
);
export const EvalCache = model('EvalCache', evalCacheSchema);

/** A learner asking for a human to look at a level (M3 "Request human review"). */
const reviewRequestSchema = new Schema(
  {
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true },
    skillId: { type: String, required: true },
    attemptId: { type: Schema.Types.ObjectId, ref: 'Attempt' },
    reason: { type: String, required: true },
    status: { type: String, enum: ['open', 'resolved'], default: 'open' },
    resolution: { type: String },
    newLevel: { type: Number },
    /** What the reviewer decided. Old reviews resolved before this field have none. */
    decision: { type: String, enum: ['confirm', 'change', 'reject'] },
    previousLevel: { type: Number },
    resolvedBy: { type: String },
    resolvedAt: { type: Date }
  },
  { versionKey: false, timestamps: true }
);
reviewRequestSchema.index({ status: 1, createdAt: 1 });
export const ReviewRequest = model('ReviewRequest', reviewRequestSchema);
