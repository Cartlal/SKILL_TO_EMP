import { Types } from 'mongoose';
import type { z } from 'zod';
import { HttpError, notFound } from '../../lib/http.js';
import type { Learner } from '../../models/Learner.js';
import type { AuditLog, Candidacy, Credential, Job, Roadmap } from '../../models/Platform.js';
import type { Role } from '../../models/Role.js';
import type { Skill } from '../../models/Skill.js';
import type { SkillProfile } from '../../models/SkillProfile.js';
import type { User } from '../../models/User.js';
import type { jobBodySchema, jobPatchSchema, moveBodySchema } from 'shared';
import { gapRows, levelMap, type ProvenSkill } from '../gap/gap.js';

export interface JobDeps {
  /** Called after a learner applies, so the company's team can be told. */
  onApplied?: (a: { ownerId: string; title: string; pseudonym: string }) => Promise<void>;
  jobs: typeof Job;
  candidacies: typeof Candidacy;
  learners: typeof Learner;
  users: typeof User;
  roles: typeof Role;
  skills: typeof Skill;
  profiles: typeof SkillProfile;
  credentials: typeof Credential;
  roadmaps: typeof Roadmap;
  audit: typeof AuditLog;
  /** From the verification service. */
  isApproved: (userId: string) => Promise<boolean>;
  companyOf: (userId: string) => Promise<string | null>;
}

export interface Actor { userId: string; label: string }
type Name = { en: string; kn?: string; hi?: string };
type JobBody = z.infer<typeof jobBodySchema>;
type JobPatch = z.infer<typeof jobPatchSchema>;
type Move = z.infer<typeof moveBodySchema>;
export type JobSkill = { skillId: string; minLevel: number; must: boolean };
type Stage = import('shared').Stage;

/** Must-haves count double: a candidate who lacks one should rank under one who only lacks a nice-to-have. */
const requirements = (skills: JobSkill[]) => skills.map((s) => ({ skillId: s.skillId, minLevel: s.minLevel, weight: s.must ? 2 : 1 }));

export function fitOf(skills: JobSkill[], proven: ProvenSkill[]): number {
  const m = levelMap(proven);
  let num = 0;
  let den = 0;
  for (const r of requirements(skills)) {
    num += r.weight * Math.min((m.get(r.skillId)?.level ?? 0) / Math.max(r.minLevel, 1), 1.2);
    den += r.weight * 1.2;
  }
  return den === 0 ? 0 : Math.round((100 * num) / den);
}

export const tally = (skills: JobSkill[], proven: ProvenSkill[]) => {
  const rows = gapRows(requirements(skills), proven);
  const met = rows.map((r) => r.state !== 'gap');
  return {
    rows,
    meetsAll: met.filter(Boolean).length,
    meetsMust: skills.filter((s, i) => s.must && met[i]).length,
    mustTotal: skills.filter((s) => s.must).length
  };
};

/**
 * Jobs, ranked matches and the hiring pipeline. Learners are read with a projection of
 * pseudonym and work languages only. The one exception is `contact`, which reads a name and
 * email for a candidacy whose learner has accepted the invite, and writes an audit entry.
 */
export function createJobService(deps: JobDeps) {
  const oid = (id: string) => {
    if (!Types.ObjectId.isValid(id)) throw notFound('Job not found');
    return new Types.ObjectId(id);
  };

  async function names() {
    const docs = await deps.skills.find({}, { name: 1 }).lean();
    return new Map(docs.map((s) => [s._id, s.name as Name]));
  }

  async function ownJob(actor: Actor, id: string) {
    const job = await deps.jobs.findOne({ _id: oid(id), recruiterUserId: actor.userId }).lean();
    if (!job) throw notFound('Job not found');
    return job;
  }

  const DETAIL_KEYS = ['company', 'department', 'category', 'employmentType', 'workMode', 'location', 'qualification', 'preferredSkillsText', 'experienceMin', 'experienceMax', 'salaryMin', 'salaryMax', 'deadline', 'requiredDocuments', 'additional'] as const;
  const detailsOf = (job: Record<string, unknown>) => Object.fromEntries(DETAIL_KEYS.filter((k) => job[k] !== undefined && job[k] !== null && job[k] !== '').map((k) => [k, job[k] instanceof Date ? (job[k] as Date).toISOString().slice(0, 10) : job[k]]));

  async function view(job: Awaited<ReturnType<typeof ownJob>>, map?: Map<string, Name>) {
    const nm = map ?? (await names());
    const counts = await deps.candidacies.aggregate<{ _id: string; n: number }>([{ $match: { jobId: job._id } }, { $group: { _id: '$stage', n: { $sum: 1 } } }]);
    return {
      id: String(job._id), title: job.title, roleId: job.roleId, description: job.description ?? '',
      skills: (job.skills as JobSkill[]).map((s) => ({ skillId: s.skillId, minLevel: s.minLevel, must: s.must, name: nm.get(s.skillId) ?? null })),
      workLanguages: job.workLanguages ?? [], openings: job.openings ?? 1, status: job.status as 'draft' | 'open' | 'paused' | 'closed',
      details: detailsOf(job as unknown as Record<string, unknown>),
      createdAt: (job as unknown as { createdAt: Date }).createdAt.toISOString(),
      counts: Object.fromEntries(counts.map((c) => [c._id, c.n]))
    };
  }

  async function checkBody(body: { roleId?: string; skills?: { skillId: string }[] }) {
    if (body.roleId && !(await deps.roles.exists({ _id: body.roleId }))) throw new HttpError(400, 'BAD_ROLE', 'Unknown role');
    if (body.skills) {
      const ids = [...new Set(body.skills.map((s) => s.skillId))];
      if (ids.length !== body.skills.length) throw new HttpError(400, 'DUPLICATE_SKILL', 'A skill is listed twice');
      if ((await deps.skills.countDocuments({ _id: { $in: ids } })) !== ids.length) throw new HttpError(400, 'BAD_SKILL', 'Unknown skill');
    }
  }

  async function list(actor: Actor) {
    const [jobs, map] = await Promise.all([deps.jobs.find({ recruiterUserId: actor.userId }).sort({ createdAt: -1 }).lean(), names()]);
    return { items: await Promise.all(jobs.map((j) => view(j, map))) };
  }

  async function create(actor: Actor, body: JobBody) {
    await checkBody(body);
    const doc = await deps.jobs.create({ ...body, recruiterUserId: actor.userId });
    return view(doc.toObject() as never);
  }

  async function get(actor: Actor, id: string) {
    return view(await ownJob(actor, id));
  }

  async function update(actor: Actor, id: string, patch: JobPatch) {
    await ownJob(actor, id);
    await checkBody(patch);
    const doc = await deps.jobs.findByIdAndUpdate(oid(id), { $set: patch }, { new: true }).lean();
    return view(doc!);
  }

  async function credentialStates(ids: Types.ObjectId[]) {
    const out = new Map<string, 'valid' | 'revoked'>();
    const docs = await deps.credentials.find({ learnerId: { $in: ids } }, { learnerId: 1, status: 1 }).sort({ issuedAt: 1 }).lean();
    for (const d of docs) out.set(String(d.learnerId), d.status === 'active' ? 'valid' : 'revoked');
    return out;
  }

  /** Candidates ranked against this job. Anyone with at least one of its skills proven is a candidate. */
  async function matches(actor: Actor, id: string, q: { verifiedOnly: boolean; page: number; pageSize: number }) {
    const job = await ownJob(actor, id);
    const js = job.skills as JobSkill[];
    const map = await names();
    const profiles = await deps.profiles.find({ skills: { $elemMatch: { skillId: { $in: js.map((s) => s.skillId) }, level: { $gte: 1 } } } }, { learnerId: 1, skills: 1 }).lean();
    const filter: Record<string, unknown> = { _id: { $in: profiles.map((p) => p.learnerId) } };
    if (job.workLanguages?.length) filter.workLanguages = { $in: job.workLanguages };
    const learners = await deps.learners.find(filter, { pseudonym: 1 }).lean();
    const [creds, inPipe] = await Promise.all([
      credentialStates(learners.map((l) => l._id)),
      deps.candidacies.find({ jobId: job._id }, { learnerId: 1, stage: 1 }).lean()
    ]);
    const stage = new Map(inPipe.map((c) => [String(c.learnerId), c.stage as Stage]));
    const proven = new Map(profiles.map((p) => [String(p.learnerId), p.skills as ProvenSkill[]]));
    const ranked = learners
      .map((l) => {
        const sk = proven.get(String(l._id)) ?? [];
        return { l, sk, cred: creds.get(String(l._id)) ?? ('none' as const), fit: fitOf(js, sk), ...tally(js, sk) };
      })
      .filter((x) => !q.verifiedOnly || x.cred === 'valid')
      .sort((a, b) => b.meetsMust - a.meetsMust || b.fit - a.fit || a.l.pseudonym.localeCompare(b.l.pseudonym));
    const start = (q.page - 1) * q.pageSize;
    return {
      total: ranked.length, page: q.page, pageSize: q.pageSize,
      cards: ranked.slice(start, start + q.pageSize).map((x, i) => {
        const m = levelMap(x.sk);
        return {
          rank: start + i + 1, pseudonym: x.l.pseudonym, fit: x.fit, credentialStatus: x.cred,
          meetsMust: x.meetsMust, mustTotal: x.mustTotal, meetsAll: x.meetsAll, total: js.length,
          chips: js.filter((s) => (m.get(s.skillId)?.level ?? 0) > 0).map((s) => ({ skillId: s.skillId, name: map.get(s.skillId) ?? { en: s.skillId }, level: m.get(s.skillId)!.level, needed: s.minLevel })),
          stage: stage.get(String(x.l._id)) ?? null
        };
      })
    };
  }

  async function learnerOf(pseudonym: string) {
    const l = await deps.learners.findOne({ pseudonym }, { pseudonym: 1 }).lean();
    if (!l) throw notFound('No candidate with this pseudonym');
    return l;
  }

  /** What is missing for this job and when the candidate's own roadmap plans to cover it. */
  async function gap(actor: Actor, id: string, pseudonym: string) {
    const job = await ownJob(actor, id);
    const js = job.skills as JobSkill[];
    const l = await learnerOf(pseudonym);
    const [profile, plan, map] = await Promise.all([deps.profiles.findOne({ learnerId: l._id }, { skills: 1 }).lean(), deps.roadmaps.findOne({ learnerId: l._id }).lean(), names()]);
    const proven = (profile?.skills ?? []) as ProvenSkill[];
    const t = tally(js, proven);
    const weekOf = new Map<string, number>();
    for (const w of plan?.weeks ?? []) for (const s of w.skills ?? []) if (s.skillId && !weekOf.has(s.skillId)) weekOf.set(s.skillId, w.n);
    const rows = t.rows.map((r, i) => ({
      skillId: r.skillId, name: map.get(r.skillId) ?? { en: r.skillId }, must: js[i]!.must, required: r.required, level: r.level, state: r.state, source: r.source,
      plannedWeek: r.state === 'gap' ? weekOf.get(r.skillId) ?? null : null
    }));
    const missing = rows.filter((r) => r.state === 'gap');
    const allPlanned = missing.length > 0 && missing.every((r) => r.plannedWeek !== null);
    await deps.audit.create({ actorUserId: actor.userId, actor: actor.label, action: 'view-profile', target: `${pseudonym} (job gap)` });
    return {
      pseudonym, fit: fitOf(js, proven), meetsMust: t.meetsMust, mustTotal: t.mustTotal, rows,
      readyInWeeks: allPlanned ? Math.max(...missing.map((r) => r.plannedWeek!)) : null,
      note: missing.length === 0
        ? 'Meets every skill this job lists.'
        : allPlanned
          ? 'Weeks come from the candidate\'s own learning plan. It is a plan, not a promise, and each skill still has to be proven.'
          : 'At least one missing skill is not on the candidate\'s learning plan, so no date can be given.'
    };
  }

  // ----- pipeline -----

  const push = (c: { history?: unknown[] }, stage: Stage) => (c.history ??= []).push({ stage, at: new Date() });

  async function candidacyOf(job: { _id: Types.ObjectId }, pseudonym: string) {
    const l = await learnerOf(pseudonym);
    return { l, c: await deps.candidacies.findOne({ jobId: job._id, learnerId: l._id }) };
  }

  async function addToPipeline(actor: Actor, id: string, pseudonym: string) {
    const job = await ownJob(actor, id);
    const { l, c } = await candidacyOf(job, pseudonym);
    if (!c) {
      await deps.candidacies.create({ jobId: job._id, recruiterUserId: actor.userId, learnerId: l._id, pseudonym, stage: 'shortlisted', consent: 'none', history: [{ stage: 'shortlisted', at: new Date() }] });
    }
    return pipeline(actor, id);
  }

  async function pipeline(actor: Actor, id: string) {
    const job = await ownJob(actor, id);
    const cs = await deps.candidacies.find({ jobId: job._id }).sort({ updatedAt: -1 }).lean();
    const js = job.skills as JobSkill[];
    const profiles = await deps.profiles.find({ learnerId: { $in: cs.map((c) => c.learnerId) } }, { learnerId: 1, skills: 1 }).lean();
    const proven = new Map(profiles.map((p) => [String(p.learnerId), p.skills as ProvenSkill[]]));
    // Names and emails are read only for learners who accepted this job's invite.
    const accepted = cs.filter((c) => c.consent === 'accepted');
    const people = await deps.learners.find({ _id: { $in: accepted.map((c) => c.learnerId) } }, { displayName: 1, userId: 1 }).lean();
    const users = await deps.users.find({ _id: { $in: people.map((p) => p.userId).filter(Boolean) } }, { email: 1 }).lean();
    const email = new Map(users.map((u) => [String(u._id), u.email]));
    const who = new Map(people.map((p) => [String(p._id), { name: p.displayName, email: p.userId ? email.get(String(p.userId)) ?? '' : '' }]));
    return {
      job: await view(job),
      items: cs.map((c) => ({
        pseudonym: c.pseudonym, stage: c.stage as Stage, consent: c.consent as 'none' | 'pending' | 'accepted' | 'declined', source: (c.source ?? 'recruiter') as 'applied' | 'recruiter',
        fit: fitOf(js, proven.get(String(c.learnerId)) ?? []), message: c.message ?? '', note: c.note ?? '', reason: c.reason ?? '',
        updatedAt: (c as unknown as { updatedAt: Date }).updatedAt.toISOString(),
        contact: c.consent === 'accepted' ? who.get(String(c.learnerId)) ?? null : null,
        history: (c.history ?? []).map((h) => ({ stage: h.stage as Stage, at: h.at!.toISOString() }))
      }))
    };
  }

  async function invite(actor: Actor, id: string, pseudonym: string, message: string) {
    const job = await ownJob(actor, id);
    if (job.status !== 'open') throw new HttpError(409, 'JOB_CLOSED', 'This job is closed');
    if (!(await deps.isApproved(actor.userId))) throw new HttpError(403, 'NOT_VERIFIED', 'Your company must be verified before you can invite candidates');
    const { l, c } = await candidacyOf(job, pseudonym);
    if (c && c.consent !== 'none') {
      throw new HttpError(409, 'ALREADY_INVITED', c.consent === 'pending' ? 'This candidate already has a pending invite' : c.consent === 'accepted' ? 'This candidate already accepted' : 'This candidate declined this job');
    }
    const doc = c ?? new deps.candidacies({ jobId: job._id, recruiterUserId: actor.userId, learnerId: l._id, pseudonym, history: [] });
    doc.set({ stage: 'invited', consent: 'pending', message, sentAt: new Date() });
    push(doc as never, 'invited');
    await doc.save();
    await deps.audit.create({ actorUserId: actor.userId, actor: actor.label, action: 'send-invite', target: `${pseudonym} for "${job.title}"` });
    return pipeline(actor, id);
  }

  async function move(actor: Actor, id: string, pseudonym: string, m: Move) {
    const job = await ownJob(actor, id);
    const { c } = await candidacyOf(job, pseudonym);
    if (!c) throw notFound('This candidate is not in the pipeline');
    if (m.stage && m.stage !== c.stage) {
      const needsConsent = ['interviewing', 'interview_done', 'selected', 'offered', 'hired'].includes(m.stage);
      if (needsConsent && c.consent !== 'accepted') throw new HttpError(409, 'NO_CONSENT', 'The candidate has not accepted an invite for this job yet');
      if (c.stage === 'rejected' && c.consent === 'declined') throw new HttpError(409, 'DECLINED', 'The candidate declined this job');
      if (m.stage === 'shortlisted' && c.consent !== 'none') throw new HttpError(409, 'ALREADY_INVITED', 'Cannot go back to shortlisted after an invite');
      c.set({ stage: m.stage });
      push(c as never, m.stage);
    }
    if (m.reason !== undefined && (m.stage ?? c.stage) === 'rejected') c.set({ reason: m.reason });
    if (m.note !== undefined) c.set({ note: m.note });
    await c.save();
    return pipeline(actor, id);
  }

  // ----- learner side -----

  async function invitesFor(learnerId: string) {
    const cs = await deps.candidacies.find({ learnerId, consent: { $in: ['pending', 'accepted', 'declined'] } }).sort({ sentAt: -1 }).lean();
    const jobs = new Map((await deps.jobs.find({ _id: { $in: cs.map((c) => c.jobId) } }).lean()).map((j) => [String(j._id), j]));
    const recruiters = new Map((await deps.users.find({ _id: { $in: cs.map((c) => c.recruiterUserId) } }, { displayName: 1 }).lean()).map((u) => [String(u._id), u.displayName]));
    const roles = new Map((await deps.roles.find({}, { title: 1 }).lean()).map((r) => [r._id, r.title as string]));
    const companies = new Map(await Promise.all([...new Set(cs.map((c) => String(c.recruiterUserId)))].map(async (id) => [id, await deps.companyOf(id)] as const)).then((rows) => rows.filter((r): r is readonly [string, string] => r[1] !== null)));
    const nm = await names();
    const items = cs.flatMap((c) => {
      const j = jobs.get(String(c.jobId));
      if (!j) return [];
      return [{
        id: String(c._id), jobTitle: j.title, from: companies.get(String(c.recruiterUserId)) ?? recruiters.get(String(c.recruiterUserId)) ?? 'A recruiter', roleTitle: roles.get(j.roleId) ?? j.roleId, message: c.message ?? '',
        skills: (j.skills as JobSkill[]).map((s) => ({ name: nm.get(s.skillId) ?? { en: s.skillId }, minLevel: s.minLevel, must: s.must })),
        openings: j.openings ?? 1, status: c.consent as 'pending' | 'accepted' | 'declined', willShare: ['name', 'email'] as ('name' | 'email')[],
        sentAt: (c.sentAt ?? (c as unknown as { createdAt: Date }).createdAt).toISOString(), respondedAt: c.respondedAt ? c.respondedAt.toISOString() : null
      }];
    });
    return { items, pending: items.filter((i) => i.status === 'pending').length };
  }

  async function respond(learnerId: string, inviteId: string, accept: boolean) {
    if (!Types.ObjectId.isValid(inviteId)) throw notFound('Invite not found');
    const c = await deps.candidacies.findOne({ _id: inviteId, learnerId });
    if (!c) throw notFound('Invite not found');
    if (c.consent !== 'pending') throw new HttpError(409, 'ALREADY_ANSWERED', 'You already answered this invite');
    c.set({ consent: accept ? 'accepted' : 'declined', respondedAt: new Date() });
    if (!accept) {
      c.set({ stage: 'rejected', reason: 'Candidate declined the invite' });
      push(c as never, 'rejected');
    }
    await c.save();
    const job = await deps.jobs.findById(c.jobId, { title: 1 }).lean();
    await deps.audit.create({
      actorUserId: c.recruiterUserId, actor: 'learner consent', action: accept ? 'reveal-contact' : 'send-invite',
      target: `${c.pseudonym} ${accept ? 'accepted' : 'declined'} "${job?.title ?? 'a job'}"`
    });
    return invitesFor(learnerId);
  }

  // ----- learner side: jobs board, applying, my applications -----

  const applicationStatus = (c: { stage?: unknown } | undefined | null) => (c ? (c.stage as Stage) : null);

  /** Open jobs from approved recruiters, ranked by how well the learner's proven skills fit. Fit never reads anything but proven levels. */
  async function board(learnerId: string) {
    const [jobs, profile, map, roles, mine] = await Promise.all([
      deps.jobs.find({ status: 'open', $or: [{ deadline: null }, { deadline: { $exists: false } }, { deadline: { $gte: new Date() } }] }).sort({ createdAt: -1 }).limit(200).lean(),
      deps.profiles.findOne({ learnerId }, { skills: 1 }).lean(),
      names(),
      deps.roles.find({}, { title: 1 }).lean(),
      deps.candidacies.find({ learnerId }, { jobId: 1, stage: 1 }).lean()
    ]);
    const proven = (profile?.skills ?? []) as ProvenSkill[];
    const levels = levelMap(proven);
    const roleTitle = new Map(roles.map((r) => [r._id, r.title as string]));
    const applied = new Map(mine.map((c) => [String(c.jobId), c.stage as Stage]));
    const owners = [...new Set(jobs.map((j) => String(j.recruiterUserId)))];
    const approved = new Set((await Promise.all(owners.map(async (o) => ((await deps.isApproved(o)) ? o : null)))).filter((o): o is string => o !== null));
    const company = new Map(await Promise.all([...approved].map(async (o) => [o, (await deps.companyOf(o)) ?? 'A verified employer'] as const)));
    const items = jobs.filter((j) => approved.has(String(j.recruiterUserId))).map((j) => {
      const js = j.skills as JobSkill[];
      const t = tally(js, proven);
      return {
        id: String(j._id), title: j.title, company: company.get(String(j.recruiterUserId)) ?? 'A verified employer', roleTitle: roleTitle.get(j.roleId) ?? j.roleId,
        description: j.description ?? '',
        skills: js.map((s, i) => ({ skillId: s.skillId, name: map.get(s.skillId) ?? null, minLevel: s.minLevel, must: s.must, yourLevel: levels.get(s.skillId)?.level ?? 0, state: t.rows[i]!.state })),
        workLanguages: j.workLanguages ?? [], openings: j.openings ?? 1, fit: fitOf(js, proven), meetsMust: t.meetsMust, mustTotal: t.mustTotal,
        applied: applied.get(String(j._id)) ?? null, postedAt: (j as unknown as { createdAt: Date }).createdAt.toISOString()
      };
    });
    items.sort((a, b) => Number(a.applied !== null) - Number(b.applied !== null) || b.meetsMust - a.meetsMust || b.fit - a.fit);
    return { total: items.length, items };
  }

  /**
   * Applying is the learner's own consent to share their name and email with that recruiter for that one
   * job, so it creates (or upgrades) a pipeline entry with consent already accepted. Nothing about
   * integrity signals or the learner's college is involved.
   */
  async function apply(learnerId: string, jobId: string, note: string) {
    const job = await deps.jobs.findOne({ _id: oid(jobId), status: 'open' }).lean();
    if (!job || !(await deps.isApproved(String(job.recruiterUserId)))) throw notFound('Job not found');
    const learner = await deps.learners.findById(learnerId, { pseudonym: 1, profileComplete: 1 }).lean();
    if (!learner) throw notFound('Learner profile not found');
    if (learner.profileComplete === false) throw new HttpError(409, 'PROFILE_INCOMPLETE', 'Finish your profile before applying');
    const now = new Date();
    const existing = await deps.candidacies.findOne({ jobId: job._id, learnerId });
    if (existing) {
      if (existing.source === 'applied') throw new HttpError(409, 'ALREADY_APPLIED', 'You already applied for this job');
      if (existing.consent === 'declined' || existing.stage === 'rejected') throw new HttpError(409, 'NOT_AVAILABLE', 'You can not apply for this job');
      // The recruiter shortlisted or invited first; applying answers that with a yes.
      existing.set({ consent: 'accepted', respondedAt: now, message: note || existing.message });
      await existing.save();
    } else {
      await deps.candidacies.create({
        jobId: job._id, recruiterUserId: job.recruiterUserId, learnerId, pseudonym: learner.pseudonym, stage: 'applied', consent: 'accepted',
        source: 'applied', message: note, sentAt: now, respondedAt: now, history: [{ stage: 'applied', at: now, by: 'candidate', reason: '' }]
      });
    }
    await deps.audit.create({ actorUserId: job.recruiterUserId, actor: 'learner consent', action: 'reveal-contact', target: `${learner.pseudonym} applied to "${job.title}" and agreed to share name and email` });
    await deps.onApplied?.({ ownerId: String(job.recruiterUserId), title: job.title, pseudonym: learner.pseudonym });
    return applications(learnerId);
  }

  async function applications(learnerId: string) {
    const cs = await deps.candidacies.find({ learnerId, $or: [{ source: 'applied' }, { consent: 'accepted' }] }).sort({ updatedAt: -1 }).lean();
    const jobs = new Map((await deps.jobs.find({ _id: { $in: cs.map((c) => c.jobId) } }, { title: 1, status: 1 }).lean()).map((j) => [String(j._id), j]));
    const company = new Map(await Promise.all([...new Set(cs.map((c) => String(c.recruiterUserId)))].map(async (id) => [id, (await deps.companyOf(id)) ?? 'A verified employer'] as const)));
    return {
      items: cs.flatMap((c) => {
        const j = jobs.get(String(c.jobId));
        if (!j) return [];
        const at = (c as unknown as { createdAt: Date; updatedAt: Date });
        return [{
          id: String(c._id), jobId: String(c.jobId), jobTitle: j.title, company: company.get(String(c.recruiterUserId)) ?? 'A verified employer',
          stage: c.stage as Stage, source: (c.source ?? 'recruiter') as 'applied' | 'recruiter', consent: c.consent as 'none' | 'pending' | 'accepted' | 'declined',
          reason: c.stage === 'rejected' ? (c.reason ?? '') : '', jobOpen: j.status === 'open',
          appliedAt: (c.sentAt ?? at.createdAt).toISOString(), updatedAt: at.updatedAt.toISOString(),
          history: (c.history ?? []).map((h) => ({ stage: h.stage as Stage, at: new Date(h.at as Date).toISOString() }))
        }];
      })
    };
  }

  /** Withdrawing keeps the record, marked as rejected by the candidate, so the recruiter's counts stay honest. */
  async function withdraw(learnerId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) throw notFound('Application not found');
    const c = await deps.candidacies.findOne({ _id: id, learnerId });
    if (!c) throw notFound('Application not found');
    if (c.stage === 'hired' || c.stage === 'rejected') throw new HttpError(409, 'CLOSED', 'This application is already closed');
    c.set({ stage: 'rejected', reason: 'Withdrawn by the candidate' });
    push(c as never, 'rejected');
    await c.save();
    return applications(learnerId);
  }

  return { list, create, get, update, matches, gap, addToPipeline, pipeline, invite, move, invitesFor, respond, board, apply, applications, withdraw, applicationStatus };
}

export type JobService = ReturnType<typeof createJobService>;
