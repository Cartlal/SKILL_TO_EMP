import { Schema, model, type InferSchemaType } from 'mongoose';

/**
 * One answer by a learner. Attempts form a hash chain per learner: `hash` covers the
 * attempt's own fields plus `prevHash`, so rewriting any past attempt breaks every later hash.
 */
const attemptSchema = new Schema(
  {
    learnerId: { type: Schema.Types.ObjectId, ref: 'Learner', required: true },
    challengeId: { type: String, ref: 'Challenge', required: true },
    source: { type: String, enum: ['kit-history', 'live', 'offline-sync'], required: true },
    correct: { type: Boolean, required: true },
    secondsTaken: { type: Number, required: true, min: 0 },
    seq: { type: Number, required: true },
    // Live attempts only (kit history has none of these).
    assessmentId: { type: Schema.Types.ObjectId, ref: 'Assessment' },
    // Offline-synced attempts only: the client's id, which makes a repeated upload a no-op.
    clientAttemptId: { type: String },
    answer: { type: String },
    code: { type: String },
    explanation: { text: String, lang: String, inputMode: String },
    testsPassed: { type: Number },
    testsTotal: { type: Number },
    failedLabels: { type: [String], default: undefined },
    signals: { pasteCount: Number, largestPaste: Number, timeMs: Number, tabSwitches: Number, blurMs: Number, keystrokes: Number, corrections: Number, longestPauseMs: Number, pauseCount: Number },
    codeFingerprint: { type: String },
    variantIndex: { type: Number },
    // Assurance behind this result: set on the server, never trusted from the client.
    integrity: { tier: { type: String, enum: ['standard', 'secure'] }, deviceId: String, flags: { type: [String], default: undefined } },
    thetaBefore: { type: Number },
    thetaAfter: { type: Number },
    // Scoring (B4). Hashed with the rest, so a changed score breaks the chain.
    score: { type: Number },
    level: { type: Number },
    solvedDifficulty: { type: Number },
    attemptedDifficulty: { type: Number },
    rubricTicks: { type: [{ _id: false, criterion: String, met: String, quote: String, note: String }], default: undefined },
    scoredBy: { type: String },
    prevHash: { type: String, required: true },
    hash: { type: String, required: true }
  },
  { versionKey: false, timestamps: { createdAt: true, updatedAt: false } }
);

attemptSchema.index({ learnerId: 1, seq: 1 }, { unique: true });
attemptSchema.index({ challengeId: 1, codeFingerprint: 1 }, { sparse: true });
attemptSchema.index({ learnerId: 1, clientAttemptId: 1 }, { unique: true, partialFilterExpression: { clientAttemptId: { $type: 'string' } } });

export type AttemptDoc = InferSchemaType<typeof attemptSchema>;
export const Attempt = model('Attempt', attemptSchema);
