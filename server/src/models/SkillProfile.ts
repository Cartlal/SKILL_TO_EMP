import { Schema, model, type InferSchemaType } from 'mongoose';

/**
 * A learner's proven levels. Claimed skills from the kit never appear here: only evidence does.
 * Every level change appends a snapshot, which drives the growth line on M5, W1 and W4.
 */
const skillProfileSchema = new Schema(
  {
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true, unique: true },
    skills: [
      {
        _id: false,
        skillId: { type: String, required: true },
        level: { type: Number, min: 0, max: 4, required: true },
        score: { type: Number, min: 0, max: 100, required: true },
        source: { type: String, enum: ['challenge-verified', 'project-verified'], required: true },
        evidence: { type: [Schema.Types.ObjectId], default: [] },
        updatedAt: { type: Date, required: true }
      }
    ],
    snapshots: [{ _id: false, at: { type: Date, required: true }, levels: { type: Map, of: Number } }]
  },
  { versionKey: false, timestamps: true }
);

skillProfileSchema.index({ 'skills.skillId': 1, 'skills.level': 1 });

export type SkillProfileDoc = InferSchemaType<typeof skillProfileSchema>;
export const SkillProfile = model('SkillProfile', skillProfileSchema);
