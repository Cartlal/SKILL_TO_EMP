import { Types } from 'mongoose';
import type { z } from 'zod';
import { RESUME_MAX_BYTES, STAGES, type Stage, type companyBodySchema, type interviewQuestionsBodySchema, type prefsBodySchema, type rangeQuerySchema } from 'shared';
import { HttpError, notFound } from '../../lib/http.js';
import type { Interview, Offer, QuestionSet, ResumeAnalysis as ResumeAnalysisModel, TeamMember } from '../../models/Hiring.js';
import type { Learner } from '../../models/Learner.js';
import type { AuditLog, Candidacy, Job, RecruiterProfile } from '../../models/Platform.js';
import type { Skill } from '../../models/Skill.js';
import type { SkillProfile } from '../../models/SkillProfile.js';
import type { User } from '../../models/User.js';
import { gapRows, levelMap, type ProvenSkill } from '../gap/gap.js';
import { checkPassword, hashPassword } from '../auth/password.js';
import { fitOf, tally, type JobSkill } from '../jobs/jobService.js';
import { extractText } from '../profile/localReader.js';
import type { HiringService, Scope, TeamRole } from './hiringService.js';
import { generateQuestions } from './interviewBank.js';
import { ORDER } from './pipeline.js';
import { analyzeResume, docxText, sniff } from './resumeMatch.js';

export interface ReportDeps {
  hiring: HiringService;
  jobs: typeof Job; candidacies: typeof Candidacy; learners: typeof Learner; users: typeof User; skills: typeof Skill; profiles: typeof SkillProfile;
  company: typeof RecruiterProfile; audit: typeof AuditLog; interviews: typeof Interview; offers: typeof Offer; team: typeof TeamMember;
  questionSets: typeof QuestionSet; resumes: typeof ResumeAnalysisModel; now?: () => Date;
}

type RangeQuery = z.infer<typeof rangeQuerySchema>;
type QuestionBody = z.infer<typeof interviewQuestionsBodySchema>;
type CompanyBody = z.infer<typeof companyBodySchema>;
type PrefsBody = z.infer<typeof prefsBodySchema>;
type Name = { en: string; kn?: string; hi?: string };

const DAY = 86_400_000;
const oid = (id: string, what: string) => {
  if (!Types.ObjectId.isValid(id)) throw notFound(`${what} not found`);
  return new Types.ObjectId(id);
};
const day = (d: Date) => d.toISOString().slice(0, 10);
const pct = (a: number, b: number) => (b === 0 ? null : Math.round((100 * a) / b));

type Hist = { stage?: string | null; at?: Date | null }[];
interface Cand { _id: Types.ObjectId; jobId: Types.ObjectId; learnerId: Types.ObjectId; pseudonym: string; stage: string; source?: string | null; createdAt: Date; history?: Hist }

/** First time a candidacy reached a stage, or null. */
const reachedAt = (c: Cand, stage: string): Date | null => {
  const hit = (c.history ?? []).filter((h) => h.stage === stage && h.at).map((h) => new Date(h.at as Date));
  return hit.length ? hit.sort((a, b) => a.getTime() - b.getTime())[0]! : null;
};
const inRange = (d: Date | null, from: Date, to: Date) => d !== null && d.getTime() >= from.getTime() && d.getTime() <= to.getTime();

/** Cells that start with a formula character are prefixed so a spreadsheet never runs them. */
export const csvCell = (v: unknown) => {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows: unknown[][]) => `${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;

/**
 * Dashboards, exports, job lifecycle, the AI-assisted tools, team roles and company settings.
 * Every number comes from stored records. Nothing is estimated or filled in.
 */
export function createReportService(deps: ReportDeps) {
  const now = () => (deps.now ? deps.now() : new Date());
  const { hiring } = deps;

  function resolveRange(q: RangeQuery) {
    const to = q.range === 'custom' && q.to ? new Date(`${q.to}T23:59:59.999Z`) : now();
    const days = q.range === '7d' ? 7 : q.range === '90d' ? 90 : q.range === '180d' ? 180 : 30;
    const from = q.range === 'custom' && q.from ? new Date(`${q.from}T00:00:00.000Z`) : new Date(to.getTime() - days * DAY);
    if (from.getTime() > to.getTime()) throw new HttpError(400, 'BAD_RANGE', 'The start date is after the end date');
    const span = to.getTime() - from.getTime();
    return { from, to, prevFrom: new Date(from.getTime() - span - 1), prevTo: new Date(from.getTime() - 1) };
  }

  async function load(s: Scope, jobId?: string) {
    const jobFilter: Record<string, unknown> = { recruiterUserId: s.ownerId };
    if (jobId) jobFilter._id = oid(jobId, 'Job');
    const jobs = await deps.jobs.find(jobFilter).lean();
    const ids = jobs.map((j) => j._id);
    const cands = (await deps.candidacies.find({ recruiterUserId: s.ownerId, jobId: { $in: ids } }).limit(20000).lean()) as unknown as Cand[];
    const ivs = await deps.interviews.find({ ownerUserId: s.ownerId, jobId: { $in: ids } }).lean();
    return { jobs, cands, ivs };
  }

  type Loaded = Awaited<ReturnType<typeof load>>;

  function metrics(d: Loaded, from: Date, to: Date) {
    const created = d.cands.filter((c) => inRange(new Date(c.createdAt), from, to));
    const applied = created.filter((c) => c.source === 'applied');
    const reached = (stage: string) => d.cands.filter((c) => inRange(reachedAt(c, stage), from, to)).length;
    const ivs = d.ivs.filter((i) => inRange(new Date((i as unknown as { createdAt: Date }).createdAt), from, to));
    return {
      applications: applied.length,
      shortlisted: reached('shortlisted'),
      interviews: ivs.length,
      selected: reached('selected'),
      hires: reached('hired'),
      rejected: reached('rejected'),
      totalJobs: d.jobs.filter((j) => new Date((j as unknown as { createdAt: Date }).createdAt).getTime() <= to.getTime()).length,
      created, ivs
    };
  }

  async function overview(s: Scope, q: RangeQuery) {
    const { from, to, prevFrom, prevTo } = resolveRange(q);
    const d = await load(s, q.jobId);
    const cur = metrics(d, from, to);
    const prev = metrics(d, prevFrom, prevTo);
    // "Earlier data" exists only when the account already existed before this period began.
    const earliest = Math.min(...d.jobs.map((j) => new Date((j as unknown as { createdAt: Date }).createdAt).getTime()), ...d.cands.map((c) => new Date(c.createdAt).getTime()));
    const hasPrev = Number.isFinite(earliest) && earliest <= from.getTime();
    const prevOr = (n: number) => (hasPrev ? n : null);

    const spanDays = Math.ceil((to.getTime() - from.getTime()) / DAY);
    const weekly = spanDays > 62;
    const buckets = new Map<string, number>();
    const step = weekly ? 7 : 1;
    for (let t = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())); t.getTime() <= to.getTime(); t = new Date(t.getTime() + step * DAY)) buckets.set(day(t), 0);
    const keys = [...buckets.keys()];
    for (const c of cur.created.filter((x) => x.source === 'applied')) {
      const dt = new Date(c.createdAt).getTime();
      let key = keys[0]!;
      for (const k of keys) if (new Date(`${k}T00:00:00Z`).getTime() <= dt) key = k; else break;
      buckets.set(key, (buckets.get(key) ?? 0) + 1);
    }

    const stageCounts = new Map<string, number>(STAGES.map((st) => [st, 0]));
    for (const c of d.cands) stageCounts.set(c.stage, (stageCounts.get(c.stage) ?? 0) + 1);
    const perJob = d.jobs.map((j) => ({ jobId: String(j._id), title: j.title, status: j.status as string, applications: cur.created.filter((c) => String(c.jobId) === String(j._id)).length }));

    const completed = cur.ivs.filter((i) => i.status === 'completed').length;
    const cancelled = cur.ivs.filter((i) => i.status === 'cancelled').length;
    const hiredCands = d.cands.filter((c) => inRange(reachedAt(c, 'hired'), from, to));
    const days = hiredCands.map((c) => {
      const first = (c.history ?? []).map((h) => (h.at ? new Date(h.at).getTime() : Infinity)).reduce((a, b) => Math.min(a, b), Infinity);
      return (reachedAt(c, 'hired')!.getTime() - (Number.isFinite(first) ? first : new Date(c.createdAt).getTime())) / DAY;
    });

    return {
      range: { from: day(from), to: day(to) },
      kpis: {
        totalJobs: { value: cur.totalJobs, previous: prevOr(prev.totalJobs) },
        activeJobs: { value: d.jobs.filter((j) => j.status === 'open').length, previous: null },
        applications: { value: cur.applications, previous: prevOr(prev.applications) },
        shortlisted: { value: cur.shortlisted, previous: prevOr(prev.shortlisted) },
        interviews: { value: cur.interviews, previous: prevOr(prev.interviews) },
        selected: { value: cur.selected, previous: prevOr(prev.selected) },
        hires: { value: cur.hires, previous: prevOr(prev.hires) },
        pending: { value: d.cands.filter((c) => c.stage === 'applied' || c.stage === 'review').length, previous: null }
      },
      timeline: [...buckets].map(([date, applications]) => ({ date, applications })),
      pipeline: [...ORDER, 'rejected' as Stage].map((stage) => ({ stage, count: stageCounts.get(stage) ?? 0 })),
      byJob: perJob.filter((j) => j.status !== 'draft').sort((a, b) => b.applications - a.applications).slice(0, 10).map(({ jobId, title, applications }) => ({ jobId, title, applications })),
      interviews: { scheduled: cur.ivs.filter((i) => i.status === 'scheduled').length, completed, cancelled, completionRate: pct(completed, cur.ivs.length) },
      hiringSuccessRate: pct(cur.hires, cur.hires + cur.rejected),
      sources: { applied: cur.created.filter((c) => c.source === 'applied').length, recruiter: cur.created.filter((c) => c.source !== 'applied').length },
      avgDaysToHire: days.length ? Math.round((days.reduce((a, b) => a + b, 0) / days.length) * 10) / 10 : null,
      _perJob: perJob, _d: d, _from: from, _to: to
    };
  }

  async function publicOverview(s: Scope, q: RangeQuery) {
    const { _perJob, _d, _from, _to, ...rest } = await overview(s, q);
    void _perJob; void _d; void _from; void _to;
    return rest;
  }

  async function analytics(s: Scope, q: RangeQuery) {
    const o = await overview(s, q);
    const { _perJob, _d, _from, _to, ...base } = o;
    const cohort = _d.cands.filter((c) => inRange(new Date(c.createdAt), _from, _to));
    const reached = (c: Cand, st: string) => reachedAt(c, st) !== null;
    const sl = cohort.filter((c) => reached(c, 'shortlisted'));
    const iv = cohort.filter((c) => reached(c, 'interviewing'));
    const sel = cohort.filter((c) => reached(c, 'selected'));
    const hired = cohort.filter((c) => reached(c, 'hired'));
    const ranked = _perJob.filter((j) => j.status !== 'draft');
    const monthly: { month: string; applications: number; hires: number }[] = [];
    const t = now();
    for (let k = 5; k >= 0; k--) {
      const start = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - k, 1));
      const end = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - k + 1, 1) - 1);
      monthly.push({
        month: start.toISOString().slice(0, 7),
        applications: _d.cands.filter((c) => c.source === 'applied' && inRange(new Date(c.createdAt), start, end)).length,
        hires: _d.cands.filter((c) => inRange(reachedAt(c, 'hired'), start, end)).length
      });
    }
    return {
      ...base,
      rates: { shortlisting: pct(sl.length, cohort.length), interviewConversion: pct(iv.length, sl.length), selection: pct(sel.length, iv.length), hiring: pct(hired.length, cohort.length) },
      topJobs: [...ranked].sort((a, b) => b.applications - a.applications).slice(0, 5).map(({ jobId, title, applications }) => ({ jobId, title, applications })),
      bottomJobs: [...ranked].sort((a, b) => a.applications - b.applications).slice(0, 5).map(({ jobId, title, applications }) => ({ jobId, title, applications })),
      monthly
    };
  }

  async function activity(s: Scope) {
    const d = await load(s);
    const items: { at: Date; kind: string; text: string; link: string }[] = [];
    const title = new Map(d.jobs.map((j) => [String(j._id), j.title]));
    for (const c of d.cands) {
      const job = title.get(String(c.jobId)) ?? 'a job';
      const link = `/recruiter/applications?jobId=${c.jobId}`;
      const first = (c.history ?? []).filter((h) => h.stage === 'shortlisted' || h.stage === 'applied').length;
      void first;
      if (c.source === 'applied') items.push({ at: new Date(c.createdAt), kind: 'application', text: `New application from ${c.pseudonym} for ${job}`, link });
      for (const h of c.history ?? []) {
        if (!h.at) continue;
        const at = new Date(h.at);
        if (h.stage === 'shortlisted') items.push({ at, kind: 'shortlisted', text: `${c.pseudonym} shortlisted for ${job}`, link });
        else if (h.stage === 'selected') items.push({ at, kind: 'selected', text: `${c.pseudonym} selected for ${job}`, link });
        else if (h.stage === 'hired') items.push({ at, kind: 'hired', text: `${c.pseudonym} hired for ${job}`, link });
      }
    }
    for (const i of d.ivs) {
      const jt = title.get(String(i.jobId)) ?? 'a job';
      items.push({ at: new Date((i as unknown as { createdAt: Date }).createdAt), kind: 'interview', text: `Interview scheduled with ${i.pseudonym} for ${jt}`, link: '/recruiter/interviews' });
      if (i.status === 'completed' && i.feedback?.at) items.push({ at: new Date(i.feedback.at), kind: 'interview-done', text: `Interview completed with ${i.pseudonym}`, link: '/recruiter/interviews' });
    }
    for (const j of d.jobs) {
      if (j.status === 'draft') continue;
      items.push({ at: new Date((j as unknown as { createdAt: Date }).createdAt), kind: 'job', text: `Job posted: ${j.title}`, link: `/recruiter/jobs/${j._id}` });
      if (j.status === 'closed') items.push({ at: new Date((j as unknown as { updatedAt: Date }).updatedAt), kind: 'job-closed', text: `Job closed: ${j.title}`, link: `/recruiter/jobs/${j._id}` });
    }
    return { items: items.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 30).map((x) => ({ ...x, at: x.at.toISOString() })) };
  }

  // ----- exports -----

  async function exportCsv(s: Scope, kind: 'applications' | 'jobs' | 'interviews' | 'summary', q: RangeQuery) {
    hiring.need(s, 'analytics.export');
    const d = await load(s);
    let rows: unknown[][];
    if (kind === 'applications') {
      const ctx = await hiring.context(d.cands);
      const who = await hiring.contacts(d.cands as never);
      rows = [['Candidate', 'Name', 'Email', 'Job', 'Stage', 'Fit', 'Rating', 'Applied', 'Updated']];
      for (const c of d.cands) {
        const r = hiring.row(c as never, ctx, who);
        rows.push([r.pseudonym, r.contact?.name ?? '', r.contact?.email ?? '', r.jobTitle, r.stage, r.fit, r.rating ?? '', r.appliedAt.slice(0, 10), r.updatedAt.slice(0, 10)]);
      }
    } else if (kind === 'jobs') {
      rows = [['Job', 'Status', 'Openings', 'Created', 'Deadline', 'Applications', 'Shortlisted', 'Interviews', 'Selected', 'Hires']];
      for (const j of d.jobs) {
        const m = jobMetrics(d, String(j._id));
        rows.push([j.title, j.status, j.openings ?? 1, day(new Date((j as unknown as { createdAt: Date }).createdAt)), j.deadline ? day(new Date(j.deadline)) : '', m.applications, m.shortlisted, m.interviews, m.selected, m.hires]);
      }
    } else if (kind === 'interviews') {
      const t = new Map(d.jobs.map((j) => [String(j._id), j.title]));
      rows = [['When (UTC)', 'Candidate', 'Job', 'Mode', 'Status', 'Rating', 'Recommendation']];
      for (const i of d.ivs) rows.push([new Date(i.scheduledAt).toISOString(), i.pseudonym, t.get(String(i.jobId)) ?? '', i.mode, i.status, i.feedback?.rating ?? '', i.feedback?.recommend ?? '']);
    } else {
      const o = await analytics(s, q);
      rows = [['Measure', 'Value', 'Previous period'], ['Period', `${o.range.from} to ${o.range.to}`, '']];
      for (const [k, v] of Object.entries(o.kpis)) rows.push([k, v.value, v.previous ?? '']);
      rows.push(['Shortlisting rate %', o.rates.shortlisting ?? '', ''], ['Interview conversion %', o.rates.interviewConversion ?? '', ''], ['Selection rate %', o.rates.selection ?? '', ''], ['Hiring rate %', o.rates.hiring ?? '', ''], ['Average days to hire', o.avgDaysToHire ?? '', '']);
    }
    await hiring.audit(s, 'export', `${kind} report (${rows.length - 1} rows)`);
    return { filename: `${kind}-${day(now())}.csv`, csv: toCsv(rows) };
  }

  // ----- jobs -----

  function jobMetrics(d: Loaded, jobId: string) {
    const cs = d.cands.filter((c) => String(c.jobId) === jobId);
    const reached = (st: string) => cs.filter((c) => reachedAt(c, st) !== null).length;
    return {
      applications: cs.length, new: cs.filter((c) => c.stage === 'applied').length, shortlisted: reached('shortlisted'),
      interviews: d.ivs.filter((i) => String(i.jobId) === jobId && i.status !== 'cancelled').length, selected: reached('selected'), hires: reached('hired')
    };
  }

  async function myJobs(s: Scope, status?: string) {
    const d = await load(s);
    const items = d.jobs.filter((j) => !status || j.status === status).sort((a, b) => new Date((b as unknown as { createdAt: Date }).createdAt).getTime() - new Date((a as unknown as { createdAt: Date }).createdAt).getTime());
    return {
      items: items.map((j) => ({
        id: String(j._id), title: j.title, status: j.status as 'draft' | 'open' | 'paused' | 'closed', openings: j.openings ?? 1,
        createdAt: new Date((j as unknown as { createdAt: Date }).createdAt).toISOString(), deadline: j.deadline ? day(new Date(j.deadline)) : null,
        location: j.location ?? '', workMode: j.workMode ?? '', employmentType: j.employmentType ?? '', metrics: jobMetrics(d, String(j._id))
      }))
    };
  }

  async function ownJob(s: Scope, id: string) {
    const j = await deps.jobs.findOne({ _id: oid(id, 'Job'), recruiterUserId: s.ownerId });
    if (!j) throw notFound('Job not found');
    return j;
  }

  async function duplicateJob(s: Scope, id: string) {
    hiring.need(s, 'jobs.write');
    const j = (await ownJob(s, id)).toObject() as unknown as Record<string, unknown>;
    const { _id, createdAt, updatedAt, ...rest } = j;
    void _id; void createdAt; void updatedAt;
    const copy = await deps.jobs.create({ ...rest, title: `${String(j.title)} (copy)`.slice(0, 120), status: 'draft' });
    return String(copy._id);
  }

  async function deleteJob(s: Scope, id: string) {
    hiring.need(s, 'jobs.delete');
    const j = await ownJob(s, id);
    if ((await deps.candidacies.countDocuments({ jobId: j._id })) > 0) throw new HttpError(409, 'HAS_APPLICATIONS', 'This job has applications. Close it instead of deleting it.');
    await j.deleteOne();
    await hiring.audit(s, 'delete-job', j.title);
    return { ok: true };
  }

  // ----- AI-assisted tools (rule-based, explainable, no cloud model) -----

  async function catalogue() {
    const docs = await deps.skills.find({}, { name: 1, alsoCalled: 1 }).lean();
    return new Map(docs.map((x) => [String(x._id), { name: (x.name as Name).en, aliases: (x.alsoCalled ?? []) as string[] }]));
  }

  async function analyzeUpload(s: Scope, body: { jobId: string; mimeType: string; dataBase64: string; filename?: string }) {
    hiring.need(s, 'ai.use');
    const job = await ownJob(s, body.jobId);
    const bytes = Buffer.from(body.dataBase64, 'base64');
    if (bytes.length === 0 || bytes.length > RESUME_MAX_BYTES) throw new HttpError(413, 'FILE_TOO_LARGE', 'The file must be under 4 MB');
    const kind = sniff(bytes);
    const declared = body.mimeType === 'application/pdf' ? 'pdf' : body.mimeType === 'image/png' ? 'png' : body.mimeType === 'image/jpeg' ? 'jpeg' : 'docx';
    if (!kind || kind !== declared) throw new HttpError(400, 'BAD_FILE', 'The file is not a PDF, Word document, PNG or JPEG, or its type does not match');
    let text: string;
    try {
      text = kind === 'docx' ? docxText(bytes) : await extractText(bytes, kind === 'pdf' ? 'application/pdf' : body.mimeType);
    } catch {
      throw new HttpError(502, 'SCAN_FAILED', 'Could not read this file. Try a text PDF or a Word document.');
    }
    const cat = await catalogue();
    const js = job.skills as JobSkill[];
    const result = analyzeResume(text, {
      title: job.title,
      skills: js.map((x) => ({ skillId: x.skillId, name: cat.get(x.skillId)?.name ?? x.skillId, aliases: cat.get(x.skillId)?.aliases ?? [], minLevel: x.minLevel, must: x.must })),
      preferredText: job.preferredSkillsText ?? undefined, experienceMin: job.experienceMin ?? undefined, experienceMax: job.experienceMax ?? undefined, qualification: job.qualification ?? undefined
    });
    if (!result.readable) throw new HttpError(422, 'UNREADABLE', 'No readable text was found. A scanned PDF with no text layer cannot be read; try a photo or a text PDF.');
    const safeName = (body.filename ?? 'resume').replace(/[\\/]/g, '').replace(/[^\w .()-]/g, '').slice(0, 80) || 'resume';
    const saved = await deps.resumes.create({ ownerUserId: s.ownerId, jobId: job._id, filename: safeName, result });
    await hiring.audit(s, 'analyze-resume', `${safeName} against "${job.title}": ${result.score}`);
    return { id: String(saved._id), filename: safeName, ...result };
  }

  async function resumeHistory(s: Scope) {
    hiring.need(s, 'ai.use');
    const docs = await deps.resumes.find({ ownerUserId: s.ownerId }).sort({ createdAt: -1 }).limit(50).lean();
    const jobs = new Map((await deps.jobs.find({ _id: { $in: docs.map((x) => x.jobId) } }, { title: 1 }).lean()).map((j) => [String(j._id), j.title]));
    return { items: docs.map((x) => ({ id: String(x._id), jobId: String(x.jobId), jobTitle: jobs.get(String(x.jobId)) ?? '', filename: x.filename ?? '', score: (x.result as { score: number }).score, at: new Date((x as unknown as { createdAt: Date }).createdAt).toISOString() })) };
  }

  async function compare(s: Scope, body: { jobId: string; pseudonyms: string[] }) {
    hiring.need(s, 'ai.use');
    const job = await ownJob(s, body.jobId);
    const js = job.skills as JobSkill[];
    const names = await hiring.skillNames();
    const out = [];
    for (const pseudonym of [...new Set(body.pseudonyms)]) {
      const l = await deps.learners.findOne({ pseudonym }, { pseudonym: 1 }).lean();
      if (!l) throw notFound(`No candidate named ${pseudonym}`);
      const prof = await deps.profiles.findOne({ learnerId: l._id }, { skills: 1 }).lean();
      const proven = (prof?.skills ?? []) as ProvenSkill[];
      const t = tally(js, proven);
      out.push({
        pseudonym, fit: fitOf(js, proven), meetsMust: t.meetsMust, mustTotal: t.mustTotal,
        rows: gapRows(js.map((x) => ({ skillId: x.skillId, minLevel: x.minLevel, weight: x.must ? 2 : 1 })), proven).map((r, i) => ({ skillId: r.skillId, name: names.get(r.skillId) ?? { en: r.skillId }, must: js[i]!.must, required: r.required, level: r.level, state: r.state }))
      });
    }
    await hiring.audit(s, 'view-profile', `${out.length} candidates compared for "${job.title}"`);
    return { job: { id: String(job._id), title: job.title }, candidates: out };
  }

  async function questions(s: Scope, body: QuestionBody) {
    hiring.need(s, 'ai.use');
    const items = generateQuestions({ role: body.role, level: body.level, type: body.type, skills: body.skills, count: body.count });
    const title = `${body.role}: ${body.type} (${body.level})`;
    let id: string | null = null;
    if (body.save) {
      const doc = await deps.questionSets.create({ ownerUserId: s.ownerId, title, role: body.role, level: body.level, type: body.type, skills: body.skills, items });
      id = String(doc._id);
    }
    return { title, items, id };
  }

  async function questionSets(s: Scope) {
    hiring.need(s, 'ai.use');
    const docs = await deps.questionSets.find({ ownerUserId: s.ownerId }).sort({ createdAt: -1 }).limit(100).lean();
    return { items: docs.map((x) => ({ id: String(x._id), title: x.title, role: x.role, level: x.level, type: x.type, skills: x.skills ?? [], count: (x.items ?? []).length, createdAt: new Date((x as unknown as { createdAt: Date }).createdAt).toISOString() })) };
  }

  async function questionSet(s: Scope, id: string) {
    hiring.need(s, 'ai.use');
    const x = await deps.questionSets.findOne({ _id: oid(id, 'Question set'), ownerUserId: s.ownerId }).lean();
    if (!x) throw notFound('Question set not found');
    return { id: String(x._id), title: x.title, role: x.role, level: x.level, type: x.type, skills: x.skills ?? [], items: x.items ?? [] };
  }

  // ----- team, company, settings -----

  async function me(s: Scope) {
    const { PERMISSIONS } = await import('./hiringService.js');
    const c = await deps.company.findOne({ userId: s.ownerId }, { company: 1, status: 1 }).lean();
    return { role: s.role, permissions: PERMISSIONS[s.role], ownerId: s.ownerId, company: c?.company ?? '', status: (c?.status ?? 'none') as 'none' | 'pending' | 'approved' | 'rejected' };
  }

  async function team(s: Scope) {
    const owner = await deps.users.findById(s.ownerId, { displayName: 1, email: 1 }).lean();
    const members = await deps.team.find({ ownerUserId: s.ownerId }).lean();
    const users = new Map((await deps.users.find({ _id: { $in: members.map((m) => m.memberUserId) } }, { displayName: 1, email: 1 }).lean()).map((u) => [String(u._id), u]));
    return {
      items: [
        { id: 'owner', userId: s.ownerId, name: owner?.displayName ?? '', email: owner?.email ?? '', role: 'admin' as TeamRole, isOwner: true },
        ...members.map((m) => ({ id: String(m._id), userId: String(m.memberUserId), name: users.get(String(m.memberUserId))?.displayName ?? '', email: users.get(String(m.memberUserId))?.email ?? '', role: m.role as TeamRole, isOwner: false }))
      ]
    };
  }

  async function teamAdd(s: Scope, body: { email: string; role: TeamRole }) {
    hiring.need(s, 'team.manage');
    const u = await deps.users.findOne({ email: body.email, role: 'recruiter' }, { _id: 1 }).lean();
    if (!u) throw new HttpError(404, 'NO_SUCH_RECRUITER', 'No recruiter account has this email. They must register with the platform team first.');
    if (String(u._id) === s.ownerId) throw new HttpError(409, 'IS_OWNER', 'That is you');
    if (await deps.team.exists({ memberUserId: u._id })) throw new HttpError(409, 'ALREADY_MEMBER', 'This person already belongs to a company team');
    if ((await deps.jobs.exists({ recruiterUserId: u._id })) || (await deps.company.exists({ userId: u._id }))) {
      throw new HttpError(409, 'HAS_OWN_DATA', 'This recruiter already has their own jobs or company. Joining a team would hide them.');
    }
    await deps.team.create({ ownerUserId: s.ownerId, memberUserId: u._id, role: body.role });
    await hiring.audit(s, 'team', `added ${body.email} as ${body.role}`);
    return team(s);
  }

  async function teamPatch(s: Scope, id: string, role: TeamRole) {
    hiring.need(s, 'team.manage');
    const m = await deps.team.findOne({ _id: oid(id, 'Team member'), ownerUserId: s.ownerId });
    if (!m) throw notFound('Team member not found');
    m.set({ role });
    await m.save();
    await hiring.audit(s, 'team', `changed a member to ${role}`);
    return team(s);
  }

  async function teamRemove(s: Scope, id: string) {
    hiring.need(s, 'team.manage');
    const m = await deps.team.findOne({ _id: oid(id, 'Team member'), ownerUserId: s.ownerId });
    if (!m) throw notFound('Team member not found');
    await m.deleteOne();
    await hiring.audit(s, 'team', 'removed a member');
    return team(s);
  }

  async function getCompany(s: Scope) {
    const [c, u] = await Promise.all([deps.company.findOne({ userId: s.ownerId }).lean(), deps.users.findById(s.memberId, { prefs: 1 }).lean()]);
    return {
      company: c?.company ?? '', website: c?.website ?? '', about: c?.about ?? '', industry: c?.industry ?? '', email: c?.email ?? '', phone: c?.phone ?? '',
      address: c?.address ?? '', city: c?.city ?? '', state: c?.state ?? '', country: c?.country ?? '', size: c?.size ?? '', established: c?.established ?? null, logoUrl: c?.logoUrl ?? '',
      status: (c?.status ?? 'none') as 'none' | 'pending' | 'approved' | 'rejected', decisionNote: c?.decisionNote ?? '',
      prefs: { notifyApplications: true, notifyInterviews: true, notifyOffers: true, notifyJobs: true, digest: 'off', ...((u as { prefs?: Record<string, unknown> } | null)?.prefs ?? {}) }
    };
  }

  async function patchCompany(s: Scope, body: CompanyBody) {
    hiring.need(s, 'company.edit');
    const c = await deps.company.findOne({ userId: s.ownerId });
    if (!c) throw new HttpError(409, 'NO_PROFILE', 'Apply for company verification first, then you can edit the full profile');
    c.set(body);
    await c.save();
    return getCompany(s);
  }

  async function patchPrefs(s: Scope, body: PrefsBody) {
    const set = Object.fromEntries(Object.entries(body).map(([k, v]) => [`prefs.${k}`, v]));
    await deps.users.updateOne({ _id: s.memberId }, { $set: set });
    return getCompany(s);
  }

  async function changePassword(userId: string, label: string, body: { current: string; next: string }) {
    const u = await deps.users.findById(userId).select('+passwordHash');
    if (!u || !(await checkPassword(body.current, u.passwordHash))) throw new HttpError(400, 'WRONG_PASSWORD', 'The current password is not right');
    if (body.current === body.next) throw new HttpError(400, 'SAME_PASSWORD', 'Choose a different password');
    u.set({ passwordHash: await hashPassword(body.next) });
    await u.save();
    await deps.audit.create({ actorUserId: userId, actor: label, action: 'password-change', target: 'own account' });
    return { ok: true };
  }

  return {
    overview: publicOverview, analytics, activity, exportCsv, myJobs, duplicateJob, deleteJob,
    analyzeUpload, resumeHistory, compare, questions, questionSets, questionSet,
    me, team, teamAdd, teamPatch, teamRemove, getCompany, patchCompany, patchPrefs, changePassword
  };
}

export type ReportService = ReturnType<typeof createReportService>;
