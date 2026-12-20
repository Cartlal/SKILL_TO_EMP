import { Schema, model, type InferSchemaType } from 'mongoose';

export const DEVICE_CLASSES = ['basic-phone', 'mid-phone', 'shared-laptop', 'own-laptop'] as const;
export const CONNECTIVITY = ['patchy', 'daily-limit', 'stable'] as const;
export const UI_LANGUAGES = ['en', 'kn', 'hi', 'mr'] as const;

/**
 * A learner. Fields under `auditOnly` (gender, college tier, marks) exist only so the
 * fairness audit can compare groups. No scoring, search or credential code may read them.
 */
const learnerSchema = new Schema(
  {
    kitId: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    pseudonym: { type: String, required: true, unique: true },
    displayName: { type: String, required: true },
    preferredLanguage: { type: String, required: true },
    lang: { type: String, enum: UI_LANGUAGES, default: 'en' },
    workLanguages: { type: [String], default: [] },
    deviceClass: { type: String, enum: DEVICE_CLASSES, required: true },
    connectivity: { type: String, enum: CONNECTIVITY, required: true },
    hoursPerWeek: { type: Number, required: true, min: 0 },
    targetRoleId: { type: String, ref: 'Role', required: true },
    claimedSkills: { type: [String], default: [] },
    artefacts: { type: [String], default: [] },
    section: { type: String, required: true },
    shareNameWithInstitution: { type: Boolean, default: false },
    access: {
      untimed: { type: Boolean, default: false },
      voice: { type: Boolean, default: false },
      largeText: { type: Boolean, default: false }
    },
    auditOnly: {
      gender: { type: String },
      collegeTier: { type: String },
      marksPercent: { type: Number }
    },
    /** False from sign-up until the learner finishes the profile steps. Seeded learners are complete. */
    /** Learner-written profile text (headline, summary, education, projects, links). Never shown to recruiters. */
    profile: {
      headline: { type: String, default: '' },
      summary: { type: String, default: '' },
      education: { type: [{ _id: false, institution: String, degree: String, year: String }], default: [] },
      projects: { type: [{ _id: false, title: String, description: String, link: String, source: String, languages: [String] }], default: [] },
      links: { github: { type: String, default: '' }, linkedin: { type: String, default: '' }, portfolio: { type: String, default: '' } }
    },
    profileComplete: { type: Boolean, default: true },
    consentAt: { type: Date },
    startedAt: { type: Date, default: () => new Date() }
  },
  { versionKey: false, timestamps: true }
);

learnerSchema.index({ section: 1 });

export type LearnerDoc = InferSchemaType<typeof learnerSchema>;
export const Learner = model('Learner', learnerSchema);
