import { Schema, model, type InferSchemaType } from 'mongoose';

export const CHALLENGE_TYPES = ['code', 'explain', 'predict-output', 'mcq'] as const;

/**
 * An assessment item. Kit items (I001 to I040) are warm-up items checked against `answerKey`.
 * `irtB` is the difficulty on the logit scale used by the adaptive engine: the calibrated value
 * when there is enough history, otherwise the kit's published difficulty.
 */
const challengeSchema = new Schema(
  {
    _id: { type: String, required: true },
    skillIds: { type: [String], required: true },
    type: { type: String, enum: CHALLENGE_TYPES, required: true },
    topic: { type: String },
    prompt: {
      en: { type: String, required: true },
      kn: { type: String },
      hi: { type: String }
    },
    answerKey: { type: String },
    kitDifficulty: { type: Number },
    irtB: { type: Number, required: true },
    irtSource: { type: String, enum: ['calibrated', 'kit'], required: true },
    difficulty: { type: Number, min: 1, max: 5, required: true },
    stats: {
      attempts: { type: Number, default: 0 },
      passes: { type: Number, default: 0 }
    }
  },
  { versionKey: false }
);

challengeSchema.index({ skillIds: 1, irtB: 1 });

export type ChallengeDoc = InferSchemaType<typeof challengeSchema>;
export const Challenge = model('Challenge', challengeSchema);
