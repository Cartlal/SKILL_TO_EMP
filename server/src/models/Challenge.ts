import { Schema, model, type InferSchemaType } from 'mongoose';

export const CHALLENGE_TYPES = ['code', 'explain', 'predict-output', 'mcq'] as const;

/**
 * An assessment item. Kit items (I001 to I040) are warm-up items checked against `answerKey`.
 * `irtB` is the difficulty on the logit scale used by the adaptive engine: the calibrated value
 * when there is enough history, otherwise the kit's published difficulty.
 */
const testSchema = {
  type: [
    {
      _id: false,
      args: { type: Schema.Types.Mixed, required: true },
      expected: { type: Schema.Types.Mixed },
      setup: { type: Schema.Types.Mixed },
      label: { en: { type: String, required: true }, kn: { type: String } }
    }
  ],
  default: undefined
};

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
    // Fields below are for our own code items (C-...). Hidden tests never leave the server.
    title: { en: { type: String }, kn: { type: String }, hi: { type: String } },
    starterCode: { type: String },
    fileName: { type: String },
    entry: { type: String },
    harness: { type: String, default: '' },
    hiddenTests: testSchema,
    /** Alternative tasks for the same item. A learner sees the base item or one of these, by seed. */
    variants: {
      type: [
        {
          _id: false,
          title: { en: String, kn: String },
          prompt: { en: { type: String, required: true }, kn: String },
          entry: String,
          starterCode: String,
          harness: String,
          hiddenTests: testSchema
        }
      ],
      default: undefined
    },
    /** True for tasks written by the model, verified by the server and approved by a person. */
    generated: { type: Boolean, default: false },
    rubric: { type: [{ _id: false, criterion: String, description: String }], default: undefined },
    kitDifficulty: { type: Number },
    irtB: { type: Number, required: true },
    irtSource: { type: String, enum: ['calibrated', 'kit'], required: true },
    difficulty: { type: Number, min: 1, max: 5, required: true },
    stats: {
      attempts: { type: Number, default: 0 },
      passes: { type: Number, default: 0 }
    }
  },
  // minimize: false keeps empty objects such as an expected {} in hidden tests.
  { versionKey: false, minimize: false }
);

challengeSchema.index({ skillIds: 1, irtB: 1 });

export type ChallengeDoc = InferSchemaType<typeof challengeSchema>;
export const Challenge = model('Challenge', challengeSchema);
