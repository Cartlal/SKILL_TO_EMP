import { Types } from 'mongoose';
import type { z } from 'zod';
import type { Stage, applicationsQuerySchema, bulkBodySchema, interviewBodySchema, interviewPatchSchema, offerBodySchema, sendMessageBodySchema } from 'shared';
import { HttpError, notFound } from '../../lib/http.js';
import type { Interview, MessageLog, Notification, Offer, TalentEntry, TeamMember } from '../../models/Hiring.js';
import type { Learner } from '../../models/Learner.js';
import type { AuditLog, Candidacy, Job, RecruiterProfile } from '../../models/Platform.js';
import type { Skill } from '../../models/Skill.js';
import type { SkillProfile } from '../../models/SkillProfile.js';
import type { User } from '../../models/User.js';
import { gapRows, levelMap, type ProvenSkill } from '../gap/gap.js';
import { fitOf, tally, type JobSkill } from '../jobs/jobService.js';
import { checkTransition } from './pipeline.js';

export type TeamRole = 'admin' | 'manager' | 'recruiter' | 'interviewer';
export type Capability =
  | 'jobs.write' | 'jobs.delete' | 'apps.write' | 'interviews.write' | 'interviews.feedback' | 'messages.send' | 'talent.write'
  | 'offers.read' | 'offers.write' | 'offers.send' | 'analytics.view' | 'analytics.export' | 'team.manage' | 'company.edit' | 'ai.use';

const ALL: Capability[] = ['jobs.write', 'jobs.delete', 'apps.write', 'interviews.write', 'interviews.feedback', 'messages.send', 'talent.write', 'offers.read', 'offers.write', 'offers.send', 'analytics.view', 'analytics.export', 'team.manage', 'company.edit', 'ai.use'];
/** What each team role may do. Reading jobs, applications and interviews is open to every role; this is checked on the server for every write. */
export const PERMISSIONS: Record<TeamRole, Capability[]> = {
  admin: ALL,
  manager: ALL.filter((c) => c !== 'team.manage' && c !== 'company.edit'),
  recruiter: ['jobs.write', 'apps.write', 'interviews.write', 'interviews.feedback', 'messages.send', 'talent.write', 'offers.read', 'offers.write', 'analytics.view', 'ai.use'],
  interviewer: ['interviews.feedback']
};
export const can = (role: TeamRole, c: Capability) => PERMISSIONS[role].includes(c);

export interface Scope { ownerId: string; memberId: string; role: TeamRole; label: string }

export interface HiringDeps {
  jobs: typeof Job; candidacies: typeof Candidacy; learners: typeof Learner; users: typeof User; skills: typeof Skill; profiles: typeof SkillProfile;
  company: typeof RecruiterProfile; audit: typeof AuditLog; notifications: typeof Notification; interviews: typeof Interview; messages: typeof MessageLog;
  talent: typeof TalentEntry; offers: typeof Offer; team: typeof TeamMember; now?: () => Date;
}

type Name = { en: string; kn?: string; hi?: string };
type AppQuery = z.infer<typeof applicationsQuerySchema>;
type Bulk = z.infer<typeof bulkBodySchema>;
type InterviewBody = z.infer<typeof interviewBodySchema>;
type InterviewPatch = z.infer<typeof interviewPatchSchema>;
type MessageBody = z.infer<typeof sendMessageBodySchema>;
type OfferBody = z.infer<typeof offerBodySchema>;
interface Vars { job: string; company: string }

const MESSAGE_TEMPLATES: Record<string, (v: Vars) => { subject: string; body: string }> = {
  received: (v) => ({ subject: `We received your application for ${v.job}`, body: `Hello,\n\nThank you for applying for ${v.job} at ${v.company}. We have received your application and will review it soon.\n\nRegards,\n${v.company}` }),
  shortlisted: (v) => ({ subject: `You are shortlisted for ${v.job}`, body: `Hello,\n\nGood news: your application for ${v.job} at ${v.company} has been shortlisted. We will contact you about the next step.\n\nRegards,\n${v.company}` }),
  interview: (v) => ({ subject: `Interview invitation for ${v.job}`, body: `Hello,\n\nWe would like to invite you to an interview for ${v.job} at ${v.company}. The date, time and mode will be sent separately. Please reply in the app if you have a conflict.\n\nRegards,\n${v.company}` }),
  reminder: (v) => ({ subject: `Reminder: your interview for ${v.job}`, body: `Hello,\n\nThis is a reminder about your upcoming interview for ${v.job} at ${v.company}. Please be ready a few minutes early.\n\nRegards,\n${v.company}` }),
  rescheduled: (v) => ({ subject: `Your interview for ${v.job} has been rescheduled`, body: `Hello,\n\nYour interview for ${v.job} at ${v.company} has been moved to a new time. Please check the new details in the app.\n\nRegards,\n${v.company}` }),
  selected: (v) => ({ subject: `You are selected for ${v.job}`, body: `Hello,\n\nCongratulations. ${v.company} has selected you for ${v.job}. We will send the offer details shortly.\n\nRegards,\n${v.company}` }),
  rejected: (v) => ({ subject: `Update on your application for ${v.job}`, body: `Hello,\n\nThank you for your time and interest in ${v.job} at ${v.company}. After careful review we will not be moving forward with your application at this time. We encourage you to apply again for future roles.\n\nRegards,\n${v.company}` }),
  offer: (v) => ({ subject: `Offer for ${v.job}`, body: `Hello,\n\n${v.company} is pleased to make you an offer for ${v.job}. Please review the offer in the app and respond before it expires.\n\nRegards,\n${v.company}` })
};

const oid = (id: string, what = 'Record') => {
  if (!Types.ObjectId.isValid(id)) throw notFound(`${what} not found`);
  return new Types.ObjectId(id);
};
const iso = (d: unknown) => (d ? new Date(d as Date).toISOString() : null);

/**
 * Applications, notes, interviews, messages, the talent pool, offers and notifications for a recruiter workspace.
 * Every query is scoped to the company owner's id, so one company can never read another's candidates.
 * A candidate is a pseudonym until consent; names and emails come back only for accepted candidacies.
 */
export function createHiringService(deps: HiringDeps) {
  const now = () => (deps.now ? deps.now() : new Date());

  // ----- scope and permissions -----

  async function scope(userId: string): Promise<Scope> {
    const user = await deps.users.findById(userId, { displayName: 1, role: 1 }).lean();
    if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in again');
    const member = await deps.team.findOne({ memberUserId: userId }).lean();
    const label = `${user.role}: ${user.displayName}`;
    if (member) return { ownerId: String(member.ownerUserId), memberId: userId, role: member.role as TeamRole, label };
    return { ownerId: userId, memberId: userId, role: 'admin', label };
  }

  const need = (s: Scope, c: Capability) => {
    if (!can(s.role, c)) throw new HttpError(403, 'FORBIDDEN', 'Your team role does not allow this');
  };

  const audit = (s: Scope, action: 'stage-change' | 'bulk-action' | 'offer' | 'team' | 'analyze-resume' | 'delete-job' | 'password-change' | 'export' | 'view-profile', target: string) =>
    deps.audit.create({ actorUserId: s.memberId, actor: s.label, action, target });

  // ----- notifications -----

  async function teamUserIds(ownerId: string, includeInterviewers = false): Promise<string[]> {
    const members = await deps.team.find({ ownerUserId: ownerId }, { memberUserId: 1, role: 1 }).lean();
    return [ownerId, ...members.filter((m) => includeInterviewers || m.role !== 'interviewer').map((m) => String(m.memberUserId))];
  }

  const PREF_OF: Record<string, 'notifyApplications' | 'notifyInterviews' | 'notifyOffers' | 'notifyJobs'> = {
    application: 'notifyApplications', candidate: 'notifyApplications', interview: 'notifyInterviews', offer: 'notifyOffers', job: 'notifyJobs', verification: 'notifyJobs'
  };

  async function notifyUser(userId: string | Types.ObjectId | null | undefined, n: { kind: string; title: string; body?: string; link?: string }) {
    if (!userId) return;
    await deps.notifications.create({ userId, kind: n.kind, title: n.title, body: n.body ?? '', link: n.link ?? '' });
  }

  /** Tells the company's staff, unless the owner switched that kind off in settings. */
  async function notifyCompany(ownerId: string, n: { kind: string; title: string; body?: string; link?: string }) {
    const prefKey = PREF_OF[n.kind.split('-')[0] ?? ''];
    if (prefKey) {
      const p = await deps.users.findById(ownerId, { prefs: 1 }).lean();
      if (p?.prefs && (p.prefs as Record<string, unknown>)[prefKey] === false) return;
    }
    for (const id of await teamUserIds(ownerId)) await notifyUser(id, n);
  }

  async function notifyLearner(learnerId: Types.ObjectId | string, n: { kind: string; title: string; body?: string; link?: string }) {
    const l = await deps.learners.findById(learnerId, { userId: 1 }).lean();
    await notifyUser(l?.userId as Types.ObjectId | undefined, n);
  }

  const once = async (userId: string, kind: string, link: string, withinMs: number) =>
    deps.notifications.exists({ userId, kind, link, createdAt: { $gt: new Date(now().getTime() - withinMs) } });

  /** Lazy reminders: written the first time someone opens their bell, never twice for the same thing. */
  async function refreshReminders(userId: string, role: string) {
    const t = now();
    const DAY = 86_400_000;
    if (role === 'recruiter') {
      const s = await scope(userId);
      const soon = await deps.interviews.find({ ownerUserId: s.ownerId, status: 'scheduled', scheduledAt: { $gt: t, $lt: new Date(t.getTime() + DAY) } }).lean();
      for (const i of soon) {
        const link = `/recruiter/interviews#${i._id}`;
        if (!(await once(userId, 'interview-reminder', link, DAY))) await notifyUser(userId, { kind: 'interview-reminder', title: `Interview within 24 hours: ${i.pseudonym}`, body: new Date(i.scheduledAt).toUTCString(), link });
      }
      const overdue = await deps.interviews.find({ ownerUserId: s.ownerId, status: 'scheduled', scheduledAt: { $lt: new Date(t.getTime() - 2 * 3_600_000) } }).limit(20).lean();
      for (const i of overdue) {
        const link = `/recruiter/interviews#${i._id}`;
        if (!(await once(userId, 'interview-feedback', link, 7 * DAY))) await notifyUser(userId, { kind: 'interview-feedback', title: `Feedback pending: ${i.pseudonym}`, body: 'The interview time has passed and no feedback is recorded.', link });
      }
      const closing = await deps.jobs.find({ recruiterUserId: s.ownerId, status: 'open', deadline: { $gt: t, $lt: new Date(t.getTime() + 3 * DAY) } }).lean();
      for (const j of closing) {
        const link = `/recruiter/jobs/${j._id}`;
        if (!(await once(userId, 'job-expiry', link, 3 * DAY))) await notifyUser(userId, { kind: 'job-expiry', title: `Closing soon: ${j.title}`, body: `Deadline ${new Date(j.deadline as Date).toISOString().slice(0, 10)}`, link });
      }
    } else if (role === 'learner') {
      const l = await deps.learners.findOne({ userId }, { _id: 1 }).lean();
      if (!l) return;
      const soon = await deps.interviews.find({ learnerId: l._id, status: 'scheduled', scheduledAt: { $gt: t, $lt: new Date(t.getTime() + DAY) } }).lean();
      for (const i of soon) {
        const link = `/learner/applications#${i._id}`;
        if (!(await once(userId, 'interview-reminder', link, DAY))) await notifyUser(userId, { kind: 'interview-reminder', title: 'You have an interview within 24 hours', body: new Date(i.scheduledAt).toUTCString(), link });
      }
    }
  }

  async function listNotifications(userId: string, role: string, q: { unread?: 'true' | 'false'; page: number }) {
    await refreshReminders(userId, role);
    const filter: Record<string, unknown> = { userId };
    if (q.unread === 'true') filter.read = false;
    const pageSize = 20;
    const [items, total, unread] = await Promise.all([
      deps.notifications.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * pageSize).limit(pageSize).lean(),
      deps.notifications.countDocuments(filter),
      deps.notifications.countDocuments({ userId, read: false })
    ]);
    return {
      total, unread, page: q.page, pageSize,
      items: items.map((n) => ({ id: String(n._id), kind: n.kind, title: n.title, body: n.body ?? '', link: n.link ?? '', read: n.read, at: iso((n as unknown as { createdAt: Date }).createdAt)! }))
    };
  }

  async function markRead(userId: string, body: { ids?: string[]; all?: boolean }) {
    const filter: Record<string, unknown> = { userId };
    if (!body.all) filter._id = { $in: (body.ids ?? []).filter((i) => Types.ObjectId.isValid(i)) };
    await deps.notifications.updateMany(filter, { $set: { read: true } });
    return { unread: await deps.notifications.countDocuments({ userId, read: false }) };
  }

  // ----- applications -----

  async function skillNames() {
    const docs = await deps.skills.find({}, { name: 1 }).lean();
    return new Map(docs.map((s) => [s._id, s.name as Name]));
  }

  async function ownCandidacy(s: Scope, id: string) {
    const c = await deps.candidacies.findOne({ _id: oid(id, 'Application'), recruiterUserId: s.ownerId });
    if (!c) throw notFound('Application not found');
    return c;
  }

  async function context(candidacies: { jobId: Types.ObjectId; learnerId: Types.ObjectId }[]) {
    const jobIds = [...new Set(candidacies.map((c) => String(c.jobId)))];
    const jobs = new Map((await deps.jobs.find({ _id: { $in: jobIds } }).lean()).map((j) => [String(j._id), j]));
    const profs = await deps.profiles.find({ learnerId: { $in: candidacies.map((c) => c.learnerId) } }, { learnerId: 1, skills: 1 }).lean();
    const proven = new Map(profs.map((p) => [String(p.learnerId), p.skills as ProvenSkill[]]));
    return { jobs, proven, names: await skillNames() };
  }

  async function contacts(rows: { learnerId: Types.ObjectId; consent: string }[]) {
    const accepted = rows.filter((c) => c.consent === 'accepted');
    const people = await deps.learners.find({ _id: { $in: accepted.map((c) => c.learnerId) } }, { displayName: 1, userId: 1 }).lean();
    const users = await deps.users.find({ _id: { $in: people.map((p) => p.userId).filter(Boolean) } }, { email: 1 }).lean();
    const email = new Map(users.map((u) => [String(u._id), u.email]));
    return new Map(people.map((p) => [String(p._id), { name: p.displayName, email: p.userId ? email.get(String(p.userId)) ?? '' : '' }]));
  }

  type Ctx = Awaited<ReturnType<typeof context>>;
  type CandDoc = { _id: Types.ObjectId; jobId: Types.ObjectId; learnerId: Types.ObjectId; pseudonym: string; stage: string; consent: string; source?: string | null; rating?: number | null; notes?: unknown[]; history?: { stage?: string | null; at?: Date | null }[]; createdAt?: Date; updatedAt?: Date; sentAt?: Date | null; reason?: string | null };

  function row(c: CandDoc, ctx: Ctx, who: Map<string, { name: string; email: string }>) {
    const job = ctx.jobs.get(String(c.jobId));
    const js = ((job?.skills ?? []) as JobSkill[]);
    const proven = ctx.proven.get(String(c.learnerId)) ?? [];
    const m = levelMap(proven);
    return {
      id: String(c._id), jobId: String(c.jobId), jobTitle: job?.title ?? 'Removed job', pseudonym: c.pseudonym, stage: c.stage as Stage,
      consent: c.consent as 'none' | 'pending' | 'accepted' | 'declined', source: (c.source ?? 'recruiter') as 'applied' | 'recruiter',
      fit: fitOf(js, proven), rating: c.rating ?? null, notesCount: (c.notes ?? []).length,
      appliedAt: iso(c.sentAt ?? c.createdAt)!, updatedAt: iso(c.updatedAt)!, reason: c.stage === 'rejected' ? c.reason ?? '' : '',
      skills: js.filter((s) => (m.get(s.skillId)?.level ?? 0) > 0).map((s) => ({ skillId: s.skillId, name: ctx.names.get(s.skillId) ?? { en: s.skillId }, level: m.get(s.skillId)!.level, needed: s.minLevel })),
      contact: c.consent === 'accepted' ? who.get(String(c.learnerId)) ?? null : null
    };
  }

  async function applications(s: Scope, q: AppQuery) {
    const filter: Record<string, unknown> = { recruiterUserId: s.ownerId };
    if (q.jobId) filter.jobId = oid(q.jobId, 'Job');
    if (q.stage) filter.stage = q.stage;
    if (q.from || q.to) {
      filter.createdAt = { ...(q.from ? { $gte: new Date(`${q.from}T00:00:00Z`) } : {}), ...(q.to ? { $lte: new Date(`${q.to}T23:59:59Z`) } : {}) };
    }
    const docs = (await deps.candidacies.find(filter).sort({ updatedAt: -1 }).limit(2000).lean()) as unknown as CandDoc[];
    const ctx = await context(docs);
    const who = await contacts(docs);
    let rows = docs.map((c) => row(c, ctx, who));
    if (q.skill) rows = rows.filter((r) => r.skills.some((x) => x.skillId === q.skill));
    if (q.minFit !== undefined) rows = rows.filter((r) => r.fit >= q.minFit!);
    if (q.maxFit !== undefined) rows = rows.filter((r) => r.fit <= q.maxFit!);
    if (q.q) {
      const needle = q.q.toLowerCase();
      rows = rows.filter((r) => r.pseudonym.toLowerCase().includes(needle) || r.contact?.name.toLowerCase().includes(needle) || r.contact?.email.toLowerCase().includes(needle));
    }
    if (q.sort === 'fit') rows.sort((a, b) => b.fit - a.fit);
    else if (q.sort === 'stage') rows.sort((a, b) => a.stage.localeCompare(b.stage) || b.fit - a.fit);
    const total = rows.length;
    const start = (q.page - 1) * q.pageSize;
    return { total, page: q.page, pageSize: q.pageSize, items: rows.slice(start, start + q.pageSize) };
  }

  async function applicationDetail(s: Scope, id: string) {
    const c = await ownCandidacy(s, id);
    const doc = c.toObject() as unknown as CandDoc & { notes?: { text: string; by: string; at: Date }[]; history?: { stage: string; at: Date; by?: string; reason?: string }[] };
    const ctx = await context([doc]);
    const who = await contacts([doc]);
    const job = ctx.jobs.get(String(doc.jobId));
    const js = ((job?.skills ?? []) as JobSkill[]);
    const proven = ctx.proven.get(String(doc.learnerId)) ?? [];
    const t = tally(js, proven);
    const [interviews, offer, messages] = await Promise.all([
      deps.interviews.find({ candidacyId: c._id }).sort({ scheduledAt: -1 }).lean(),
      deps.offers.findOne({ candidacyId: c._id }).sort({ createdAt: -1 }).lean(),
      deps.messages.find({ candidacyId: c._id }).sort({ createdAt: -1 }).limit(30).lean()
    ]);
    await audit(s, 'view-profile', `${doc.pseudonym} (application)`);
    return {
      ...row(doc, ctx, who),
      explanation: {
        text: t.mustTotal === 0
          ? 'This job lists no must-have skills.'
          : `Meets ${t.meetsMust} of ${t.mustTotal} must-have skills and ${t.meetsAll} of ${js.length} skills overall, from levels the candidate has proven. Must-haves count double. This is a recommendation, not a decision.`,
        rows: gapRows(js.map((x) => ({ skillId: x.skillId, minLevel: x.minLevel, weight: x.must ? 2 : 1 })), proven).map((r, i) => ({ skillId: r.skillId, name: ctx.names.get(r.skillId) ?? { en: r.skillId }, must: js[i]!.must, required: r.required, level: r.level, state: r.state }))
      },
      history: (doc.history ?? []).map((h) => ({ stage: h.stage, at: iso(h.at)!, by: (h as { by?: string }).by ?? '', reason: (h as { reason?: string }).reason ?? '' })),
      notes: (doc.notes ?? []).map((n) => { const x = n as { text: string; by: string; at: Date }; return { text: x.text, by: x.by, at: iso(x.at)! }; }),
      interviews: interviews.map(interviewView),
      offer: can(s.role, 'offers.read') && offer ? offerView(offer as unknown as Record<string, unknown>) : null,
      messages: messages.map((m) => messageView(m as unknown as Record<string, unknown>))
    };
  }

  function stamp(c: { history?: unknown[] }, stage: string, by: string, reason?: string) {
    (c.history ??= []).push({ stage, at: now(), by, reason: reason ?? '' });
  }

  async function jobTitleOf(jobId: Types.ObjectId | string) {
    return (await deps.jobs.findById(jobId, { title: 1 }).lean())?.title ?? 'a job';
  }

  const STAGE_TEXT: Partial<Record<Stage, string>> = {
    review: 'is under review', shortlisted: 'has been shortlisted', interviewing: 'moved to interview', interview_done: 'interview is complete',
    selected: 'has been selected', offered: 'has an offer waiting', hired: 'is confirmed as hired', rejected: 'was not taken forward'
  };

  async function moveOne(s: Scope, c: Awaited<ReturnType<typeof ownCandidacy>>, to: Stage, input: { reason?: string; confirm?: boolean }) {
    const v = checkTransition({ stage: c.stage as Stage, consent: c.consent as 'none' | 'pending' | 'accepted' | 'declined' }, to, input);
    if (!v.ok) throw new HttpError(v.needsConfirm ? 409 : 400, v.code ?? 'BAD_MOVE', v.message ?? 'This move is not allowed', v.needsConfirm ? { needsConfirm: v.needsConfirm } : undefined);
    const from = c.stage;
    c.set({ stage: to });
    if (to === 'rejected') c.set({ reason: input.reason ?? '' });
    stamp(c as never, to, s.label, input.reason);
    await c.save();
    await audit(s, 'stage-change', `${c.pseudonym}: ${from} to ${to}`);
    const title = await jobTitleOf(c.jobId);
    await notifyLearner(c.learnerId, { kind: 'application', title: `Your application for ${title} ${STAGE_TEXT[to] ?? 'was updated'}`, link: '/learner/applications' });
  }

  async function moveApplication(s: Scope, id: string, body: { stage: Stage; reason?: string; confirm?: boolean }) {
    need(s, 'apps.write');
    await moveOne(s, await ownCandidacy(s, id), body.stage, body);
    return applicationDetail(s, id);
  }

  async function bulk(s: Scope, body: Bulk) {
    need(s, 'apps.write');
    const results: { id: string; ok: boolean; message: string }[] = [];
    for (const id of body.ids) {
      try {
        const c = await ownCandidacy(s, id);
        if (body.action === 'talent') {
          await saveTalent(s, c.pseudonym, [], '');
        } else {
          const to: Stage = body.action === 'review' ? 'review' : body.action === 'shortlist' ? 'shortlisted' : 'rejected';
          await moveOne(s, c, to, { reason: body.reason, confirm: body.confirm });
        }
        results.push({ id, ok: true, message: 'Done' });
      } catch (err) {
        results.push({ id, ok: false, message: err instanceof Error ? err.message : 'Failed' });
      }
    }
    await audit(s, 'bulk-action', `${body.action} on ${body.ids.length} applications (${results.filter((r) => r.ok).length} done)`);
    return { results };
  }

  async function addNote(s: Scope, id: string, text: string) {
    need(s, 'apps.write');
    const c = await ownCandidacy(s, id);
    (c.notes ??= [] as never).push({ text, by: s.label.split(': ')[1] ?? s.label, at: now() } as never);
    await c.save();
    return applicationDetail(s, id);
  }

  async function setRating(s: Scope, id: string, rating: number) {
    need(s, 'apps.write');
    const c = await ownCandidacy(s, id);
    c.set({ rating });
    await c.save();
    return applicationDetail(s, id);
  }

  // ----- interviews -----

  type IvDoc = { _id: Types.ObjectId; jobId: Types.ObjectId; candidacyId: Types.ObjectId; pseudonym: string; scheduledAt: Date; durationMin?: number | null; mode: string; location?: string | null; interviewers?: string[]; instructions?: string | null; status: string; feedback?: { rating?: number | null; recommend?: string | null; notes?: string | null; by?: string | null; at?: Date | null } | null; history?: { action?: string | null; at?: Date | null; by?: string | null }[] };
  const interviewView = (i: unknown) => {
    const d = i as IvDoc;
    return {
      id: String(d._id), jobId: String(d.jobId), applicationId: String(d.candidacyId), pseudonym: d.pseudonym, scheduledAt: iso(d.scheduledAt)!,
      durationMin: d.durationMin ?? 45, mode: d.mode as 'online' | 'offline' | 'telephone', location: d.location ?? '', interviewers: d.interviewers ?? [],
      instructions: d.instructions ?? '', status: d.status as 'scheduled' | 'completed' | 'cancelled',
      feedback: d.feedback?.rating ? { rating: d.feedback.rating, recommend: d.feedback.recommend ?? '', notes: d.feedback.notes ?? '', by: d.feedback.by ?? '', at: iso(d.feedback.at) } : null,
      history: (d.history ?? []).map((h) => ({ action: h.action ?? '', at: iso(h.at)!, by: h.by ?? '' }))
    };
  };

  async function scheduleInterview(s: Scope, body: InterviewBody) {
    need(s, 'interviews.write');
    const c = await ownCandidacy(s, body.applicationId);
    if (c.consent !== 'accepted') throw new HttpError(409, 'NO_CONSENT', 'The candidate has not agreed to share their details for this job yet');
    if (c.stage === 'rejected' || c.stage === 'hired') throw new HttpError(409, 'CLOSED', 'This application is closed');
    if (new Date(body.scheduledAt).getTime() < now().getTime() - 60_000) throw new HttpError(400, 'IN_PAST', 'Pick a time in the future');
    if (body.mode === 'offline' && !body.location) throw new HttpError(400, 'LOCATION_REQUIRED', 'Add the place for an in-person interview');
    const iv = await deps.interviews.create({
      ownerUserId: s.ownerId, scheduledBy: s.label, jobId: c.jobId, candidacyId: c._id, learnerId: c.learnerId, pseudonym: c.pseudonym,
      scheduledAt: new Date(body.scheduledAt), durationMin: body.durationMin, mode: body.mode, location: body.location, interviewers: body.interviewers,
      instructions: body.instructions, history: [{ action: 'scheduled', at: now(), by: s.label }]
    });
    if (!['interviewing', 'interview_done', 'selected', 'offered'].includes(c.stage)) {
      c.set({ stage: 'interviewing' });
      stamp(c as never, 'interviewing', s.label, 'Interview scheduled');
      await c.save();
    }
    const title = await jobTitleOf(c.jobId);
    await notifyLearner(c.learnerId, { kind: 'interview', title: `Interview scheduled for ${title}`, body: `${new Date(body.scheduledAt).toUTCString()} - ${body.mode}${body.location ? ` - ${body.location}` : ''}`, link: '/learner/applications' });
    await audit(s, 'stage-change', `${c.pseudonym}: interview scheduled`);
    return interviewView(iv.toObject());
  }

  async function ownInterview(s: Scope, id: string) {
    const i = await deps.interviews.findOne({ _id: oid(id, 'Interview'), ownerUserId: s.ownerId });
    if (!i) throw notFound('Interview not found');
    return i;
  }

  async function updateInterview(s: Scope, id: string, patch: InterviewPatch) {
    need(s, 'interviews.write');
    const i = await ownInterview(s, id);
    if (i.status !== 'scheduled') throw new HttpError(409, 'NOT_SCHEDULED', 'Only a scheduled interview can be changed');
    const title = await jobTitleOf(i.jobId);
    if (patch.status === 'cancelled') {
      i.set({ status: 'cancelled' });
      (i.history ??= [] as never).push({ action: 'cancelled', at: now(), by: s.label } as never);
      await i.save();
      await notifyLearner(i.learnerId, { kind: 'interview', title: `Interview cancelled for ${title}`, link: '/learner/applications' });
      return interviewView(i.toObject());
    }
    const { status: _status, ...fields } = patch;
    if (fields.scheduledAt && new Date(fields.scheduledAt).getTime() < now().getTime() - 60_000) throw new HttpError(400, 'IN_PAST', 'Pick a time in the future');
    const moved = fields.scheduledAt && new Date(fields.scheduledAt).getTime() !== new Date(i.scheduledAt).getTime();
    i.set({ ...fields, ...(fields.scheduledAt ? { scheduledAt: new Date(fields.scheduledAt) } : {}) });
    (i.history ??= [] as never).push({ action: moved ? 'rescheduled' : 'updated', at: now(), by: s.label } as never);
    await i.save();
    if (moved) await notifyLearner(i.learnerId, { kind: 'interview', title: `Interview rescheduled for ${title}`, body: new Date(i.scheduledAt).toUTCString(), link: '/learner/applications' });
    return interviewView(i.toObject());
  }

  async function interviewFeedback(s: Scope, id: string, fb: { rating: number; recommend: 'yes' | 'maybe' | 'no'; notes: string }) {
    need(s, 'interviews.feedback');
    const i = await ownInterview(s, id);
    if (i.status === 'cancelled') throw new HttpError(409, 'CANCELLED', 'This interview was cancelled');
    i.set({ status: 'completed', feedback: { ...fb, by: s.label, at: now() } });
    (i.history ??= [] as never).push({ action: 'feedback', at: now(), by: s.label } as never);
    await i.save();
    const c = await deps.candidacies.findById(i.candidacyId);
    if (c && c.stage === 'interviewing') {
      c.set({ stage: 'interview_done' });
      stamp(c as never, 'interview_done', s.label, 'Interview feedback recorded');
      await c.save();
    }
    return interviewView(i.toObject());
  }

  async function listInterviews(s: Scope, q: { month?: string }) {
    const filter: Record<string, unknown> = { ownerUserId: s.ownerId };
    if (q.month) {
      const [y, m] = q.month.split('-').map(Number);
      filter.scheduledAt = { $gte: new Date(Date.UTC(y!, m! - 1, 1)), $lt: new Date(Date.UTC(y!, m!, 1)) };
    }
    const docs = await deps.interviews.find(filter).sort({ scheduledAt: 1 }).limit(500).lean();
    const jobs = new Map((await deps.jobs.find({ _id: { $in: docs.map((d) => d.jobId) } }, { title: 1 }).lean()).map((j) => [String(j._id), j.title]));
    return { items: docs.map((d) => ({ ...interviewView(d), jobTitle: jobs.get(String(d.jobId)) ?? '' })) };
  }

  async function learnerInterviews(learnerId: string) {
    const docs = await deps.interviews.find({ learnerId, status: { $ne: 'cancelled' } }).sort({ scheduledAt: -1 }).limit(50).lean();
    const jobs = new Map((await deps.jobs.find({ _id: { $in: docs.map((d) => d.jobId) } }, { title: 1 }).lean()).map((j) => [String(j._id), j.title]));
    return { items: docs.map((d) => ({ id: String(d._id), jobTitle: jobs.get(String(d.jobId)) ?? '', scheduledAt: iso(d.scheduledAt)!, durationMin: d.durationMin ?? 45, mode: d.mode, location: d.location ?? '', instructions: d.instructions ?? '', status: d.status })) };
  }

  // ----- messages -----

  const messageView = (m: Record<string, unknown>) => ({
    id: String(m._id), applicationId: String(m.candidacyId), jobId: String(m.jobId), pseudonym: String(m.pseudonym), template: String(m.template ?? ''), subject: String(m.subject), body: String(m.body),
    channel: String(m.channel ?? 'in-app'), status: String(m.status) as 'delivered' | 'failed', sentBy: String(m.sentBy ?? ''), at: iso(m.createdAt)!
  });

  async function companyName(ownerId: string) {
    return (await deps.company.findOne({ userId: ownerId }, { company: 1 }).lean())?.company ?? 'The hiring team';
  }

  async function templates(s: Scope, applicationId?: string) {
    let vars: Vars = { job: '[job title]', company: await companyName(s.ownerId) };
    if (applicationId) {
      const c = await ownCandidacy(s, applicationId);
      vars = { job: await jobTitleOf(c.jobId), company: vars.company };
    }
    return { items: Object.entries(MESSAGE_TEMPLATES).map(([key, fn]) => ({ key, ...fn(vars) })) };
  }

  /** Delivery is inside the app only: the learner sees it in their bell. It is logged as delivered only after that notification is written. */
  async function sendMessage(s: Scope, body: MessageBody) {
    need(s, 'messages.send');
    const c = await ownCandidacy(s, body.applicationId);
    if (c.consent === 'none') throw new HttpError(409, 'INVITE_FIRST', 'Invite this candidate first. They choose whether to be contacted.');
    if (c.consent === 'declined') throw new HttpError(409, 'DECLINED', 'The candidate declined this job');
    let status: 'delivered' | 'failed' = 'delivered';
    try {
      await notifyLearner(c.learnerId, { kind: 'message', title: body.subject, body: body.body, link: '/learner/applications' });
    } catch {
      status = 'failed';
    }
    const m = await deps.messages.create({
      ownerUserId: s.ownerId, sentBy: s.label, candidacyId: c._id, jobId: c.jobId, learnerId: c.learnerId, pseudonym: c.pseudonym,
      template: body.template ?? '', subject: body.subject, body: body.body, channel: 'in-app', status
    });
    return messageView(m.toObject() as unknown as Record<string, unknown>);
  }

  async function listMessages(s: Scope, q: { applicationId?: string; page: number }) {
    const filter: Record<string, unknown> = { ownerUserId: s.ownerId };
    if (q.applicationId) filter.candidacyId = oid(q.applicationId, 'Application');
    const pageSize = 25;
    const [docs, total] = await Promise.all([
      deps.messages.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * pageSize).limit(pageSize).lean(),
      deps.messages.countDocuments(filter)
    ]);
    return { total, page: q.page, pageSize, items: docs.map((d) => messageView(d as unknown as Record<string, unknown>)) };
  }

  // ----- talent pool -----

  async function saveTalent(s: Scope, pseudonym: string, tags: string[], note: string) {
    need(s, 'talent.write');
    const l = await deps.learners.findOne({ pseudonym }, { pseudonym: 1 }).lean();
    if (!l) throw notFound('No candidate with this pseudonym');
    const existing = await deps.talent.findOne({ ownerUserId: s.ownerId, learnerId: l._id });
    if (existing) {
      if (tags.length || note) {
        existing.set({ tags: [...new Set([...(existing.tags ?? []), ...tags])].slice(0, 10), note: note || existing.note });
        await existing.save();
      }
      return { saved: true, duplicate: true };
    }
    await deps.talent.create({ ownerUserId: s.ownerId, learnerId: l._id, pseudonym, tags, note, savedBy: s.label });
    return { saved: true, duplicate: false };
  }

  async function listTalent(s: Scope, q: { q?: string; tag?: string; skill?: string }) {
    const filter: Record<string, unknown> = { ownerUserId: s.ownerId };
    if (q.tag) filter.tags = q.tag;
    let docs = await deps.talent.find(filter).sort({ updatedAt: -1 }).limit(500).lean();
    const profs = await deps.profiles.find({ learnerId: { $in: docs.map((d) => d.learnerId) } }, { learnerId: 1, skills: 1 }).lean();
    const proven = new Map(profs.map((p) => [String(p.learnerId), p.skills as ProvenSkill[]]));
    const names = await skillNames();
    if (q.skill) docs = docs.filter((d) => (proven.get(String(d.learnerId)) ?? []).some((x) => x.skillId === q.skill && x.level > 0));
    if (q.q) {
      const n = q.q.toLowerCase();
      docs = docs.filter((d) => d.pseudonym.toLowerCase().includes(n) || (d.note ?? '').toLowerCase().includes(n) || (d.tags ?? []).some((t) => t.toLowerCase().includes(n)));
    }
    return {
      items: docs.map((d) => ({
        id: String(d._id), pseudonym: d.pseudonym, tags: d.tags ?? [], note: d.note ?? '', savedAt: iso((d as unknown as { createdAt: Date }).createdAt)!,
        skills: (proven.get(String(d.learnerId)) ?? []).filter((x) => x.level > 0).sort((a, b) => b.level - a.level).slice(0, 6).map((x) => ({ skillId: x.skillId, name: names.get(x.skillId) ?? { en: x.skillId }, level: x.level }))
      }))
    };
  }

  async function ownTalent(s: Scope, id: string) {
    const t = await deps.talent.findOne({ _id: oid(id, 'Talent entry'), ownerUserId: s.ownerId });
    if (!t) throw notFound('Talent entry not found');
    return t;
  }

  async function patchTalent(s: Scope, id: string, patch: { tags?: string[]; note?: string }) {
    need(s, 'talent.write');
    const t = await ownTalent(s, id);
    t.set(patch);
    await t.save();
    return { ok: true };
  }

  async function removeTalent(s: Scope, id: string) {
    need(s, 'talent.write');
    await (await ownTalent(s, id)).deleteOne();
    return { ok: true };
  }

  /** Open jobs of this company ranked by how well a saved candidate's proven skills fit. */
  async function talentMatches(s: Scope, id: string) {
    const t = await ownTalent(s, id);
    const [jobs, prof] = await Promise.all([deps.jobs.find({ recruiterUserId: s.ownerId, status: 'open' }).lean(), deps.profiles.findOne({ learnerId: t.learnerId }, { skills: 1 }).lean()]);
    const proven = (prof?.skills ?? []) as ProvenSkill[];
    return { items: jobs.map((j) => { const js = j.skills as JobSkill[]; const x = tally(js, proven); return { jobId: String(j._id), title: j.title, fit: fitOf(js, proven), meetsMust: x.meetsMust, mustTotal: x.mustTotal }; }).sort((a, b) => b.fit - a.fit) };
  }

  // ----- offers -----

  const offerView = (o: Record<string, unknown>) => ({
    id: String(o._id), applicationId: String(o.candidacyId), jobId: String(o.jobId), pseudonym: String(o.pseudonym), designation: String(o.designation), salary: Number(o.salary),
    currency: String(o.currency), period: String(o.period) as 'year' | 'month', joiningDate: iso(o.joiningDate)!, validUntil: iso(o.validUntil), conditions: String(o.conditions ?? ''),
    status: String(o.status) as 'draft' | 'sent' | 'accepted' | 'declined' | 'expired' | 'withdrawn', sentAt: iso(o.sentAt), respondedAt: iso(o.respondedAt), createdBy: String(o.createdBy ?? '')
  });

  async function expireOffers(ownerId: string) {
    await deps.offers.updateMany({ ownerUserId: ownerId, status: 'sent', validUntil: { $lt: now(), $ne: null } }, { $set: { status: 'expired' } });
  }

  async function listOffers(s: Scope) {
    need(s, 'offers.read');
    await expireOffers(s.ownerId);
    const docs = await deps.offers.find({ ownerUserId: s.ownerId }).sort({ createdAt: -1 }).limit(300).lean();
    const jobs = new Map((await deps.jobs.find({ _id: { $in: docs.map((d) => d.jobId) } }, { title: 1 }).lean()).map((j) => [String(j._id), j.title]));
    return { items: docs.map((d) => ({ ...offerView(d as unknown as Record<string, unknown>), jobTitle: jobs.get(String(d.jobId)) ?? '' })) };
  }

  async function createOffer(s: Scope, body: OfferBody) {
    need(s, 'offers.write');
    const c = await ownCandidacy(s, body.applicationId);
    if (c.consent !== 'accepted') throw new HttpError(409, 'NO_CONSENT', 'The candidate has not agreed to share their details for this job yet');
    if (!['interview_done', 'selected', 'offered'].includes(c.stage)) throw new HttpError(409, 'TOO_EARLY', 'Make an offer after the interview is completed or the candidate is selected');
    const open = await deps.offers.findOne({ candidacyId: c._id, status: { $in: ['draft', 'sent'] } });
    if (open) throw new HttpError(409, 'OFFER_EXISTS', 'This candidate already has an open offer');
    const o = await deps.offers.create({
      ownerUserId: s.ownerId, createdBy: s.label, candidacyId: c._id, jobId: c.jobId, learnerId: c.learnerId, pseudonym: c.pseudonym, designation: body.designation, salary: body.salary,
      currency: body.currency.toUpperCase(), period: body.period, joiningDate: new Date(body.joiningDate), validUntil: body.validUntil ? new Date(`${body.validUntil}T23:59:59Z`) : null, conditions: body.conditions
    });
    await audit(s, 'offer', `${c.pseudonym}: draft created`);
    return offerView(o.toObject() as unknown as Record<string, unknown>);
  }

  async function offerAction(s: Scope, id: string, action: 'send' | 'withdraw') {
    need(s, action === 'send' ? 'offers.send' : 'offers.write');
    const o = await deps.offers.findOne({ _id: oid(id, 'Offer'), ownerUserId: s.ownerId });
    if (!o) throw notFound('Offer not found');
    const title = await jobTitleOf(o.jobId);
    if (action === 'send') {
      if (o.status !== 'draft') throw new HttpError(409, 'NOT_DRAFT', 'Only a draft offer can be sent');
      o.set({ status: 'sent', sentAt: now() });
      await o.save();
      const c = await deps.candidacies.findById(o.candidacyId);
      if (c && c.stage !== 'offered') {
        c.set({ stage: 'offered' });
        stamp(c as never, 'offered', s.label, 'Offer sent');
        await c.save();
      }
      await notifyLearner(o.learnerId, { kind: 'offer', title: `You have an offer for ${title}`, body: o.designation, link: '/learner/applications' });
    } else {
      if (!['draft', 'sent'].includes(o.status)) throw new HttpError(409, 'CLOSED', 'This offer can no longer be withdrawn');
      const wasSent = o.status === 'sent';
      o.set({ status: 'withdrawn' });
      await o.save();
      if (wasSent) await notifyLearner(o.learnerId, { kind: 'offer', title: `Your offer for ${title} was withdrawn`, link: '/learner/applications' });
    }
    await audit(s, 'offer', `${o.pseudonym}: ${action}`);
    return offerView(o.toObject() as unknown as Record<string, unknown>);
  }

  async function learnerOffers(learnerId: string) {
    await deps.offers.updateMany({ learnerId, status: 'sent', validUntil: { $lt: now(), $ne: null } }, { $set: { status: 'expired' } });
    const docs = await deps.offers.find({ learnerId, status: { $ne: 'draft' } }).sort({ createdAt: -1 }).lean();
    const jobs = new Map((await deps.jobs.find({ _id: { $in: docs.map((d) => d.jobId) } }, { title: 1, recruiterUserId: 1 }).lean()).map((j) => [String(j._id), j]));
    const companies = new Map<string, string>();
    for (const j of jobs.values()) if (!companies.has(String(j.recruiterUserId))) companies.set(String(j.recruiterUserId), await companyName(String(j.recruiterUserId)));
    return { items: docs.map((d) => { const j = jobs.get(String(d.jobId)); return { ...offerView(d as unknown as Record<string, unknown>), jobTitle: j?.title ?? '', company: j ? companies.get(String(j.recruiterUserId)) ?? '' : '' }; }) };
  }

  async function respondOffer(learnerId: string, id: string, accept: boolean) {
    const o = await deps.offers.findOne({ _id: oid(id, 'Offer'), learnerId });
    if (!o) throw notFound('Offer not found');
    if (o.status !== 'sent') throw new HttpError(409, 'NOT_OPEN', 'This offer is not open');
    if (o.validUntil && new Date(o.validUntil).getTime() < now().getTime()) {
      o.set({ status: 'expired' });
      await o.save();
      throw new HttpError(409, 'EXPIRED', 'This offer has expired');
    }
    o.set({ status: accept ? 'accepted' : 'declined', respondedAt: now() });
    await o.save();
    const c = await deps.candidacies.findById(o.candidacyId);
    if (c) {
      const to = accept ? 'hired' : 'rejected';
      c.set({ stage: to, ...(accept ? {} : { reason: 'Offer declined by the candidate' }) });
      stamp(c as never, to, 'learner', accept ? 'Offer accepted' : 'Offer declined');
      await c.save();
    }
    await notifyCompany(String(o.ownerUserId), { kind: 'offer', title: `${o.pseudonym} ${accept ? 'accepted' : 'declined'} the offer`, body: o.designation, link: '/recruiter/offers' });
    return learnerOffers(learnerId);
  }

  return {
    scope, need, audit, teamUserIds, notifyCompany, notifyLearner, notifyUser, listNotifications, markRead, refreshReminders,
    applications, applicationDetail, moveApplication, bulk, addNote, setRating,
    scheduleInterview, updateInterview, interviewFeedback, listInterviews, learnerInterviews,
    templates, sendMessage, listMessages,
    saveTalent, listTalent, patchTalent, removeTalent, talentMatches,
    listOffers, createOffer, offerAction, learnerOffers, respondOffer, expireOffers,
    context, contacts, row, skillNames, ownCandidacy, now
  };
}

export type HiringService = ReturnType<typeof createHiringService>;
