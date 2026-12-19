import { createHash } from 'node:crypto';
import { Types } from 'mongoose';
import { LEVEL_LABELS, type AttemptResult } from 'shared';
import { notFound } from '../../lib/http.js';
import type { Attempt } from '../../models/Attempt.js';
import type { Challenge } from '../../models/Challenge.js';
import type { SkillProfile } from '../../models/SkillProfile.js';
import type { EvalCache, ReviewRequest } from '../../models/Support.js';
import { displayDifficulty } from '../adaptive/engine.js';
import { canonicalJson } from '../chain/hash.js';
import { evaluate, type EvaluateInput } from '../evaluator/evaluate.js';
import type { LlmClient } from '../evaluator/gemini.js';
import { score, type RubricTick } from '../scorer/scorer.js';

export interface ScoringDeps {
  attempts: typeof Attempt;
  challenges: typeof Challenge;
  profiles: typeof SkillProfile;
  evalCache: typeof EvalCache;
  reviews: typeof ReviewRequest;
  llm: LlmClient | null;
  now?: () => Date;
}

const LANGUAGE_NOTE = 'Language, grammar and accent were not scored. Only logic and evidence count.';

export interface SubmissionFacts {
  challenge: { _id: string; prompt?: { en?: string | null } | null; rubric?: { criterion?: string | null; description?: string | null }[] | null; skillIds: string[] };
  testsPassed: number;
  testsTotal: number;
  failedLabels: string[];
  explanation: string;
  code?: string;
  /** Display difficulty of every item in this run so far, with whether it was solved. */
  runItems: { difficulty: number; correct: boolean }[];
}

export function createScoringService(deps: ScoringDeps) {
  const now = deps.now ?? (() => new Date());

  /** Same task, criteria and explanation give the same ticks: a cache hit, never a second model call. */
  async function evaluateCached(input: EvaluateInput) {
    const key = createHash('sha256').update(canonicalJson({ t: input.task, c: input.criteria, e: input.explanation.trim() })).digest('hex');
    const hit = await deps.evalCache.findById(key).lean();
    if (hit) return { ticks: hit.ticks as RubricTick[], scoredBy: hit.scoredBy as 'llm' | 'keyword-fallback' };
    const out = await evaluate(input, deps.llm);
    // Upsert, not create: two identical answers scored at the same moment (the fairness probe
    // sets do exactly that) would otherwise race on the same key.
    if (out.scoredBy === 'llm') {
      await deps.evalCache.updateOne({ _id: key }, { $setOnInsert: { ticks: out.ticks, scoredBy: out.scoredBy, model: deps.llm?.name } }, { upsert: true });
    }
    return out;
  }

  /** Scores one submission. The result is stored on the hash-chained attempt by the caller. */
  async function scoreSubmission(f: SubmissionFacts) {
    const criteria = (f.challenge.rubric ?? []).map((r) => ({ criterion: r.criterion ?? '', description: r.description ?? '' }));
    const evalOut = criteria.length > 0
      ? await evaluateCached({ task: f.challenge.prompt?.en ?? '', criteria, explanation: f.explanation, code: f.code })
      : { ticks: [] as RubricTick[], scoredBy: 'keyword-fallback' as const };
    const solvedDifficulty = Math.max(0, ...f.runItems.filter((i) => i.correct).map((i) => i.difficulty));
    const attemptedDifficulty = Math.max(1, ...f.runItems.map((i) => i.difficulty));
    const s = score({ testsPassed: f.testsPassed, testsTotal: f.testsTotal, failedLabels: f.failedLabels, solvedDifficulty, attemptedDifficulty, rubric: evalOut.ticks });
    return { score: s.score, level: s.level, rubricTicks: evalOut.ticks, scoredBy: evalOut.scoredBy, solvedDifficulty, attemptedDifficulty };
  }

  /** A skill's level is the best of its evidence. Any change appends a growth snapshot. */
  async function recordEvidence(
    learnerId: Types.ObjectId, skillId: string,
    r: { level: number; score: number; attemptId: Types.ObjectId; source?: 'challenge-verified' | 'project-verified' }
  ) {
    const source = r.source ?? 'challenge-verified';
    const profile = (await deps.profiles.findOne({ learnerId })) ?? new deps.profiles({ learnerId, skills: [], snapshots: [] });
    const current = profile.skills.find((s) => s.skillId === skillId);
    const at = now();
    if (current && current.level >= r.level && current.score >= r.score) {
      current.evidence.push(r.attemptId);
    } else if (current) {
      // The source follows the evidence that raised the level, so the screen says where it came from.
      if (r.level > current.level) current.source = source;
      Object.assign(current, { level: Math.max(current.level, r.level), score: Math.max(current.score, r.score), updatedAt: at });
      current.evidence.push(r.attemptId);
    } else {
      profile.skills.push({ skillId, level: r.level, score: r.score, source, evidence: [r.attemptId], updatedAt: at });
    }
    const levels = Object.fromEntries(profile.skills.map((s) => [s.skillId, s.level]));
    const last = profile.snapshots.at(-1);
    if (!last || JSON.stringify(Object.fromEntries(last.levels ?? new Map())) !== JSON.stringify(levels)) profile.snapshots.push({ at, levels });
    await profile.save();
  }

  /** The why-this-level card for a skill: the result of its highest-scoring evidence. */
  async function why(learnerId: string, skillId: string) {
    const profile = await deps.profiles.findOne({ learnerId }, { skills: 1 }).lean();
    const entry = profile?.skills.find((s) => s.skillId === skillId);
    if (!entry || entry.evidence.length === 0) throw notFound('This skill has no evidence yet');
    const best = await deps.attempts.findOne({ _id: { $in: entry.evidence }, score: { $ne: null } }, { _id: 1 }).sort({ score: -1, seq: -1 }).lean();
    if (!best) throw notFound('This skill has no scored evidence yet');
    return buildResult(deps, learnerId, String(best._id));
  }

  async function createReview(learnerId: string, body: { skillId: string; attemptId?: string; reason: string }) {
    const r = await deps.reviews.create({ learnerId, ...body });
    return { id: String(r._id), skillId: r.skillId, status: r.status, createdAt: (r.get('createdAt') as Date).toISOString() };
  }

  /**
   * Scores a stored attempt again with the model, ignoring the cache, and changes nothing.
   * For a reviewer who wants a second opinion. Uses the numbers already stored on the attempt.
   */
  async function rescore(attemptId: string) {
    const a = await deps.attempts.findById(attemptId).lean();
    if (!a) return null;
    const challenge = await deps.challenges.findById(a.challengeId).lean();
    const criteria = (challenge?.rubric ?? []).map((r) => ({ criterion: r.criterion ?? '', description: r.description ?? '' }));
    const text = a.explanation?.text ?? '';
    if (criteria.length === 0 || text.trim() === '') return null;
    const out = await evaluate({ task: challenge?.prompt?.en ?? '', criteria, explanation: text, code: a.code ?? undefined }, deps.llm);
    const s = score({
      testsPassed: a.testsPassed ?? 0, testsTotal: a.testsTotal ?? 0, failedLabels: a.failedLabels ?? [],
      solvedDifficulty: a.solvedDifficulty ?? 0, attemptedDifficulty: a.attemptedDifficulty ?? 1, rubric: out.ticks
    });
    return { score: s.score, level: s.level, ticks: out.ticks, scoredBy: out.scoredBy };
  }

  return { scoreSubmission, recordEvidence, evaluateCached, rescore, why, createReview };
}

/** Builds the M3 card from a stored attempt. Recomputed from stored inputs, so it never drifts. */
export async function buildResult(
  deps: Pick<ScoringDeps, 'attempts' | 'challenges'>,
  learnerId: string,
  attemptId: string
): Promise<AttemptResult> {
  if (!Types.ObjectId.isValid(attemptId)) throw notFound('Attempt not found');
  const a = await deps.attempts.findOne({ _id: attemptId, learnerId, source: { $in: ['live', 'offline-sync'] } }).lean();
  if (!a || a.score === undefined || a.score === null) throw notFound('No scored attempt with this id');
  const c = await deps.challenges.findById(a.challengeId, { topic: 1, skillIds: 1, irtB: 1 }).lean();
  const ticks = (a.rubricTicks ?? []) as RubricTick[];
  const s = score({
    testsPassed: a.testsPassed ?? 0, testsTotal: a.testsTotal ?? 0, failedLabels: a.failedLabels ?? [],
    solvedDifficulty: a.solvedDifficulty ?? 0, attemptedDifficulty: a.attemptedDifficulty ?? displayDifficulty(c?.irtB ?? 0), rubric: ticks
  });
  return {
    attemptId,
    skillId: c?.skillIds[0] ?? '',
    topic: c?.topic ?? '',
    verified: true,
    score: a.score,
    level: a.level ?? s.level,
    levelLabel: LEVEL_LABELS[a.level ?? s.level] ?? 'None',
    components: s.components,
    rubric: ticks.map((t) => ({ criterion: t.criterion, met: t.met, quote: t.quote ?? null, note: t.note ?? '' })),
    failedLabels: a.failedLabels ?? [],
    languageNote: LANGUAGE_NOTE,
    scoredBy: (a.scoredBy as AttemptResult['scoredBy']) ?? 'keyword-fallback'
  };
}

export type ScoringService = ReturnType<typeof createScoringService>;
