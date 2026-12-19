import { Schema, model, type InferSchemaType } from 'mongoose';

/**
 * One adaptive run for one skill. Each served item gets its own `_id`, which the client sees as
 * `attemptId`; the graded Attempt document reuses that id, so served and graded items line up.
 */
const assessmentSchema = new Schema(
  {
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true },
    skillId: { type: String, required: true },
    status: { type: String, enum: ['active', 'done'], default: 'active' },
    untimed: { type: Boolean, default: false },
    thetaTrail: { type: [Number], required: true },
    items: [
      {
        challengeId: { type: String, required: true },
        servedAt: { type: Date, required: true },
        submittedAt: { type: Date },
        correct: { type: Boolean },
        practiceRuns: { type: Number, default: 0 }
      }
    ]
  },
  { versionKey: false, timestamps: true }
);

assessmentSchema.index({ learnerId: 1, status: 1 });

export type AssessmentDoc = InferSchemaType<typeof assessmentSchema>;
export const Assessment = model('Assessment', assessmentSchema);
