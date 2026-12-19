import { model, Schema } from 'mongoose';

/**
 * Questions written by the model, kept so the same code or topic is asked the same way every time.
 * The key is a hash of the input (project code) or the topic and variant (learning check).
 */
const generatedQuestionSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    kind: { type: String, enum: ['project', 'learning'], required: true },
    model: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true }
  },
  { versionKey: false, timestamps: { createdAt: true, updatedAt: false } }
);
export const GeneratedQuestion = model('GeneratedQuestion', generatedQuestionSchema);
