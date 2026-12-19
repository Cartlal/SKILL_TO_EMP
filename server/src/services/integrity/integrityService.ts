import { Types } from 'mongoose';
import type { IntegrityTier, SignedReport, IntegritySignals } from 'shared';
import { badRequest } from '../../lib/http.js';
import { createHash } from 'node:crypto';
import type { Attempt } from '../../models/Attempt.js';
import type { Device } from '../../models/Device.js';
import { codeFingerprint, explanationMentionsCode } from './fingerprint.js';
import { computeFlags } from './flags.js';
import { publicKeyFromRaw, reportFitsAttempt, reportSignatureValid } from './report.js';

export interface IntegrityDeps {
  devices: typeof Device;
  attempts: typeof Attempt;
}

export interface AssessInput {
  learnerId: Types.ObjectId;
  attemptId: string;
  type: string;
  servedAt: Date;
  submittedAt: Date;
  secondsTaken: number;
  signals?: IntegritySignals;
  signedReport?: SignedReport;
  challengeId: string;
  code?: string;
  /** Explanation text and its language; the code-mention check only runs for English text. */
  explanation?: { text: string; lang: string };
}

export interface Assessment {
  tier: IntegrityTier;
  deviceId?: string;
  flags: string[];
  codeFingerprint?: string;
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);

const MAX_DEVICES = 5;

export function createIntegrityService(deps: IntegrityDeps) {
  /** Registers the desktop app's public key for this learner. Repeating it is a no-op. */
  async function registerDevice(learnerId: string, body: { deviceId: string; publicKey: string }) {
    if (!publicKeyFromRaw(body.publicKey)) throw badRequest('Public key is not a valid Ed25519 key');
    const lid = new Types.ObjectId(learnerId);
    const existing = await deps.devices.findOne({ deviceId: body.deviceId }).lean();
    if (existing) {
      if (String(existing.learnerId) !== learnerId || existing.publicKey !== body.publicKey) throw badRequest('This device id is already registered');
      return { deviceId: existing.deviceId, registeredAt: existing.createdAt.toISOString() };
    }
    if ((await deps.devices.countDocuments({ learnerId: lid })) >= MAX_DEVICES) throw badRequest('Too many registered devices');
    const d = await deps.devices.create({ learnerId: lid, deviceId: body.deviceId, publicKey: body.publicKey });
    return { deviceId: d.deviceId, registeredAt: d.createdAt.toISOString() };
  }

  async function myDevices(learnerId: string) {
    const docs = await deps.devices.find({ learnerId }).sort({ createdAt: 1 }).lean();
    return { devices: docs.map((d) => ({ deviceId: d.deviceId, registeredAt: d.createdAt.toISOString() })) };
  }

  /**
   * The tier is `secure` only for a report that is signed by one of this learner's registered devices,
   * belongs to this attempt and covers its time window. Anything else falls back to `standard`.
   * A report that is present but wrong is recorded as a flag, never as an error, so a student is not
   * locked out by a clock or a reinstall.
   */
  async function assess(input: AssessInput): Promise<Assessment> {
    const fingerprint = input.code ? codeFingerprint(input.code, sha) : null;
    const similar = fingerprint
      ? (await deps.attempts.distinct('learnerId', { challengeId: input.challengeId, codeFingerprint: fingerprint, learnerId: { $ne: input.learnerId } })).length
      : 0;
    const checkable = Boolean(input.code && input.explanation && input.explanation.lang === 'en' && input.explanation.text.length >= 30);
    const base = {
      type: input.type, secondsTaken: input.secondsTaken, signals: input.signals, similarLearners: similar,
      explanationMentionsCode: checkable ? explanationMentionsCode(input.explanation?.text ?? '', input.code ?? '') : undefined
    };
    const extra = fingerprint ? { codeFingerprint: fingerprint } : {};
    const sr = input.signedReport;
    if (!sr) return { tier: 'standard', flags: computeFlags(base), ...extra };

    const device = await deps.devices.findOne({ deviceId: sr.report.deviceId, learnerId: input.learnerId }).lean();
    const key = device ? publicKeyFromRaw(device.publicKey) : null;
    const fits = reportFitsAttempt(sr.report, input.attemptId, input.servedAt.getTime(), input.submittedAt.getTime());
    if (!device || !key || !reportSignatureValid(sr.report, sr.signature, key) || !fits) {
      return { tier: 'standard', flags: [...computeFlags(base), 'A desktop report was sent but could not be verified'], ...extra };
    }
    const clean = sr.report.blockedScans === 0;
    return { tier: clean ? 'secure' : 'standard', deviceId: device.deviceId, flags: computeFlags({ ...base, report: sr.report }), ...extra };
  }

  return { registerDevice, myDevices, assess };
}

export type IntegrityService = ReturnType<typeof createIntegrityService>;
