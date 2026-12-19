import { Schema, model, type InferSchemaType } from 'mongoose';

/** One skill from the kit taxonomy (S01 to S32). Level descriptors follow the kit's 0 to 4 scale. */
const skillSchema = new Schema(
  {
    _id: { type: String, required: true },
    name: {
      en: { type: String, required: true },
      kn: { type: String },
      hi: { type: String }
    },
    category: { type: String, required: true },
    prereqs: { type: [String], default: [] },
    alsoCalled: { type: [String], default: [] },
    levelDescriptors: { type: Map, of: String, default: {} }
  },
  { versionKey: false }
);

export type SkillDoc = InferSchemaType<typeof skillSchema>;
export const Skill = model('Skill', skillSchema);
