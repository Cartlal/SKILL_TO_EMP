import { Schema, model } from 'mongoose';

/** A learner's weekly plan (M4). Rebuilt on role or hours change; milestone passes are kept. */
const roadmapSchema = new Schema(
  {
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true, unique: true },
    roleId: { type: String, required: true },
    hoursPerWeek: { type: Number, required: true },
    weeks: [
      {
        _id: false,
        n: { type: Number, required: true },
        skills: [{ _id: false, skillId: String, from: Number, to: Number }],
        resourceIds: { type: [String], default: [] },
        milestonePassed: { type: Boolean, default: false }
      }
    ]
  },
  { versionKey: false, timestamps: true }
);
export const Roadmap = model('Roadmap', roadmapSchema);

/** A signed credential (M5, W6). The payload is stored exactly as signed. */
const credentialSchema = new Schema(
  {
    _id: { type: String, required: true },
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    payloadHash: { type: String, required: true },
    signature: { type: String, required: true },
    issuerKeyId: { type: String, required: true },
    status: { type: String, enum: ['active', 'revoked'], default: 'active' },
    issuedAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    revokeReason: { type: String, default: null }
  },
  { versionKey: false, minimize: false }
);
credentialSchema.index({ learnerId: 1, issuedAt: -1 });
export const Credential = model('Credential', credentialSchema);

const shortlistSchema = new Schema(
  {
    recruiterUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    roleId: { type: String, required: true },
    pseudonym: { type: String, required: true },
    addedAt: { type: Date, default: () => new Date() }
  },
  { versionKey: false }
);
shortlistSchema.index({ recruiterUserId: 1, pseudonym: 1 }, { unique: true });
export const Shortlist = model('Shortlist', shortlistSchema);

/** Who looked at or changed what (W4 note, W7 audit log). Never holds a real name. */
const auditLogSchema = new Schema(
  {
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    actor: { type: String, required: true },
    action: { type: String, enum: ['view-profile', 'issue-credential', 'revoke-credential', 'export', 'resolve-review', 'approve-challenge', 'reject-challenge'], required: true },
    target: { type: String, required: true },
    at: { type: Date, default: () => new Date() }
  },
  { versionKey: false }
);
auditLogSchema.index({ at: -1 });
export const AuditLog = model('AuditLog', auditLogSchema);

/** One fairness audit run (W7), stored whole so the screen shows exactly what was computed. */
const fairnessRunSchema = new Schema(
  { at: { type: Date, required: true }, result: { type: Schema.Types.Mixed, required: true } },
  { versionKey: false, minimize: false }
);
export const FairnessRun = model('FairnessRun', fairnessRunSchema);

/** A "prove your project" submission (W2). */
const projectSchema = new Schema(
  {
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true },
    repoUrl: { type: String, required: true },
    source: { type: String, enum: ['github', 'sample'], required: true },
    stats: { files: Number, lines: Number, jsPercent: Number },
    detected: [{ _id: false, skillId: String, topic: String, level: Number, file: String, line: Number }],
    questions: [
      {
        _id: false,
        n: Number, file: String, code: String, prompt: String,
        criteria: [{ _id: false, key: String, label: String, met: { type: Boolean, default: null } }],
        state: { type: String, enum: ['open', 'answered', 'skipped'], default: 'open' },
        source: { type: String, enum: ['ai', 'template'], default: 'template' },
        answer: { type: String }
      }
    ],
    liveChange: {
      templateId: String,
      startedAt: { type: Date, default: null },
      deadline: { type: Date, default: null },
      testsPassed: { type: Number, default: null },
      testsTotal: { type: Number, default: null },
      done: { type: Boolean, default: false }
    },
    credited: [{ _id: false, skillId: String, level: Number }]
  },
  { versionKey: false, timestamps: true, minimize: false }
);
projectSchema.index({ learnerId: 1, createdAt: -1 });
export const ProjectSubmission = model('ProjectSubmission', projectSchema);
