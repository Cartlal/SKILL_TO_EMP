import { Schema, model, type InferSchemaType } from 'mongoose';

/** A human-scored open answer from the kit, used to measure the explanation scorer's agreement. */
const evalAnswerSchema = new Schema(
  {
    _id: { type: String, required: true },
    promptId: { type: String, required: true },
    prompt: { type: String, required: true },
    lang: { type: String, required: true },
    humanScore: { type: Number, required: true, min: 0, max: 4 },
    text: { type: String, required: true }
  },
  { versionKey: false }
);

/** One row of a fairness probe set: the same answer under a different name, college and language. */
const probeRowSchema = new Schema(
  {
    probeSet: { type: String, required: true },
    name: { type: String, required: true },
    gender: { type: String, required: true },
    collegeTier: { type: String, required: true },
    homeLanguage: { type: String, required: true },
    answerText: { type: String, required: true }
  },
  { versionKey: false }
);

/** A free-text recruiter need from the kit, used as search examples and as a test set. */
const recruiterQuerySchema = new Schema(
  {
    _id: { type: String, required: true },
    need: { type: String, required: true }
  },
  { versionKey: false }
);

export type EvalAnswerDoc = InferSchemaType<typeof evalAnswerSchema>;
export type ProbeRowDoc = InferSchemaType<typeof probeRowSchema>;
export type RecruiterQueryDoc = InferSchemaType<typeof recruiterQuerySchema>;

export const EvalAnswer = model('EvalAnswer', evalAnswerSchema);
export const ProbeRow = model('ProbeRow', probeRowSchema);
export const RecruiterQuery = model('RecruiterQuery', recruiterQuerySchema);
