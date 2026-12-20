import { randomInt } from 'node:crypto';
import { Types } from 'mongoose';
import type { ChallengeItem, IntegritySignals, SignedReport, SyncBody } from 'shared';
import { badRequest, HttpError, notFound, firstLine } from '../../lib/http.js';
import type { Assessment } from '../../models/Assessment.js';
import type { Attempt } from '../../models/Attempt.js';
import type { Challenge } from '../../models/Challenge.js';
import type { Learner } from '../../models/Learner.js';
import type { Role } from '../../models/Role.js';
import type { SkillProfile } from '../../models/SkillProfile.js';
import { displayDifficulty, MAX_ITEMS, PASS_RATIO, pickNext, shouldStop, updateTheta, warmStart } from '../adaptive/engine.js';
import { computeFlags } from '../integrity/flags.js';
import { signPack, readPack, PACK_TTL_MS } from '../auth/token.js';
import { appendAttempt } from '../chain/append.js';
import type { HiddenTest, RunOutcome, RunRequest } from '../runner/runner.js';
import type { SpotCheckService } from '../spotcheck/spotCheckService.js';
import { applyVariant, seedFor } from './variants.js';
import type { IntegrityService } from '../integrity/integrityService.js';
import type { ScoringService } from '../scoring/scoringService.js';

export interface AssessmentDeps {
  assessments: typeof Assessment;
  attempts: typeof Attempt;
  challenges: typeof Challenge;
  learners: typeof Learner;
  roles: typeof Role;
  profiles: typeof SkillProfile;
  jwtSecret: string;
  runCode: (req: RunRequest) => Promise<RunOutcome>;
  scoring: ScoringService;
  integrity: IntegrityService;
  spotChecks: SpotCheckService;
  now?: () => Date;
}

const MAX_PRACTICE_RUNS = 20;
const GRADED_TYPES = ['code', 'mcq', 'predict-output'];
const PACK_SIZE = 3;
/** How many earlier challenges on a skill count as recent when picking questions. */
const RECENT_ASSESSMENTS = 3;

/** A device clock can drift; a finish time further ahead than this is refused. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;

type ChallengeLean = Awaited<ReturnType<typeof loadItems>>[number];
type SubmitInput = { code?: string; answer?: string; explanation?: unknown; signals?: IntegritySignals; deviceReport?: SignedReport };

async function loadItems(challenges: typeof Challenge, skillId: string) {
  return challenges.find({ skillIds: skillId, type: { $in: GRADED_TYPES } }).lean();
}

/** The client view of an item: prompt and starter code, never tests, harness or answer key. */
function toClientItem(c: ChallengeLean, ids: { attemptId: string; assessmentId: string }, index: number, untimed: boolean): ChallengeItem {
  return {
    ...ids,
    challengeId: c._id,
    index,
    total: MAX_ITEMS,
    difficulty: displayDifficulty(c.irtB),
    type: c.type as ChallengeItem['type'],
    skillId: c.skillIds[0] ?? '',
    topic: c.topic ?? c.skillIds[0] ?? '',
    title: c.title?.en ? { en: c.title.en, kn: c.title.kn ?? undefined } : { en: firstLine(c.prompt?.en ?? '') },
    prompt: { en: c.prompt?.en ?? '', kn: c.prompt?.kn ?? undefined },
    starterCode: c.starterCode ?? null,
    fileName: c.fileName ?? null,
    options: null,
    untimed
  };
}

/** Mongoose types lean subdocuments loosely; the seed and schema guarantee this shape. */
function testsOf(c: { hiddenTests?: unknown }): HiddenTest[] {
  return (c.hiddenTests ?? []) as HiddenTest[];
}

function normalise(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function createAssessmentService(deps: AssessmentDeps) {
  const now = deps.now ?? (() => new Date());
  /** The item as this learner sees it: the base task or one of its variants, fixed per learner. */
  const view = <T extends ChallengeLean>(learnerId: string | Types.ObjectId, c: T) => applyVariant(c, seedFor(String(learnerId), c._id));

  /** Earlier kit-history and live answers to this skill's items, oldest first. */
  async function priorAbility(learnerId: Types.ObjectId, items: ChallengeLean[]) {
    const byId = new Map(items.map((i) => [i._id, i.irtB]));
    const past = await deps.attempts.find({ learnerId, challengeId: { $in: [...byId.keys()] } }, { challengeId: 1, correct: 1 }).sort({ seq: 1 }).lean();
    return warmStart(past.map((a) => ({ b: byId.get(a.challengeId) ?? 0, correct: a.correct })));
  }

  /** Questions from the learner's last few challenges on this skill, so a new one starts somewhere else. */
  async function recentItems(learnerId: Types.ObjectId, skillId: string, exceptId?: Types.ObjectId): Promise<Set<string>> {
    const past = await deps.assessments.find({ learnerId, skillId, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }, { items: 1 }).sort({ createdAt: -1 }).limit(RECENT_ASSESSMENTS).lean();
    return new Set(past.flatMap((a) => a.items.map((i) => i.challengeId)));
  }

  async function start(learnerId: string, input: { skillId: string; untimed?: boolean }) {
    const lid = new Types.ObjectId(learnerId);
    const items = await loadItems(deps.challenges, input.skillId);
    if (items.length === 0) throw badRequest(`No challenges for skill ${input.skillId} yet`);
    await deps.assessments.updateMany({ learnerId: lid, skillId: input.skillId, status: 'active' }, { $set: { status: 'done' } });

    const [theta, recent] = await Promise.all([priorAbility(lid, items), recentItems(lid, input.skillId)]);
    const first = pickNext(items, new Set(), theta, { recent });
    if (!first) throw badRequest('No challenge available');
    const a = await deps.assessments.create({
      learnerId: lid, skillId: input.skillId, untimed: Boolean(input.untimed), thetaTrail: [theta],
      items: [{ challengeId: first._id, servedAt: now() }]
    });
    const entry = a.items[0];
    if (!entry) throw new Error('Assessment created without an item');
    return { assessmentId: a.id as string, item: toClientItem(view(lid, first), { attemptId: entry.id as string, assessmentId: a.id as string }, 1, a.untimed) };
  }

  async function findByAttempt(learnerId: string, attemptId: string) {
    if (!Types.ObjectId.isValid(attemptId)) throw notFound('Attempt not found');
    const a = await deps.assessments.findOne({ learnerId, 'items._id': attemptId });
    const entry = a?.items.id(attemptId);
    if (!a || !entry) throw notFound('Attempt not found');
    const base = await deps.challenges.findById(entry.challengeId).lean();
    if (!base) throw notFound('Challenge not found');
    return { a, entry, challenge: view(learnerId, base) };
  }

  async function next(learnerId: string, assessmentId: string) {
    if (!Types.ObjectId.isValid(assessmentId)) throw notFound('Assessment not found');
    const a = await deps.assessments.findOne({ _id: assessmentId, learnerId });
    if (!a) throw notFound('Assessment not found');
    const ids = (e: { id: string }) => ({ attemptId: e.id, assessmentId: a.id as string });
    const open = a.items.find((i) => !i.submittedAt);
    if (open) {
      const c = await deps.challenges.findById(open.challengeId).lean();
      if (!c) throw notFound('Challenge not found');
      return { done: false, item: toClientItem(view(learnerId, c), ids(open as unknown as { id: string }), a.items.length, a.untimed) };
    }
    if (a.status === 'done' || shouldStop(a.thetaTrail)) {
      if (a.status !== 'done') await deps.assessments.updateOne({ _id: a._id }, { $set: { status: 'done' } });
      return { done: true, item: null };
    }
    const items = await loadItems(deps.challenges, a.skillId);
    const recent = await recentItems(a.learnerId, a.skillId, a._id);
    const c = pickNext(items, new Set(a.items.map((i) => i.challengeId)), a.thetaTrail.at(-1) ?? 0, { recent });
    if (!c) {
      await deps.assessments.updateOne({ _id: a._id }, { $set: { status: 'done' } });
      return { done: true, item: null };
    }
    a.items.push({ challengeId: c._id, servedAt: now() });
    await a.save();
    const entry = a.items[a.items.length - 1] as unknown as { id: string };
    return { done: false, item: toClientItem(view(learnerId, c), ids(entry), a.items.length, a.untimed) };
  }

  /** Practice run: counts only. Failed labels stay hidden until the result screen. */
  async function run(learnerId: string, attemptId: string, code: string) {
    const { a, entry, challenge } = await findByAttempt(learnerId, attemptId);
    if (challenge.type !== 'code' || !challenge.hiddenTests) throw badRequest('Only code challenges can be run');
    if (entry.submittedAt) throw new HttpError(409, 'ALREADY_SUBMITTED', 'This challenge is already submitted');
    if ((entry.practiceRuns ?? 0) >= MAX_PRACTICE_RUNS) throw new HttpError(429, 'RUN_LIMIT', 'Practice run limit reached for this challenge');
    entry.practiceRuns = (entry.practiceRuns ?? 0) + 1;
    await a.save();
    const out = await deps.runCode({ code, harness: challenge.harness ?? '', entry: challenge.entry ?? '', tests: testsOf(challenge) });
    return { passed: out.passed, total: out.total, failed: out.total - out.passed };
  }

  async function grade(challenge: ChallengeLean & { hiddenTests?: RunRequest['tests'] | null; harness?: string | null; entry?: string | null; answerKey?: string | null }, input: SubmitInput) {
    if (challenge.type === 'code') {
      if (!input.code) throw badRequest('Send your code');
      const out = await deps.runCode({ code: input.code, harness: challenge.harness ?? '', entry: challenge.entry ?? '', tests: testsOf(challenge) });
      return { correct: out.total > 0 && out.passed / out.total >= PASS_RATIO, testsPassed: out.passed, testsTotal: out.total, failedLabels: out.failedLabels };
    }
    if (input.answer === undefined) throw badRequest('Send your answer');
    return { correct: normalise(input.answer) === normalise(challenge.answerKey ?? ''), testsPassed: undefined, testsTotal: undefined, failedLabels: undefined };
  }

  /** Display difficulty and outcome of every item in the run, counting the one being submitted. */
  async function runDifficulties(a: { items: { challengeId: string; correct?: boolean | null }[] }, currentId: string, currentCorrect: boolean) {
    const cs = await deps.challenges.find({ _id: { $in: a.items.map((i) => i.challengeId) } }, { irtB: 1 }).lean();
    const d = new Map(cs.map((c) => [c._id, displayDifficulty(c.irtB)]));
    return a.items
      .filter((i) => i.challengeId === currentId || i.correct !== undefined && i.correct !== null)
      .map((i) => ({ difficulty: d.get(i.challengeId) ?? 1, correct: i.challengeId === currentId ? currentCorrect : Boolean(i.correct) }));
  }

  /** Graded submit: runs the tests, moves theta, and appends a hash-chained attempt. */
  async function submit(learnerId: string, attemptId: string, input: SubmitInput) {
    const { a, entry, challenge } = await findByAttempt(learnerId, attemptId);
    if (entry.submittedAt) throw new HttpError(409, 'ALREADY_SUBMITTED', 'This challenge is already submitted');
    const g = await grade(challenge as never, input);
    const thetaBefore = a.thetaTrail.at(-1) ?? 0;
    const thetaAfter = updateTheta(thetaBefore, challenge.irtB, g.correct);
    const at = now();
    const scored = await deps.scoring.scoreSubmission({
      challenge: challenge as never,
      testsPassed: g.testsPassed ?? (g.correct ? 1 : 0), testsTotal: g.testsTotal ?? 1, failedLabels: g.failedLabels ?? [],
      explanation: (input.explanation as { text?: string } | undefined)?.text ?? '', code: input.code,
      runItems: await runDifficulties(a, challenge._id, g.correct)
    });

    const secondsTaken = Math.round((at.getTime() - entry.servedAt.getTime()) / 1000);
    const explanation = input.explanation as { text?: string; lang?: string } | undefined;
    const { codeFingerprint, ...integrity } = await deps.integrity.assess({
      learnerId: a.learnerId, attemptId, type: challenge.type, servedAt: entry.servedAt, submittedAt: at,
      secondsTaken, signals: input.signals, signedReport: input.deviceReport,
      challengeId: challenge._id, code: input.code, explanation: explanation?.text ? { text: explanation.text, lang: explanation.lang ?? 'en' } : undefined
    });
    const before = await deps.profiles.findOne({ learnerId: a.learnerId }, { skills: 1 }).lean();
    const previousLevel = before?.skills.find((s) => s.skillId === a.skillId)?.level ?? 0;
    await appendAttempt(deps.attempts, a.learnerId, {
      challengeId: challenge._id, source: 'live', correct: g.correct, integrity, codeFingerprint, variantIndex: challenge.variantIndex,
      secondsTaken,
      assessmentId: a._id, code: input.code, answer: input.answer, explanation: input.explanation, signals: input.signals,
      testsPassed: g.testsPassed, testsTotal: g.testsTotal, failedLabels: g.failedLabels,
      thetaBefore: Math.round(thetaBefore * 1000) / 1000, thetaAfter: Math.round(thetaAfter * 1000) / 1000,
      ...scored
    }, entry._id);
    await deps.scoring.recordEvidence(a.learnerId, a.skillId, { level: scored.level, score: scored.score, attemptId: entry._id });

    entry.submittedAt = at;
    entry.correct = g.correct;
    a.thetaTrail.push(thetaAfter);
    if (shouldStop(a.thetaTrail)) a.status = 'done';
    await a.save();
    await deps.challenges.updateOne({ _id: challenge._id }, { $inc: { 'stats.attempts': 1, 'stats.passes': g.correct ? 1 : 0 } });
    const spotCheckId = await deps.spotChecks.maybeCreate({
      learnerId: a.learnerId, attemptId: entry._id, skillId: a.skillId, challengeId: challenge._id, type: challenge.type,
      correct: g.correct, code: input.code, level: scored.level, previousLevel, flagged: integrity.flags.length > 0
    });
    return { attemptId, resultReady: true, hasNext: a.status !== 'done', correct: g.correct, testsPassed: g.testsPassed ?? null, testsTotal: g.testsTotal ?? null, ...(spotCheckId && { spotCheckId }) };
  }

  /**
   * Up to three items for the skills furthest below the target role's minimum levels, for use without a
   * connection. Tests and answer keys stay on the server: answers are graded when they are synced.
   */
  async function offlinePack(learnerId: string) {
    const learner = await deps.learners.findById(learnerId, { targetRoleId: 1 }).lean();
    const role = learner ? await deps.roles.findById(learner.targetRoleId).lean() : null;
    if (!role) throw notFound('Target role not found');
    const profile = await deps.profiles.findOne({ learnerId }).lean();
    const level = new Map((profile?.skills ?? []).map((s) => [s.skillId, s.level]));
    const gaps = role.required
      .map((r) => ({ skillId: r.skillId, gap: r.minLevel - (level.get(r.skillId) ?? 0) }))
      .filter((g) => g.gap > 0)
      .sort((a, b) => b.gap - a.gap);

    const picked: { item: ChallengeLean; seed: number }[] = [];
    for (const g of gaps) {
      if (picked.length === PACK_SIZE) break;
      const c = pickNext(await loadItems(deps.challenges, g.skillId), new Set(picked.map((p) => p.item._id)), (level.get(g.skillId) ?? 0) * 0.9 - 1.8);
      if (c) picked.push({ item: c, seed: randomInt(1, 1_000_000) });
    }

    const packToken = signPack(learnerId, picked.map((p) => ({ c: p.item._id, s: p.seed })), deps.jwtSecret);
    const placeholder = { attemptId: '', assessmentId: '' };
    return {
      packToken,
      expiresAt: new Date(now().getTime() + PACK_TTL_MS).toISOString(),
      items: picked.map((p, i) => {
        const { attemptId: _a, assessmentId: _b, ...item } = toClientItem(applyVariant(p.item, p.seed), placeholder, i + 1, true);
        return { ...item, total: picked.length, variantSeed: p.seed };
      })
    };
  }

  /** Grades and chains one offline answer. Throws a message the learner's device can show. */
  async function syncOne(learnerId: Types.ObjectId, a: SyncBody['attempts'][number]) {
    const pack = readPack(a.packToken, deps.jwtSecret);
    if (!pack || pack.sub !== String(learnerId)) throw badRequest('Pack token is not valid for this account');
    if (!pack.items.some((i) => i.c === a.challengeId && i.s === a.variantSeed)) throw badRequest('This item was not in the pack');
    const started = new Date(a.startedAt).getTime();
    const finished = new Date(a.finishedAt).getTime();
    if (finished < started) throw badRequest('Finish time is before the start time');
    if (finished > now().getTime() + CLOCK_SKEW_MS) throw badRequest('Finish time is in the future');
    if (finished > pack.exp * 1000) throw badRequest('Answered after the pack expired');

    const base = await deps.challenges.findById(a.challengeId).lean();
    if (!base) throw notFound('Challenge not found');
    const challenge = applyVariant(base, a.variantSeed);
    const g = await grade(challenge as never, a);
    const display = displayDifficulty(challenge.irtB);
    const scored = await deps.scoring.scoreSubmission({
      challenge: challenge as never,
      testsPassed: g.testsPassed ?? (g.correct ? 1 : 0), testsTotal: g.testsTotal ?? 1, failedLabels: g.failedLabels ?? [],
      explanation: a.explanation?.text ?? '', code: a.code,
      runItems: [{ difficulty: display, correct: g.correct }]
    });
    const saved = await appendAttempt(deps.attempts, learnerId, {
      challengeId: challenge._id, source: 'offline-sync', correct: g.correct, clientAttemptId: a.clientAttemptId,
      secondsTaken: Math.round((finished - started) / 1000),
      integrity: { tier: 'standard', flags: computeFlags({ type: challenge.type, secondsTaken: Math.round((finished - started) / 1000) }) }, variantIndex: challenge.variantIndex,
      code: a.code, answer: a.answer, explanation: a.explanation,
      testsPassed: g.testsPassed, testsTotal: g.testsTotal, failedLabels: g.failedLabels,
      ...scored
    });
    await deps.scoring.recordEvidence(learnerId, challenge.skillIds[0] ?? '', { level: scored.level, score: scored.score, attemptId: saved._id });
    await deps.challenges.updateOne({ _id: challenge._id }, { $inc: { 'stats.attempts': 1, 'stats.passes': g.correct ? 1 : 0 } });
    return String(saved._id);
  }

  /** Accepts offline answers. Repeating an upload is safe: a known clientAttemptId is reported as a duplicate. */
  async function sync(learnerId: string, body: SyncBody) {
    const lid = new Types.ObjectId(learnerId);
    const out = { accepted: [] as { clientAttemptId: string; attemptId: string }[], duplicates: [] as string[], rejected: [] as { clientAttemptId: string; reason: string }[] };
    for (const a of body.attempts) {
      if (await deps.attempts.exists({ learnerId: lid, clientAttemptId: a.clientAttemptId })) {
        out.duplicates.push(a.clientAttemptId);
        continue;
      }
      try {
        out.accepted.push({ clientAttemptId: a.clientAttemptId, attemptId: await syncOne(lid, a) });
      } catch (err) {
        if ((err as { code?: number }).code === 11000) out.duplicates.push(a.clientAttemptId);
        else out.rejected.push({ clientAttemptId: a.clientAttemptId, reason: err instanceof HttpError ? err.message : 'Could not grade this answer' });
      }
    }
    return out;
  }

  async function availableSkills() {
    const ids = await deps.challenges.distinct('skillIds', { type: { $in: GRADED_TYPES } });
    return { skillIds: (ids as string[]).sort() };
  }

  return { start, next, run, submit, offlinePack, sync, availableSkills };
}

export type AssessmentService = ReturnType<typeof createAssessmentService>;
