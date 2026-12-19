import { model, Schema } from 'mongoose';

/**
 * A code task written by the model. It is checked by the server and then waits for a person.
 * Only an approved task is copied into the challenge bank. The reference solutions stay here
 * and are shown only to admins.
 */
const generatedChallengeSchema = new Schema(
  {
    skillId: { type: String, required: true },
    difficulty: { type: Number, min: 1, max: 5, required: true },
    status: { type: String, enum: ['pending-review', 'approved', 'rejected', 'failed-verification'], required: true },
    model: { type: String, required: true },
    draft: { type: Schema.Types.Mixed, required: true },
    report: [{ _id: false, name: String, ok: Boolean, detail: String }],
    challengeId: { type: String, default: null },
    reviewedBy: { type: String, default: null },
    reviewedAt: { type: Date, default: null },
    note: { type: String, default: null }
  },
  { versionKey: false, timestamps: true, minimize: false }
);
generatedChallengeSchema.index({ status: 1, createdAt: -1 });
export const GeneratedChallenge = model('GeneratedChallenge', generatedChallengeSchema);
