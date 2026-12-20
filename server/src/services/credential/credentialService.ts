import { randomBytes } from 'node:crypto';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { LEVEL_LABELS, type CredentialPayload } from 'shared';
import { HttpError, notFound } from '../../lib/http.js';
import type { Learner } from '../../models/Learner.js';
import type { AuditLog, Credential } from '../../models/Platform.js';
import type { Role } from '../../models/Role.js';
import type { Skill } from '../../models/Skill.js';
import type { SkillProfile } from '../../models/SkillProfile.js';
import { gapRows } from '../gap/gap.js';
import { growthPoints } from '../home/homeService.js';
import type { IssuerKey } from './keys.js';
import { shareFragment, signPayload, verifyPayload } from './sign.js';

export const ISSUER = 'Skill//Emp demo issuer';

export interface CredentialDeps {
  credentials: typeof Credential;
  learners: typeof Learner;
  roles: typeof Role;
  skills: typeof Skill;
  profiles: typeof SkillProfile;
  audit: typeof AuditLog;
  key: IssuerKey;
  publicOrigin: string;
  now?: () => Date;
}

type Name = { en: string; kn?: string; hi?: string };
interface ProfileSkill { skillId: string; level: number; source: string }

/** The signed payload. Built only from pseudonym, role and proven levels: there is no field for a name, college or marks. */
export function buildPayload(input: {
  id: string; issuedAt: Date; kid: string; pseudonym: string; role: { _id: string; title: string };
  skills: ProfileSkill[]; names: Map<string, Name>; required: string[];
}): CredentialPayload {
  const proven = input.skills.filter((s) => s.level >= 1)
    .sort((a, b) => Number(input.required.includes(b.skillId)) - Number(input.required.includes(a.skillId)) || a.skillId.localeCompare(b.skillId));
  const fromProject = proven.filter((s) => s.source === 'project-verified').length;
  return {
    id: input.id,
    type: ['VerifiableCredential', 'SkillCredential'],
    issuer: ISSUER,
    issuerKeyId: input.kid,
    issuedAt: input.issuedAt.toISOString(),
    holder: { pseudonym: input.pseudonym },
    role: { id: input.role._id, title: input.role.title },
    skills: proven.map((s) => ({
      skillId: s.skillId, name: input.names.get(s.skillId) ?? { en: s.skillId }, level: s.level,
      levelLabel: LEVEL_LABELS[s.level] ?? 'None', source: s.source as 'challenge-verified'
    })),
    conditions: 'unproctored',
    evidenceSummary: `${proven.length} skills: ${proven.length - fromProject} from adaptive challenges, ${fromProject} from a project with a live change.`
  };
}

/** Shared by the service and the seed, so both issue under the same rule. */
export const canIssueFor = (skills: { level: number }[]) => skills.some((s) => s.level >= 2);

export const newCredentialId = () => `cred_${randomBytes(3).toString('hex')}`;

export function createCredentialService(deps: CredentialDeps) {
  const now = deps.now ?? (() => new Date());

  async function holder(learnerId: string) {
    const learner = await deps.learners.findById(learnerId, { pseudonym: 1, targetRoleId: 1 }).lean();
    if (!learner) throw notFound('Learner not found');
    const role = await deps.roles.findById(learner.targetRoleId).lean();
    if (!role) throw notFound('Target role not found');
    const profile = await deps.profiles.findOne({ learnerId: learner._id }).lean();
    const skills = (profile?.skills ?? []).map((s) => ({ skillId: s.skillId, level: s.level, source: s.source }));
    return { learner, role, profile, skills };
  }

  /** A credential certifies proven skills, not role fit (fit is shown to recruiters separately). */
  function canIssue(_role: unknown, skills: ProfileSkill[]) {
    return canIssueFor(skills) ? { ok: true, reason: null } : { ok: false, reason: 'Prove at least one skill at Working level first.' };
  }

  const shareUrl = (c: { _id: string; payload: unknown; signature: string }) => `/verify/${c._id}${shareFragment(c.payload, c.signature)}`;

  function view(c: { _id: string; status: string; issuedAt: Date; payload: unknown; signature: string }) {
    return {
      id: c._id, status: c.status as 'active', issuedAt: c.issuedAt.toISOString(), payload: c.payload as CredentialPayload,
      signature: c.signature, shareUrl: shareUrl(c), qrUrl: `/api/credentials/${c._id}/qr.png`, pdfUrl: `/api/credentials/${c._id}/card.pdf`
    };
  }

  async function mine(learnerId: string) {
    const h = await holder(learnerId);
    const c = await deps.credentials.findOne({ learnerId: h.learner._id }).sort({ issuedAt: -1 }).lean();
    const proven = gapRows(h.role.required, h.skills).filter((r) => r.state !== 'gap').length;
    return {
      credential: c ? view(c) : null,
      proven: { count: proven, required: h.role.required.length },
      growth: growthPoints((h.profile?.snapshots ?? []) as never),
      canIssue: canIssue(h.role, h.skills)
    };
  }

  /** Issues a new credential and revokes the previous one, so only the latest proof is valid. */
  async function issue(learnerId: string) {
    const h = await holder(learnerId);
    const check = canIssue(h.role, h.skills);
    if (!check.ok) throw new HttpError(409, 'NOT_READY', check.reason ?? 'Not ready');
    const names = new Map((await deps.skills.find({}, { name: 1 }).lean()).map((s) => [s._id, s.name as Name]));
    const id = newCredentialId();
    const issuedAt = now();
    const payload = buildPayload({ id, issuedAt, kid: deps.key.kid, pseudonym: h.learner.pseudonym, role: h.role, skills: h.skills, names, required: h.role.required.map((r) => r.skillId) });
    const signed = signPayload(payload, deps.key.privateKey);
    await deps.credentials.updateMany({ learnerId: h.learner._id, status: 'active' }, { $set: { status: 'revoked', revokedAt: issuedAt, revokeReason: 'Replaced by a newer credential' } });
    await deps.credentials.create({ _id: id, learnerId: h.learner._id, payload, ...signed, issuerKeyId: deps.key.kid, issuedAt });
    await deps.audit.create({ actor: h.learner.pseudonym, action: 'issue-credential', target: id });
    return mine(learnerId);
  }

  /** Public. The page compares the link's copy with this one and checks the signature itself. */
  async function verify(id: string) {
    const c = await deps.credentials.findById(id).lean();
    if (!c) throw notFound('No credential with this id');
    return {
      id: c._id, status: c.status as 'active', payload: c.payload as CredentialPayload, payloadHash: c.payloadHash, signature: c.signature,
      issuerKeyId: c.issuerKeyId, revokedAt: c.revokedAt ? c.revokedAt.toISOString() : null, revokeReason: c.revokeReason ?? null, checkedAt: now().toISOString()
    };
  }

  async function revoke(id: string, reason: string, actor: string) {
    const c = await deps.credentials.findById(id);
    if (!c) throw notFound('No credential with this id');
    if (c.status !== 'revoked') Object.assign(c, { status: 'revoked', revokedAt: now(), revokeReason: reason });
    await c.save();
    await deps.audit.create({ actor, action: 'revoke-credential', target: id });
    return verify(id);
  }

  /** Admin list: every credential with the server's own signature check, searchable by id or pseudonym. */
  async function adminList(q: { q?: string; status: 'active' | 'revoked' | 'all'; page: number; pageSize: number }) {
    const filter: Record<string, unknown> = {};
    if (q.status !== 'all') filter.status = q.status;
    if (q.q) {
      const term = q.q.trim();
      const owners = await deps.learners.find({ pseudonym: new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }, { _id: 1 }).lean();
      filter.$or = [{ _id: new RegExp(`^${term.replace(/[^A-Za-z0-9_]/g, '')}`, 'i') }, { learnerId: { $in: owners.map((o) => o._id) } }];
    }
    const [total, rows] = await Promise.all([
      deps.credentials.countDocuments(filter),
      deps.credentials.find(filter).sort({ issuedAt: -1 }).skip((q.page - 1) * q.pageSize).limit(q.pageSize).lean()
    ]);
    const who = new Map((await deps.learners.find({ _id: { $in: rows.map((r) => r.learnerId) } }, { pseudonym: 1 }).lean()).map((l) => [String(l._id), l.pseudonym]));
    return {
      total, page: q.page, pageSize: q.pageSize,
      items: rows.map((c) => {
        const payload = c.payload as { role?: { id?: string }; skills?: unknown[] };
        return {
          id: c._id, pseudonym: who.get(String(c.learnerId)) ?? 'unknown', roleId: payload.role?.id ?? '', skills: payload.skills?.length ?? 0,
          status: c.status as 'active' | 'revoked', issuedAt: c.issuedAt.toISOString(), revokedAt: c.revokedAt ? c.revokedAt.toISOString() : null,
          revokeReason: c.revokeReason ?? null, signatureValid: signatureValid(c)
        };
      })
    };
  }

  /** Undo a revoke made in error. The signed payload is unchanged, so the credential verifies again. */
  async function reinstate(id: string, reason: string, actor: { userId: string; label: string }) {
    const c = await deps.credentials.findById(id);
    if (!c) throw notFound('No credential with this id');
    if (c.status !== 'revoked') throw new HttpError(409, 'NOT_REVOKED', 'This credential is not revoked');
    Object.assign(c, { status: 'active', revokedAt: null, revokeReason: null });
    await c.save();
    await deps.audit.create({ actorUserId: actor.userId, actor: actor.label, action: 'reinstate-credential', target: `${id}: ${reason}` });
    return verify(id);
  }

  const issuer = () => ({ issuer: ISSUER, keys: [{ kid: deps.key.kid, alg: 'Ed25519' as const, publicKey: deps.key.publicRaw, fingerprint: deps.key.fingerprint }] });

  async function ownCredential(learnerId: string, id: string) {
    const c = await deps.credentials.findOne({ _id: id, learnerId }).lean();
    if (!c) throw notFound('No credential with this id');
    return c;
  }

  async function qr(learnerId: string, id: string): Promise<Buffer> {
    const c = await ownCredential(learnerId, id);
    return QRCode.toBuffer(`${deps.publicOrigin}${shareUrl(c)}`, { errorCorrectionLevel: 'M', margin: 1, width: 360 });
  }

  /** A one-page printable card with the QR code. The QR is the proof; the text is for people. */
  async function pdf(learnerId: string, id: string): Promise<Buffer> {
    const c = await ownCredential(learnerId, id);
    const p = c.payload as CredentialPayload;
    const qrPng = await qr(learnerId, id);
    const doc = new PDFDocument({ size: 'A5', layout: 'landscape', margin: 36 });
    const chunks: Buffer[] = [];
    doc.on('data', (b: Buffer) => chunks.push(b));
    const done = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));
    doc.font('Helvetica-Bold').fontSize(22).text('UDYOG SETU');
    doc.font('Helvetica').fontSize(9).text(`VERIFIED SKILL CREDENTIAL  //  ${c._id.toUpperCase()}  //  ${c.status.toUpperCase()}`);
    doc.moveDown().font('Helvetica-Bold').fontSize(18).text(p.holder.pseudonym);
    doc.font('Helvetica').fontSize(11).text(`${p.role.title}  //  issued ${p.issuedAt.slice(0, 10)}  //  unproctored`);
    doc.moveDown(0.6);
    for (const s of p.skills) doc.fontSize(11).text(`${s.name.en}  -  ${s.levelLabel}  (${s.source})`);
    doc.moveDown(0.6).fontSize(8).fillColor('#555').text('Scan the code or open the link to check it is Valid, Tampered or Revoked. No college name or marks appear on this card.', { width: 330 });
    doc.image(qrPng, 420, 60, { width: 130 });
    doc.end();
    return done;
  }

  /** Server-side check of a stored credential, used by the recruiter evidence view. */
  const signatureValid = (c: { payload: unknown; signature: string }) => verifyPayload(c.payload, c.signature, deps.key.publicKey);

  return { mine, issue, verify, revoke, adminList, reinstate, issuer, qr, pdf, signatureValid };
}

export type CredentialService = ReturnType<typeof createCredentialService>;
