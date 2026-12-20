import { Types } from 'mongoose';
import type { LearningCheck as CheckView, LearningTopic as TopicView, TopicStatus } from 'shared';
import { HttpError, notFound } from '../../lib/http.js';
import type { LearningCheck, LearningProgress, LearningTopic } from '../../models/Learning.js';
import type { EvaluateInput } from '../evaluator/evaluate.js';
import type { RubricTick } from '../scorer/scorer.js';
import { PRESSURE_CHECKS, type PressureCheck } from './bank.js';
import { deadlineFor, fillTopic, GENERATED_VARIANTS, hasPassed, isLate, pickCheck, RULES, stageScore, stageTask, startIndex, totalScore, wordCount } from './pressure.js';

export interface LearningDeps {
  topics: typeof LearningTopic;
  progress: typeof LearningProgress;
  checks: typeof LearningCheck;
  evaluate: (input: EvaluateInput) => Promise<{ ticks: RubricTick[]; scoredBy?: string }>;
  /** Writes a scene for a topic with the model. Null means use the written bank. */
  generate?: (topic: { slug: string; title: string; category: string; categoryOrder: number }, variant: number) => Promise<PressureCheck | null>;
  now?: () => Date;
}

type TopicDoc = { slug: string; title: string; category: string; categorySlug: string; categoryOrder: number; categoryNote?: string | null; searchQuery: string; videos?: unknown[] };
type ProgressDoc = { status: 'studying' | 'completed'; openedAt: Date; readyAt: Date; completedAt?: Date | null; bestScore?: number | null; attempts: number; failedChecks: number; lastFailedAt?: Date | null };
type CheckDoc = {
  _id: Types.ObjectId; learnerId: Types.ObjectId; topicSlug: string; checkKey: string; def?: PressureCheck | null; source?: 'ai' | 'bank'; state: 'stage1' | 'stage2' | 'passed' | 'failed';
  stageStartedAt: Date; deadline: Date; answers: { stage: number; text: string; inTime: boolean; score: number; ticks: { criterion?: string | null; met?: string | null; note?: string | null }[] }[];
};

const iso = (d?: Date | null) => (d ? d.toISOString() : null);
const byKey = new Map(PRESSURE_CHECKS.map((c) => [c.id, c]));

/**
 * Learning library plus the timed checks that decide completion. A topic is completed only
 * after the learner opened it, waited the study time, and passed a written two-stage check.
 * Completing a topic does not change a skill level: levels still come from challenges.
 */
export function createLearningService(deps: LearningDeps) {
  const now = deps.now ?? (() => new Date());

  function statusOf(p: ProgressDoc | undefined): TopicStatus {
    if (!p) return 'new';
    if (p.status === 'completed') return 'completed';
    return now() >= p.readyAt ? 'ready' : 'studying';
  }

  function topicView(t: TopicDoc, p?: ProgressDoc): TopicView {
    return {
      slug: t.slug, title: t.title, categorySlug: t.categorySlug, category: t.category, searchQuery: t.searchQuery, videoCount: t.videos?.length ?? 0,
      status: statusOf(p), openedAt: iso(p?.openedAt), readyAt: iso(p?.readyAt), completedAt: iso(p?.completedAt),
      bestScore: p?.bestScore ?? null, attempts: p?.attempts ?? 0
    };
  }

  async function progressMap(learnerId: string) {
    const rows = await deps.progress.find({ learnerId }).lean();
    return new Map(rows.map((r) => [r.topicSlug, r as unknown as ProgressDoc]));
  }

  async function categories(learnerId: string) {
    const [topics, prog] = await Promise.all([
      deps.topics.find({}, { slug: 1, category: 1, categorySlug: 1, categoryOrder: 1, categoryNote: 1 }).sort({ categoryOrder: 1 }).lean(),
      progressMap(learnerId)
    ]);
    const by = new Map<string, { slug: string; name: string; note: string; topics: number; completed: number }>();
    let completed = 0;
    let studying = 0;
    for (const t of topics) {
      const c = by.get(t.categorySlug) ?? { slug: t.categorySlug, name: t.category, note: t.categoryNote ?? '', topics: 0, completed: 0 };
      c.topics += 1;
      const p = prog.get(t.slug);
      if (p?.status === 'completed') { c.completed += 1; completed += 1; } else if (p) studying += 1;
      by.set(t.categorySlug, c);
    }
    return { categories: [...by.values()], totals: { topics: topics.length, completed, studying } };
  }

  async function topics(learnerId: string, q: { category?: string; q?: string }) {
    const filter: Record<string, unknown> = {};
    if (q.category) filter.categorySlug = q.category;
    if (q.q) filter.title = new RegExp(q.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const [rows, prog] = await Promise.all([deps.topics.find(filter).sort({ categoryOrder: 1, order: 1 }).limit(500).lean(), progressMap(learnerId)]);
    return { items: rows.map((t) => topicView(t as unknown as TopicDoc, prog.get(t.slug))) };
  }

  async function loadTopic(slug: string): Promise<TopicDoc> {
    const t = await deps.topics.findOne({ slug }).lean();
    if (!t) throw notFound('Topic not found');
    return t as unknown as TopicDoc;
  }

  async function topic(learnerId: string, slug: string) {
    const [t, p] = await Promise.all([loadTopic(slug), deps.progress.findOne({ learnerId, topicSlug: slug }).lean()]);
    return topicView(t, (p ?? undefined) as ProgressDoc | undefined);
  }

  /** The learner starts studying. The check unlocks after the study time, so it cannot be skipped. */
  async function open(learnerId: string, slug: string) {
    const t = await loadTopic(slug);
    const openedAt = now();
    const readyAt = new Date(openedAt.getTime() + RULES.minStudySeconds * 1000);
    await deps.progress.updateOne({ learnerId, topicSlug: slug }, { $setOnInsert: { openedAt, readyAt, status: 'studying', attempts: 0, failedChecks: 0 } }, { upsert: true });
    return topicView(t, ((await deps.progress.findOne({ learnerId, topicSlug: slug }).lean()) ?? undefined) as ProgressDoc | undefined);
  }

  function checkView(c: CheckDoc, t: TopicDoc, bank: PressureCheck): CheckView {
    const finished = c.state === 'passed' || c.state === 'failed';
    const stage: 1 | 2 = c.state === 'stage2' || (finished && c.answers.length >= 2) ? 2 : 1;
    return {
      id: String(c._id), topicSlug: c.topicSlug, topicTitle: t.title, kind: bank.kind, source: c.source ?? 'bank', state: c.state, stage,
      prompt: fillTopic(bank.prompt, t.title), twist: stage === 2 ? bank.twist : null,
      seconds: bank.seconds[stage - 1] as number, deadline: c.deadline.toISOString(), minWords: RULES.minWords
    };
  }

  function bankFor(c: CheckDoc): PressureCheck {
    const b = c.def ?? byKey.get(c.checkKey);
    if (!b) throw new HttpError(500, 'INTERNAL', 'Check definition is missing');
    return b;
  }

  async function recordFailure(learnerId: string, slug: string, at: Date) {
    await deps.progress.updateOne({ learnerId, topicSlug: slug }, { $inc: { failedChecks: 1 }, $set: { lastFailedAt: at } });
  }

  /** A check nobody answered in time is closed as failed the next time anyone looks at it. */
  async function expireIfLate(c: CheckDoc): Promise<CheckDoc> {
    if ((c.state !== 'stage1' && c.state !== 'stage2') || !isLate(now(), c.deadline)) return c;
    const claimed = await deps.checks.updateOne({ _id: c._id, state: c.state }, { $set: { state: 'failed', score: 0 } });
    if (claimed.modifiedCount === 1) await recordFailure(String(c.learnerId), c.topicSlug, now());
    return { ...c, state: 'failed' };
  }

  async function owned(learnerId: string, id: string): Promise<CheckDoc> {
    if (!Types.ObjectId.isValid(id)) throw notFound('Check not found');
    const c = await deps.checks.findOne({ _id: id, learnerId }).lean();
    if (!c) throw notFound('Check not found');
    return expireIfLate(c as unknown as CheckDoc);
  }

  async function startCheck(learnerId: string, slug: string) {
    const t = await loadTopic(slug);
    const p = (await deps.progress.findOne({ learnerId, topicSlug: slug }).lean()) as ProgressDoc | null;
    if (!p) throw new HttpError(409, 'STUDY_FIRST', 'Open the topic and study it before the check', { secondsLeft: RULES.minStudySeconds });
    if (p.status === 'completed') throw new HttpError(409, 'ALREADY_COMPLETED', 'This topic is already completed');
    const t0 = now();
    if (t0 < p.readyAt) {
      throw new HttpError(409, 'STUDY_FIRST', 'Keep studying; the check unlocks shortly', { secondsLeft: Math.ceil((p.readyAt.getTime() - t0.getTime()) / 1000) });
    }
    const open = await deps.checks.findOne({ learnerId, topicSlug: slug, state: { $in: ['stage1', 'stage2'] } }).sort({ createdAt: -1 }).lean();
    if (open) {
      const live = await expireIfLate(open as unknown as CheckDoc);
      if (live.state === 'stage1' || live.state === 'stage2') return checkView(live, t, bankFor(live));
    }
    const fresh = (await deps.progress.findOne({ learnerId, topicSlug: slug }).lean()) as ProgressDoc;
    if (fresh.lastFailedAt) {
      const left = Math.ceil((fresh.lastFailedAt.getTime() + RULES.cooldownSeconds * 1000 - now().getTime()) / 1000);
      if (left > 0) throw new HttpError(409, 'COOLDOWN', 'Review the topic before the next check', { secondsLeft: left });
    }
    // Ask the model for a scene on this topic; the cache keeps it the same for the same topic and variant.
    const variant = (startIndex(learnerId, slug) + fresh.failedChecks) % GENERATED_VARIANTS;
    const written = deps.generate ? await deps.generate({ slug, title: t.title, category: t.category, categoryOrder: t.categoryOrder }, variant) : null;
    const bank = written ?? pickCheck(t.categoryOrder, learnerId, slug, fresh.failedChecks);
    if (!bank) throw new HttpError(409, 'NO_CHECK', 'No check is written for this topic yet');
    const startedAt = now();
    const doc = await deps.checks.create({
      learnerId, topicSlug: slug, checkKey: bank.id, def: bank, source: written ? 'ai' : 'bank', state: 'stage1', stageStartedAt: startedAt, deadline: deadlineFor(startedAt, bank.seconds[0])
    });
    await deps.progress.updateOne({ learnerId, topicSlug: slug }, { $inc: { attempts: 1 } });
    return checkView(doc.toObject() as unknown as CheckDoc, t, bank);
  }

  async function get(learnerId: string, id: string) {
    const c = await owned(learnerId, id);
    return checkView(c, await loadTopic(c.topicSlug), bankFor(c));
  }

  const noTicks = (criteria: { criterion: string }[], note: string) => criteria.map((c) => ({ criterion: c.criterion, met: 'no' as const, note }));
  const plainTicks = (ticks: RubricTick[]) => ticks.map((t) => ({ criterion: t.criterion, met: t.met, note: t.note ?? '' }));

  async function answer(learnerId: string, id: string, body: { stage: 1 | 2; text: string }) {
    const c = await owned(learnerId, id);
    const t = await loadTopic(c.topicSlug);
    const bank = bankFor(c);
    const current = c.state === 'stage1' ? 1 : c.state === 'stage2' ? 2 : 0;
    if (current === 0) {
      // Closed by the clock with an answer still owed: say so, rather than "finished".
      if (c.state === 'failed' && c.answers.length < 2 && isLate(now(), c.deadline)) return finishLate(c, t, bank);
      throw new HttpError(409, 'ALREADY_ANSWERED', 'This check is finished');
    }
    if (body.stage !== current) throw new HttpError(409, 'WRONG_STAGE', `This check is waiting for stage ${current}`);
    if (isLate(now(), c.deadline)) return finishLate(c, t, bank);
    if (wordCount(body.text) < RULES.minWords) {
      throw new HttpError(422, 'TOO_SHORT', `Write at least ${RULES.minWords} words: say what you would do and why`, { minWords: RULES.minWords });
    }

    const criteria = current === 1 ? bank.stage1 : bank.stage2;
    const out = await deps.evaluate({ task: stageTask(bank, current, t.title), criteria, explanation: body.text });
    const score = stageScore(out.ticks);
    const answeredAt = now();
    const entry = { stage: current, text: body.text, inTime: true, score: Math.round(score * 100), ticks: plainTicks(out.ticks), answeredAt };

    if (current === 1) {
      const startedAt = answeredAt;
      const moved = await deps.checks.updateOne(
        { _id: c._id, state: 'stage1' },
        { $set: { state: 'stage2', stageStartedAt: startedAt, deadline: deadlineFor(startedAt, bank.seconds[1]) }, $push: { answers: entry } }
      );
      if (moved.modifiedCount !== 1) throw new HttpError(409, 'ALREADY_ANSWERED', 'Stage 1 was already answered');
      const next = { ...c, state: 'stage2' as const, stageStartedAt: startedAt, deadline: deadlineFor(startedAt, bank.seconds[1]), answers: [entry] };
      return { next: checkView(next, t, bank), result: null };
    }

    const first = c.answers.find((a) => a.stage === 1);
    const s1 = (first?.score ?? 0) / 100;
    const total = totalScore(s1, score);
    const passed = hasPassed(total, [first?.inTime ?? false, true]);
    const done = await deps.checks.updateOne(
      { _id: c._id, state: 'stage2' },
      { $set: { state: passed ? 'passed' : 'failed', score: total, scoredBy: out.scoredBy ?? null }, $push: { answers: entry } }
    );
    if (done.modifiedCount !== 1) throw new HttpError(409, 'ALREADY_ANSWERED', 'Stage 2 was already answered');
    if (passed) {
      await deps.progress.updateOne({ learnerId, topicSlug: c.topicSlug }, { $set: { status: 'completed', completedAt: answeredAt }, $max: { bestScore: total } });
    } else {
      await deps.progress.updateOne({ learnerId, topicSlug: c.topicSlug }, { $inc: { failedChecks: 1 }, $set: { lastFailedAt: answeredAt }, $max: { bestScore: total } });
    }
    const stages = [
      { stage: 1 as const, inTime: first?.inTime ?? false, score: first?.score ?? 0, ticks: (first?.ticks ?? []).map((k) => ({ criterion: k.criterion ?? '', met: (k.met ?? 'no') as 'yes' | 'partial' | 'no', note: k.note ?? '' })) },
      { stage: 2 as const, inTime: true, score: entry.score, ticks: entry.ticks }
    ];
    const message = passed
      ? 'Topic completed. Your answers showed how you would use it under pressure.'
      : `Not yet: ${total} out of 100, and ${Math.round(RULES.passShare * 100)} is needed. Review the topic, wait ${Math.round(RULES.cooldownSeconds / 60)} minutes, and the next check will be a different scene.`;
    return { next: null, result: { passed, score: total, stages, message, topic: await topic(learnerId, c.topicSlug) } };
  }

  /** An answer that missed its deadline ends the check. Nothing is lost except the attempt. */
  async function finishLate(c: CheckDoc, t: TopicDoc, bank: PressureCheck) {
    const stage = c.answers.length >= 1 ? 2 : 1;
    const criteria = stage === 1 ? bank.stage1 : bank.stage2;
    const first = c.answers.find((a) => a.stage === 1);
    const stages = [
      ...(first ? [{ stage: 1 as const, inTime: first.inTime, score: first.score, ticks: first.ticks.map((k) => ({ criterion: k.criterion ?? '', met: (k.met ?? 'no') as 'yes' | 'partial' | 'no', note: k.note ?? '' })) }] : []),
      { stage, inTime: false, score: 0, ticks: noTicks(criteria, 'The answer arrived after the time limit') }
    ];
    await expireIfLate(c);
    return {
      next: null,
      result: {
        passed: false, score: 0, stages,
        message: `Time ran out before this answer arrived. Review ${t.title}, wait ${Math.round(RULES.cooldownSeconds / 60)} minutes, and try a new check.`,
        topic: await topic(String(c.learnerId), c.topicSlug)
      }
    };
  }

  async function progress(learnerId: string) {
    const [total, done, studying, recent] = await Promise.all([
      deps.topics.countDocuments({}),
      deps.progress.countDocuments({ learnerId, status: 'completed' }),
      deps.progress.countDocuments({ learnerId, status: 'studying' }),
      deps.progress.find({ learnerId, status: 'completed' }).sort({ completedAt: -1 }).limit(5).lean()
    ]);
    const titles = new Map((await deps.topics.find({ slug: { $in: recent.map((r) => r.topicSlug) } }, { slug: 1, title: 1 }).lean()).map((t) => [t.slug, t.title]));
    return {
      completed: done, studying, total, percent: total === 0 ? 0 : Math.round((100 * done) / total),
      recent: recent.map((r) => ({ slug: r.topicSlug, title: titles.get(r.topicSlug) ?? r.topicSlug, completedAt: (r.completedAt as Date).toISOString(), score: r.bestScore ?? 0 }))
    };
  }

  return { categories, topics, topic, open, startCheck, get, answer, progress };
}

export type LearningService = ReturnType<typeof createLearningService>;
