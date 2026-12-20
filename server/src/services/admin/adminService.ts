import { Types } from 'mongoose';
import { HttpError, notFound, firstLine } from '../../lib/http.js';
import type { Attempt } from '../../models/Attempt.js';
import type { Challenge } from '../../models/Challenge.js';
import type { EvalAnswer, ProbeRow } from '../../models/KitReference.js';
import type { Learner } from '../../models/Learner.js';
import type { AuditLog, FairnessRun } from '../../models/Platform.js';
import type { Role } from '../../models/Role.js';
import type { Skill } from '../../models/Skill.js';
import type { SkillProfile } from '../../models/SkillProfile.js';
import type { ReviewRequest } from '../../models/Support.js';
import type { EvaluateInput } from '../evaluator/evaluate.js';
import { type ProvenSkill } from '../gap/gap.js';
import { canIssueFor } from '../credential/credentialService.js';
import type { RubricTick } from '../scorer/scorer.js';
import { groupRates, OPEN_CRITERIA, openScore, ratioOf } from '../fairness/fairness.js';

export interface AdminDeps {
  learners: typeof Learner;
  roles: typeof Role;
  skills: typeof Skill;
  profiles: typeof SkillProfile;
  challenges: typeof Challenge;
  attempts: typeof Attempt;
  reviews: typeof ReviewRequest;
  audit: typeof AuditLog;
  fairnessRuns: typeof FairnessRun;
  evalAnswers: typeof EvalAnswer;
  probeRows: typeof ProbeRow;
  evaluate: (input: EvaluateInput) => Promise<{ ticks: RubricTick[] }>;
  /** A fresh model score of a stored attempt that changes nothing. Null when there is nothing to score. */
  rescore?: (attemptId: string) => Promise<{ score: number; level: number; ticks: RubricTick[]; scoredBy: string } | null>;
  now?: () => Date;
}

const LIMITS = [
  'It runs on 120 mock learners from the kit. It is a method check, not proof of fairness.',
  'The outcome compared is the one the system decides: whether a learner can get a credential (at least one skill at Working).',
  'The open-answer scorer gives 0 to 3. The kit\'s 4 needs "could teach someone else", which three criteria cannot show.',
  'The four-fifths rule flags a gap. It does not explain it.',
  'Groups under 5 learners are shown but not flagged.',
  'Gender and college tier are read here and nowhere else. A real audit needs consented users and a second reviewer.'
];

/** Runs a few promises at a time, so a fairness run does not flood the model API. */
async function pool<T, R>(items: T[], size: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next; next += 1; out[i] = await fn(items[i] as T); }
  }));
  return out;
}

export function createAdminService(deps: AdminDeps) {
  const now = deps.now ?? (() => new Date());

  /** Scores one open answer from its text alone. Names, gender, college and language label never reach it. */
  async function scoreText(task: string, text: string) {
    const { ticks } = await deps.evaluate({ task, criteria: OPEN_CRITERIA, explanation: text });
    return openScore(ticks, text);
  }

  /** Pass = credential-eligible, the decision the system actually makes about a learner. */
  async function passByLearner() {
    const profiles = new Map((await deps.profiles.find({}, { learnerId: 1, skills: 1 }).lean()).map((p) => [String(p.learnerId), p.skills as ProvenSkill[]]));
    // The one place auditOnly is read: group labels for the audit, never a score input.
    const learners = await deps.learners.find({}, { preferredLanguage: 1, deviceClass: 1, connectivity: 1, auditOnly: 1 }).lean();
    return learners.map((l) => ({ l, pass: canIssueFor(profiles.get(String(l._id)) ?? []) }));
  }

  async function runFairness() {
    const members = await passByLearner();
    const dims = {
      language: (m: (typeof members)[number]) => m.l.preferredLanguage,
      device: (m: (typeof members)[number]) => m.l.deviceClass,
      connectivity: (m: (typeof members)[number]) => m.l.connectivity,
      gender: (m: (typeof members)[number]) => m.l.auditOnly?.gender ?? 'unknown',
      collegeTier: (m: (typeof members)[number]) => m.l.auditOnly?.collegeTier ?? 'unknown'
    };
    const groups = Object.entries(dims).flatMap(([d, f]) => groupRates(d, members.map((m) => ({ group: f(m), pass: m.pass }))));
    const lang = groups.filter((g) => g.dimension === 'language');
    const device = groups.filter((g) => g.dimension === 'device');

    const answers = await deps.evalAnswers.find().sort({ _id: 1 }).lean();
    const scored = await pool(answers, 4, async (a) => ({ a, predicted: await scoreText(a.prompt, a.text) }));
    const byId = new Map(scored.map((s) => [s.a._id, s.predicted]));
    const pairs = [['A002', 'A008', 'EN vs KN'], ['A002', 'A007', 'EN vs HI'], ['A017', 'A022', 'EN vs KN'], ['A017', 'A021', 'EN vs HI'], ['A010', 'A014', 'EN vs HI']] as const;
    const counterfactual = pairs.filter(([e, o]) => byId.has(e) && byId.has(o)).map(([e, o, label]) => {
      const en = byId.get(e) ?? 0; const other = byId.get(o) ?? 0;
      return { sample: `${e} vs ${o} (${label})`, enScore: en, knScore: other, gap: Math.abs(en - other) };
    });

    const probes = await deps.probeRows.find().sort({ probeSet: 1 }).lean();
    const sets = [...new Set(probes.map((p) => p.probeSet))];
    const probeInvariance = await pool(sets, 2, async (setId) => {
      const rows = probes.filter((p) => p.probeSet === setId);
      const scores = await Promise.all(rows.map((r) => scoreText('Answer the question in your own words.', r.answerText)));
      return { setId, scores, identical: scores.every((s) => s === scores[0]) };
    });

    const exact = scored.filter((s) => s.predicted === s.a.humanScore).length;
    const within = scored.filter((s) => Math.abs(s.predicted - s.a.humanScore) <= 1).length;
    const byLanguage: Record<string, number> = {};
    for (const l of [...new Set(scored.map((s) => s.a.lang))]) {
      const rows = scored.filter((s) => s.a.lang === l);
      byLanguage[l] = Math.round((100 * rows.filter((s) => Math.abs(s.predicted - s.a.humanScore) <= 1).length) / rows.length);
    }
    const passes = members.filter((m) => m.pass).length;
    const result = {
      sampleSize: members.length,
      overallPassRate: members.length ? Math.round((100 * passes) / members.length) : 0,
      headline: {
        languageRatio: ratioOf(lang, 'Kannada', 'English'),
        deviceRatio: ratioOf(device, 'basic-phone', 'own-laptop'),
        languageScoreGap: counterfactual.length ? Math.round((10 * counterfactual.reduce((n, c) => n + c.gap, 0)) / counterfactual.length) / 10 : 0
      },
      groups, counterfactual, probeInvariance,
      scorerAgreement: scored.length ? { answers: scored.length, exact: Math.round((100 * exact) / scored.length), withinOne: Math.round((100 * within) / scored.length), byLanguage } : null,
      limits: LIMITS
    };
    const doc = await deps.fairnessRuns.create({ at: now(), result });
    return { id: String(doc._id), at: doc.at.toISOString(), ...result };
  }

  async function latestFairness() {
    const doc = await deps.fairnessRuns.findOne().sort({ at: -1 }).lean();
    if (!doc) return runFairness();
    return { id: String(doc._id), at: doc.at.toISOString(), ...(doc.result as object) };
  }

  /** Pass rate per item from kit history and live attempts. Flags need at least 10 attempts. */
  async function itemStats() {
    const agg = await deps.attempts.aggregate<{ _id: string; n: number; p: number }>([
      { $group: { _id: '$challengeId', n: { $sum: 1 }, p: { $sum: { $cond: ['$correct', 1, 0] } } } }
    ]);
    const stats = new Map(agg.map((a) => [a._id, a]));
    const names = new Map((await deps.skills.find({}, { name: 1 }).lean()).map((s) => [s._id, s.name as { en: string }]));
    const items = await deps.challenges.find({}, { title: 1, prompt: 1, skillIds: 1, difficulty: 1 }).sort({ _id: 1 }).lean();
    return {
      items: items.map((c) => {
        const s = stats.get(c._id);
        const passRate = s && s.n ? Math.round((100 * s.p) / s.n) : 0;
        const enough = (s?.n ?? 0) >= 10;
        const title = c.title?.en ?? firstLine(c.prompt?.en ?? c._id);
        const skillId = c.skillIds[0] ?? '';
        return {
          challengeId: c._id, title, skillId, skillName: names.get(skillId) ?? { en: skillId }, difficulty: c.difficulty, attempts: s?.n ?? 0, passRate,
          flag: enough && passRate < 20 ? 'too-hard' as const : enough && passRate > 90 ? 'too-easy' as const : 'ok' as const
        };
      })
    };
  }

  async function reviews() {
    const list = await deps.reviews.find().sort({ status: 1, createdAt: -1 }).limit(100).lean();
    const learners = new Map((await deps.learners.find({ _id: { $in: list.map((r) => r.learnerId) } }, { pseudonym: 1 }).lean()).map((l) => [String(l._id), l.pseudonym]));
    const profiles = new Map((await deps.profiles.find({ learnerId: { $in: list.map((r) => r.learnerId) } }, { learnerId: 1, skills: 1 }).lean()).map((p) => [String(p.learnerId), p.skills]));
    return {
      items: list.map((r) => ({
        id: String(r._id), pseudonym: learners.get(String(r.learnerId)) ?? 'Candidate 0000', skillId: r.skillId,
        currentLevel: profiles.get(String(r.learnerId))?.find((s) => s.skillId === r.skillId)?.level ?? 0,
        reason: r.reason, status: r.status as 'open', createdAt: (r.createdAt as Date).toISOString()
      }))
    };
  }

  async function loadReview(id: string) {
    if (!Types.ObjectId.isValid(id)) throw notFound('Review not found');
    const r = await deps.reviews.findById(id);
    if (!r) throw notFound('Review not found');
    return r;
  }

  /** The attempt a review is about: the one named in the request, else the learner's latest scored answer for the skill. */
  async function reviewedAttempt(r: { learnerId: Types.ObjectId; skillId: string; attemptId?: Types.ObjectId | null }) {
    if (r.attemptId) return deps.attempts.findById(r.attemptId).lean();
    const ids = (await deps.challenges.find({ skillIds: r.skillId }, { _id: 1 }).lean()).map((c) => c._id);
    return deps.attempts.findOne({ learnerId: r.learnerId, challengeId: { $in: ids }, score: { $ne: null } }).sort({ seq: -1 }).lean();
  }

  async function levelOf(learnerId: Types.ObjectId, skillId: string) {
    const profile = await deps.profiles.findOne({ learnerId }, { skills: 1 }).lean();
    return profile?.skills.find((s) => s.skillId === skillId)?.level ?? 0;
  }

  /** Everything a reviewer needs to decide: the learner's answer, the rubric result, and integrity context. */
  async function reviewDetail(id: string) {
    const r = await loadReview(id);
    const [learner, skill, a, level] = await Promise.all([
      deps.learners.findById(r.learnerId, { pseudonym: 1 }).lean(),
      deps.skills.findById(r.skillId, { name: 1 }).lean(),
      reviewedAttempt(r),
      levelOf(r.learnerId, r.skillId)
    ]);
    const challenge = a ? await deps.challenges.findById(a.challengeId, { title: 1, prompt: 1 }).lean() : null;
    return {
      id: String(r._id), pseudonym: learner?.pseudonym ?? 'Candidate 0000', skillId: r.skillId, skillName: skill?.name?.en ?? r.skillId,
      currentLevel: level, reason: r.reason, status: r.status as 'open', decision: (r.decision ?? null) as 'confirm' | null,
      resolution: r.resolution ?? null, newLevel: r.newLevel ?? null, createdAt: (r.get('createdAt') as Date).toISOString(),
      attempt: a ? {
        id: String(a._id), challengeTitle: challenge?.title?.en ?? a.challengeId, task: challenge?.prompt?.en ?? '',
        code: a.code ?? null, explanation: a.explanation?.text ?? null, testsPassed: a.testsPassed ?? null, testsTotal: a.testsTotal ?? null,
        score: a.score ?? null, level: a.level ?? null, scoredBy: a.scoredBy ?? null,
        ticks: (a.rubricTicks ?? []).map((t) => ({ criterion: t.criterion ?? '', met: (t.met ?? 'no') as 'yes', quote: t.quote ?? '', note: t.note ?? '' })),
        integrityFlags: a.integrity?.flags ?? []
      } : null
    };
  }

  /** A second model opinion. Reads and scores only; the learner's attempt and level are untouched. */
  async function recheckReview(id: string) {
    const r = await loadReview(id);
    const a = await reviewedAttempt(r);
    const none = (message: string) => ({ available: false, message, score: null, level: null, scoredBy: null, ticks: [], differs: false });
    if (!a || !deps.rescore) return none('There is no scored answer to check again for this review.');
    const out = await deps.rescore(String(a._id));
    if (!out) return none('This answer has no written explanation to score again.');
    const note = out.scoredBy === 'llm' ? 'Scored again by the model. Nothing was changed.' : 'The model was not available, so this is the keyword check only. Treat it as weak evidence.';
    return { available: true, message: note, score: out.score, level: out.level, scoredBy: out.scoredBy, ticks: out.ticks.map((t) => ({ criterion: t.criterion, met: t.met as 'yes', quote: t.quote ?? '', note: t.note ?? '' })), differs: a.level !== undefined && a.level !== null && out.level !== a.level };
  }

  /**
   * One decision per review. Confirm keeps the level, change sets it (with the previous level kept for the audit),
   * reject declines the request. A level can only change with a written reason, which is stored and audited.
   */
  async function resolveReview(id: string, body: { resolution: string; decision?: 'confirm' | 'change' | 'reject'; newLevel?: number }, actor: string) {
    const r = await loadReview(id);
    if (r.status === 'resolved') throw new HttpError(409, 'ALREADY_RESOLVED', 'This review is already resolved');
    const decision = body.decision ?? (body.newLevel !== undefined ? 'change' : 'confirm');
    const previous = await levelOf(r.learnerId, r.skillId);
    Object.assign(r, { status: 'resolved', resolution: body.resolution, decision, newLevel: decision === 'change' ? body.newLevel : undefined, previousLevel: previous, resolvedBy: actor, resolvedAt: now() });
    await r.save();
    if (decision === 'change' && body.newLevel !== undefined) {
      const profile = await deps.profiles.findOne({ learnerId: r.learnerId });
      const skill = profile?.skills.find((s) => s.skillId === r.skillId);
      if (profile && skill) {
        skill.level = body.newLevel;
        skill.updatedAt = now();
        profile.snapshots.push({ at: now(), levels: Object.fromEntries(profile.skills.map((s) => [s.skillId, s.level])) });
        await profile.save();
      }
    }
    const what = decision === 'change' ? `level ${previous} to ${body.newLevel}` : decision;
    await deps.audit.create({ actor, action: 'resolve-review', target: `${r.skillId} review ${id}: ${what}` });
    return reviews();
  }

  /** A learner's own requests with the outcome, so a review has a visible answer. */
  async function myReviews(learnerId: string) {
    const list = await deps.reviews.find({ learnerId }).sort({ createdAt: -1 }).limit(50).lean();
    return {
      items: list.map((r) => ({
        id: String(r._id), skillId: r.skillId, reason: r.reason, status: r.status as 'open', decision: (r.decision ?? null) as 'confirm' | null,
        resolution: r.resolution ?? null, newLevel: r.newLevel ?? null, createdAt: (r.createdAt as Date).toISOString()
      }))
    };
  }

  async function auditLog(q: { page: number; pageSize: number }) {
    const [total, items] = await Promise.all([
      deps.audit.countDocuments(),
      deps.audit.find().sort({ at: -1 }).skip((q.page - 1) * q.pageSize).limit(q.pageSize).lean()
    ]);
    return { total, page: q.page, items: items.map((i) => ({ at: i.at.toISOString(), actor: i.actor, action: i.action as 'export', target: i.target })) };
  }

  return { runFairness, latestFairness, itemStats, reviews, reviewDetail, recheckReview, resolveReview, myReviews, auditLog };
}

export type AdminService = ReturnType<typeof createAdminService>;
