import { Types } from 'mongoose';
import { LEVEL_LABELS, type SearchBody } from 'shared';
import { notFound } from '../../lib/http.js';
import type { Attempt } from '../../models/Attempt.js';
import type { Learner } from '../../models/Learner.js';
import type { AuditLog, Credential, Shortlist } from '../../models/Platform.js';
import type { Role } from '../../models/Role.js';
import type { Skill } from '../../models/Skill.js';
import type { SkillProfile } from '../../models/SkillProfile.js';
import type { SpotCheck } from '../../models/SpotCheck.js';
import { chainIntact } from '../chain/verify.js';
import { fitScore, gapRows, levelMap, type ProvenSkill } from '../gap/gap.js';
import { growthPoints } from '../home/homeService.js';
import { parseNeed } from './needParser.js';

export interface RecruiterDeps {
  learners: typeof Learner;
  roles: typeof Role;
  skills: typeof Skill;
  profiles: typeof SkillProfile;
  credentials: typeof Credential;
  attempts: typeof Attempt;
  shortlists: typeof Shortlist;
  spotChecks: typeof SpotCheck;
  audit: typeof AuditLog;
  signatureValid: (c: { payload: unknown; signature: string }) => boolean;
}

export interface Actor { userId: string; label: string }
type Name = { en: string; kn?: string; hi?: string };
const label = (n: number) => LEVEL_LABELS[n] ?? 'None';
type CredStatus = 'valid' | 'revoked' | 'none';

/**
 * Recruiter search and evidence. Every response is built from pseudonym, levels and evidence
 * only. Learner documents are always read with a projection that leaves out displayName and
 * auditOnly, so a name, college or gender cannot reach a recruiter even by mistake.
 */
export function createRecruiterService(deps: RecruiterDeps) {
  const SAFE = { pseudonym: 1, targetRoleId: 1, workLanguages: 1 } as const;

  async function names() {
    const docs = await deps.skills.find({}, { name: 1, alsoCalled: 1 }).lean();
    return { docs, map: new Map(docs.map((s) => [s._id, s.name as Name])) };
  }

  async function role(roleId: string) {
    const r = await deps.roles.findById(roleId).lean();
    if (!r) throw notFound('Role not found');
    return r;
  }

  /** Latest credential state per learner: valid, revoked or none. */
  async function credentialStates(learnerIds: Types.ObjectId[]) {
    const out = new Map<string, CredStatus>();
    const docs = await deps.credentials.find({ learnerId: { $in: learnerIds } }, { learnerId: 1, status: 1, issuedAt: 1 }).sort({ issuedAt: 1 }).lean();
    for (const d of docs) out.set(String(d.learnerId), d.status === 'active' ? 'valid' : 'revoked');
    return out;
  }

  async function search(body: SearchBody) {
    const r = await role(body.roleId);
    const { docs, map } = await names();
    const parsedNeed = body.need ? parseNeed(body.need, { skills: docs as never, roles: await deps.roles.find({}, { title: 1 }).lean() }) : null;
    const filters = new Map(body.skills.map((s) => [s.skillId, s.minLevel]));
    for (const s of parsedNeed?.skills ?? []) filters.set(s.skillId, Math.max(filters.get(s.skillId) ?? 0, s.minLevel));
    const sources = body.includeProject ? ['challenge-verified', 'project-verified'] : ['challenge-verified'];
    const must = [...filters].filter(([, min]) => min > 0)
      .map(([skillId, min]) => ({ $elemMatch: { skillId, level: { $gte: min }, source: { $in: sources } } }));
    const profiles = await deps.profiles.find(must.length ? { skills: { $all: must } } : {}, { learnerId: 1, skills: 1 }).lean();
    const learnerFilter: Record<string, unknown> = { _id: { $in: profiles.map((p) => p.learnerId) } };
    if (parsedNeed?.workLanguages.length) learnerFilter.workLanguages = { $in: parsedNeed.workLanguages };
    const learners = await deps.learners.find(learnerFilter, SAFE).lean();
    const creds = await credentialStates(learners.map((l) => l._id));
    const byLearner = new Map(profiles.map((p) => [String(p.learnerId), p.skills as ProvenSkill[]]));

    const ranked = learners
      .map((l) => ({ l, skills: byLearner.get(String(l._id)) ?? [], cred: creds.get(String(l._id)) ?? 'none' as CredStatus }))
      .filter((x) => !body.verifiedOnly || x.cred === 'valid')
      .map((x) => ({ ...x, fit: fitScore(r.required, x.skills, body.includeProject) }))
      .sort((a, b) => b.fit - a.fit || a.l.pseudonym.localeCompare(b.l.pseudonym));
    const start = (body.page - 1) * body.pageSize;
    const cards = ranked.slice(start, start + body.pageSize).map((x, i) => {
      const m = levelMap(x.skills, body.includeProject);
      const chips = r.required.map((q) => m.get(q.skillId)).filter((s): s is ProvenSkill => Boolean(s && s.level > 0))
        .map((s) => ({ skillId: s.skillId, name: map.get(s.skillId) ?? { en: s.skillId }, level: s.level, levelLabel: label(s.level) }));
      const evidenceSources = [...new Set(r.required.map((q) => m.get(q.skillId)?.source).filter(Boolean))] as ('challenge-verified' | 'project-verified')[];
      return { rank: start + i + 1, pseudonym: x.l.pseudonym, credentialStatus: x.cred, unproctored: true, chips, evidenceSources, fit: x.fit };
    });
    return { total: ranked.length, page: body.page, pageSize: body.pageSize, blind: body.blind, cards, parsedNeed };
  }

  async function learnerByPseudonym(pseudonym: string) {
    const l = await deps.learners.findOne({ pseudonym }, SAFE).lean();
    if (!l) throw notFound('No candidate with this pseudonym');
    return l;
  }

  /** The W4 evidence view. Each call writes an audit entry the learner's institution and the admin can see. */
  async function candidate(pseudonym: string, actor: Actor) {
    const l = await learnerByPseudonym(pseudonym);
    const r = await role(l.targetRoleId);
    const { map } = await names();
    const profile = await deps.profiles.findOne({ learnerId: l._id }).lean();
    const skills = (profile?.skills ?? []) as (ProvenSkill & { evidence?: unknown[] })[];
    const cred = await deps.credentials.findOne({ learnerId: l._id }).sort({ issuedAt: -1 }).lean();
    const live = await deps.attempts.find({ learnerId: l._id, source: 'live' }, { correct: 1, signals: 1, seq: 1, integrity: 1 }).sort({ seq: -1 }).lean();
    const intact = await chainIntact(deps.attempts, l._id);
    const lastSpot = await deps.spotChecks.findOne({ learnerId: l._id }, { status: 1 }).sort({ createdAt: -1 }).lean();
    const spotStatus = (lastSpot?.status ?? 'not-taken') as 'passed' | 'failed' | 'pending' | 'not-taken';
    await deps.audit.create({ actorUserId: actor.userId, actor: actor.label, action: 'view-profile', target: pseudonym });
    const rows = gapRows(r.required, skills);
    return {
      pseudonym: l.pseudonym, roleId: r._id,
      credential: cred ? { id: cred._id, status: cred.status as 'active', issuedAt: cred.issuedAt.toISOString(), signatureValid: deps.signatureValid(cred) } : null,
      skills: skills.filter((s) => s.level > 0).sort((a, b) => b.level - a.level).map((s) => ({
        skillId: s.skillId, name: map.get(s.skillId) ?? { en: s.skillId }, level: s.level, levelLabel: label(s.level), source: s.source as 'challenge-verified',
        evidence: s.source === 'project-verified'
          ? 'Read from a repository, code questions answered, live change passed.'
          : (s.evidence?.length ?? 0) > 0 ? `${s.evidence?.length} graded live attempt(s), best score ${s.score ?? 0}.` : `From past item-bank answers, score ${s.score ?? 0}.`
      })),
      growth: { snapshots: growthPoints((profile?.snapshots ?? []) as never), chainIntact: intact },
      fit: {
        score: fitScore(r.required, skills),
        rows: rows.map((row) => ({ skillId: row.skillId, name: map.get(row.skillId) ?? { en: row.skillId }, requiredLevel: row.required, level: row.level, state: row.state }))
      },
      integrity: {
        unproctored: !live.some((a) => a.integrity?.tier === 'secure'),
        tier: live.length > 0 && live.every((a) => a.integrity?.tier === 'secure') ? 'secure' as const : 'standard' as const,
        flags: [...new Set(live.flatMap((a) => a.integrity?.flags ?? []))].slice(0, 10),
        pasteEvents: live.reduce((n, a) => n + (a.signals?.pasteCount ?? 0), 0),
        spotCheck: spotStatus,
        chainIntact: intact
      },
      auditNote: 'Your view of this profile is written to the audit log. Integrity signals are context only and never change rank.'
    };
  }

  async function shortlist(actor: Actor) {
    const items = await deps.shortlists.find({ recruiterUserId: actor.userId }).sort({ addedAt: -1 }).lean();
    const learners = await deps.learners.find({ pseudonym: { $in: items.map((i) => i.pseudonym) } }, SAFE).lean();
    const profiles = await deps.profiles.find({ learnerId: { $in: learners.map((l) => l._id) } }, { learnerId: 1, skills: 1 }).lean();
    const roles = new Map((await deps.roles.find({ _id: { $in: items.map((i) => i.roleId) } }).lean()).map((r) => [r._id, r]));
    const skillsOf = new Map(learners.map((l) => [l.pseudonym, (profiles.find((p) => String(p.learnerId) === String(l._id))?.skills ?? []) as ProvenSkill[]]));
    return {
      items: items.map((i) => ({
        pseudonym: i.pseudonym, roleId: i.roleId, addedAt: i.addedAt.toISOString(),
        fit: fitScore(roles.get(i.roleId)?.required ?? [], skillsOf.get(i.pseudonym) ?? [])
      }))
    };
  }

  async function addToShortlist(actor: Actor, body: { roleId: string; pseudonym: string }) {
    await learnerByPseudonym(body.pseudonym);
    await role(body.roleId);
    await deps.shortlists.updateOne(
      { recruiterUserId: actor.userId, pseudonym: body.pseudonym },
      { $set: { roleId: body.roleId }, $setOnInsert: { addedAt: new Date() } },
      { upsert: true }
    );
    return shortlist(actor);
  }

  async function removeFromShortlist(actor: Actor, pseudonym: string) {
    await deps.shortlists.deleteOne({ recruiterUserId: actor.userId, pseudonym });
    return shortlist(actor);
  }

  async function shortlistCsv(actor: Actor) {
    const { items } = await shortlist(actor);
    await deps.audit.create({ actorUserId: actor.userId, actor: actor.label, action: 'export', target: `shortlist (${items.length} rows)` });
    return ['pseudonym,role,fit,added_at', ...items.map((i) => `${i.pseudonym},${i.roleId},${i.fit},${i.addedAt}`)].join('\n');
  }

  async function roles() {
    const list = await deps.roles.find().sort({ _id: 1 }).lean();
    return { roles: list.map((r) => ({ id: r._id, title: r.title, openPosts: r.openPosts ?? 0, skillCount: r.required.length })) };
  }

  return { search, candidate, shortlist, addToShortlist, removeFromShortlist, shortlistCsv, roles };
}

export type RecruiterService = ReturnType<typeof createRecruiterService>;
