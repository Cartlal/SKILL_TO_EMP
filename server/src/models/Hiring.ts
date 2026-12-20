import { Schema, model } from 'mongoose';

/** A message for one user's bell. `link` is an in-app path. */
const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    link: { type: String, default: '' },
    read: { type: Boolean, default: false }
  },
  { versionKey: false, timestamps: { createdAt: true, updatedAt: false } }
);
notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });
export const Notification = model('Notification', notificationSchema);

const interviewSchema = new Schema(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    scheduledBy: { type: String, default: '' },
    jobId: { type: Schema.Types.ObjectId, ref: 'Job', required: true },
    candidacyId: { type: Schema.Types.ObjectId, ref: 'Candidacy', required: true },
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true },
    pseudonym: { type: String, required: true },
    scheduledAt: { type: Date, required: true },
    durationMin: { type: Number, default: 45 },
    mode: { type: String, enum: ['online', 'offline', 'telephone'], required: true },
    location: { type: String, default: '' },
    interviewers: { type: [String], default: [] },
    instructions: { type: String, default: '' },
    status: { type: String, enum: ['scheduled', 'completed', 'cancelled'], default: 'scheduled' },
    feedback: { rating: Number, recommend: String, notes: String, by: String, at: Date },
    history: [{ _id: false, action: String, at: Date, by: String }]
  },
  { versionKey: false, timestamps: true }
);
interviewSchema.index({ ownerUserId: 1, scheduledAt: 1 });
interviewSchema.index({ learnerId: 1, scheduledAt: 1 });
export const Interview = model('Interview', interviewSchema);

/** What was sent through the platform. Delivery is in-app only: the learner sees it in their bell. */
const messageSchema = new Schema(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sentBy: { type: String, default: '' },
    candidacyId: { type: Schema.Types.ObjectId, ref: 'Candidacy', required: true },
    jobId: { type: Schema.Types.ObjectId, ref: 'Job', required: true },
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true },
    pseudonym: { type: String, required: true },
    template: { type: String, default: '' },
    subject: { type: String, required: true },
    body: { type: String, required: true },
    channel: { type: String, default: 'in-app' },
    status: { type: String, enum: ['delivered', 'failed'], default: 'delivered' }
  },
  { versionKey: false, timestamps: { createdAt: true, updatedAt: false } }
);
messageSchema.index({ ownerUserId: 1, createdAt: -1 });
export const MessageLog = model('MessageLog', messageSchema);

const talentSchema = new Schema(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true },
    pseudonym: { type: String, required: true },
    tags: { type: [String], default: [] },
    note: { type: String, default: '' },
    savedBy: { type: String, default: '' }
  },
  { versionKey: false, timestamps: true }
);
talentSchema.index({ ownerUserId: 1, learnerId: 1 }, { unique: true });
export const TalentEntry = model('TalentEntry', talentSchema);

const offerSchema = new Schema(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdBy: { type: String, default: '' },
    candidacyId: { type: Schema.Types.ObjectId, ref: 'Candidacy', required: true },
    jobId: { type: Schema.Types.ObjectId, ref: 'Job', required: true },
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true },
    pseudonym: { type: String, required: true },
    designation: { type: String, required: true },
    salary: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    period: { type: String, enum: ['year', 'month'], default: 'year' },
    joiningDate: { type: Date, required: true },
    validUntil: { type: Date, default: null },
    conditions: { type: String, default: '' },
    status: { type: String, enum: ['draft', 'sent', 'accepted', 'declined', 'expired', 'withdrawn'], default: 'draft' },
    sentAt: { type: Date, default: null },
    respondedAt: { type: Date, default: null }
  },
  { versionKey: false, timestamps: true }
);
offerSchema.index({ ownerUserId: 1, createdAt: -1 });
offerSchema.index({ learnerId: 1, status: 1 });
export const Offer = model('Offer', offerSchema);

/** Extra recruiter accounts that work under one company owner. The owner is the company admin. */
const teamSchema = new Schema(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    memberUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    role: { type: String, enum: ['admin', 'manager', 'recruiter', 'interviewer'], required: true }
  },
  { versionKey: false, timestamps: true }
);
teamSchema.index({ ownerUserId: 1 });
export const TeamMember = model('TeamMember', teamSchema);

const questionSetSchema = new Schema(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: String, role: String, level: String, type: String, skills: [String],
    items: [{ _id: false, question: String, guide: String, criteria: [String], followUps: [String] }]
  },
  { versionKey: false, timestamps: true }
);
questionSetSchema.index({ ownerUserId: 1, createdAt: -1 });
export const QuestionSet = model('QuestionSet', questionSetSchema);

/** The summary of one resume check. The file itself is never kept. */
const resumeAnalysisSchema = new Schema(
  {
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    jobId: { type: Schema.Types.ObjectId, ref: 'Job', required: true },
    filename: String,
    result: { type: Schema.Types.Mixed, required: true }
  },
  { versionKey: false, timestamps: { createdAt: true, updatedAt: false } }
);
resumeAnalysisSchema.index({ ownerUserId: 1, createdAt: -1 });
export const ResumeAnalysis = model('ResumeAnalysis', resumeAnalysisSchema);
