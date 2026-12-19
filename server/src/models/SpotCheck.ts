import { Schema, model, type InferSchemaType } from 'mongoose';

/**
 * A short question about a learner's own submitted code. It never changes a level by itself:
 * the result is shown to recruiters as context, and a failed check offers a human review.
 */
const spotCheckSchema = new Schema(
  {
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true },
    attemptId: { type: Schema.Types.ObjectId, ref: 'Attempt', required: true, unique: true },
    skillId: { type: String, required: true },
    challengeId: { type: String, required: true },
    lineNo: { type: Number, required: true },
    question: { type: String, required: true },
    excerpt: [{ _id: false, no: Number, text: String, asked: Boolean }],
    status: { type: String, enum: ['pending', 'passed', 'failed'], default: 'pending' },
    ticks: { type: [{ _id: false, criterion: String, met: String }], default: undefined },
    answeredAt: { type: Date }
  },
  { versionKey: false, timestamps: { createdAt: true, updatedAt: false } }
);
spotCheckSchema.index({ learnerId: 1, status: 1 });

export type SpotCheckDoc = InferSchemaType<typeof spotCheckSchema>;
export const SpotCheck = model('SpotCheck', spotCheckSchema);
