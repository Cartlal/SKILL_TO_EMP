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
    action: { type: String, enum: ['view-profile', 'issue-credential', 'revoke-credential', 'export', 'resolve-review', 'approve-challenge', 'reject-challenge', 'send-invite', 'reveal-contact', 'verify-recruiter', 'reinstate-credential', 'stage-change', 'bulk-action', 'offer', 'team', 'analyze-resume', 'delete-job', 'password-change', 'review-questions'], required: true },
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
    credited: [{ _id: false, skillId: String, level: Number }],
    /** Plain-language reasons from the focus-mode and camera counters. Empty means nothing stood out. */
    integrity: { flags: { type: [String], default: undefined } }
  },
  { versionKey: false, timestamps: true, minimize: false }
);
projectSchema.index({ learnerId: 1, createdAt: -1 });
export const ProjectSubmission = model('ProjectSubmission', projectSchema);

/** A job a recruiter is hiring for. Match scores are computed against `skills`, never stored. */
const jobSchema = new Schema(
  {
    recruiterUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    roleId: { type: String, required: true },
    description: { type: String, default: '' },
    skills: [{ _id: false, skillId: String, minLevel: Number, must: { type: Boolean, default: true } }],
    workLanguages: { type: [String], default: [] },
    openings: { type: Number, default: 1 },
    status: { type: String, enum: ['draft', 'open', 'paused', 'closed'], default: 'open' },
    // Extra posting details. All optional so jobs created before this existed keep working.
    company: String, department: String, category: String, employmentType: String, workMode: String, location: String,
    qualification: String, preferredSkillsText: String, experienceMin: Number, experienceMax: Number,
    salaryMin: Number, salaryMax: Number, deadline: Date, requiredDocuments: [String], additional: String
  },
  { versionKey: false, timestamps: true }
);
export const Job = model('Job', jobSchema);

/**
 * One candidate's journey through one job. `consent` is the learner's say: contact details are
 * shown to the recruiter only when it is 'accepted'.
 */
const candidacySchema = new Schema(
  {
    jobId: { type: Schema.Types.ObjectId, ref: 'Job', required: true },
    recruiterUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true },
    pseudonym: { type: String, required: true },
    stage: { type: String, enum: ['applied', 'review', 'shortlisted', 'invited', 'interviewing', 'interview_done', 'selected', 'offered', 'hired', 'rejected'], default: 'shortlisted' },
    consent: { type: String, enum: ['none', 'pending', 'accepted', 'declined'], default: 'none' },
    /** 'applied' when the learner applied; 'recruiter' when the recruiter shortlisted or invited first. */
    source: { type: String, enum: ['applied', 'recruiter'], default: 'recruiter' },
    message: { type: String, default: '' },
    note: { type: String, default: '' },
    reason: { type: String, default: '' },
    sentAt: { type: Date, default: null },
    respondedAt: { type: Date, default: null },
    rating: { type: Number, min: 1, max: 5, default: null },
    notes: [{ _id: false, text: String, by: String, at: Date }],
    history: [{ _id: false, stage: String, at: Date, by: String, reason: String }]
  },
  { versionKey: false, timestamps: true }
);
candidacySchema.index({ jobId: 1, learnerId: 1 }, { unique: true });
candidacySchema.index({ learnerId: 1, consent: 1 });
export const Candidacy = model('Candidacy', candidacySchema);

/** A recruiter's company details and the admin's decision. Without an approved one, invites are refused. */
const recruiterProfileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    company: { type: String, required: true },
    website: { type: String, default: '' },
    about: { type: String, default: '' },
    industry: { type: String, default: '' }, email: { type: String, default: '' }, phone: { type: String, default: '' },
    address: { type: String, default: '' }, city: { type: String, default: '' }, state: { type: String, default: '' }, country: { type: String, default: '' },
    size: { type: String, default: '' }, established: { type: Number, default: null }, logoUrl: { type: String, default: '' },
    prefs: {
      notifyApplications: { type: Boolean, default: true }, notifyInterviews: { type: Boolean, default: true },
      notifyOffers: { type: Boolean, default: true }, notifyJobs: { type: Boolean, default: true },
      digest: { type: String, enum: ['off', 'daily', 'weekly'], default: 'off' }
    },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    decisionNote: { type: String, default: '' },
    decidedBy: { type: String, default: '' },
    submittedAt: { type: Date, default: () => new Date() },
    decidedAt: { type: Date, default: null }
  },
  { versionKey: false, timestamps: true }
);
export const RecruiterProfile = model('RecruiterProfile', recruiterProfileSchema);
