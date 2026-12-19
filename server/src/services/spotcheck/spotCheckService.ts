import { Types } from 'mongoose';
import type { ExplanationInput } from './types.js';
import { HttpError, notFound } from '../../lib/http.js';
import type { Attempt } from '../../models/Attempt.js';
import type { SpotCheck } from '../../models/SpotCheck.js';
import type { EvaluateInput } from '../evaluator/evaluate.js';
import type { RubricTick } from '../scorer/scorer.js';
import { excerptAround, pickLine, questionFor, shouldSpotCheck, SPOT_CRITERIA, spotCheckPassed } from './question.js';

export interface SpotCheckDeps {
  spotChecks: typeof SpotCheck;
  attempts: typeof Attempt;
  evaluate: (input: EvaluateInput) => Promise<{ ticks: RubricTick[] }>;
}

export interface CreateInput {
  learnerId: Types.ObjectId;
  attemptId: Types.ObjectId;
  skillId: string;
  challengeId: string;
  type: string;
  correct: boolean;
  code?: string;
  level: number;
  previousLevel: number;
  flagged: boolean;
}

export function createSpotCheckService(deps: SpotCheckDeps) {
  /** Creates a pending check when the rules ask for one. Returns its id, or null when none is needed. */
  async function maybeCreate(i: CreateInput): Promise<string | null> {
    if (!i.code || !shouldSpotCheck({ type: i.type, correct: i.correct, level: i.level, previousLevel: i.previousLevel, flagged: i.flagged })) return null;
    const line = pickLine(i.code);
    if (!line) return null;
    const doc = await deps.spotChecks.create({
      learnerId: i.learnerId, attemptId: i.attemptId, skillId: i.skillId, challengeId: i.challengeId,
      lineNo: line.no, question: questionFor(line), excerpt: excerptAround(i.code, line.no)
    });
    return String(doc._id);
  }

  async function owned(learnerId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) throw notFound('Spot check not found');
    const doc = await deps.spotChecks.findOne({ _id: id, learnerId });
    if (!doc) throw notFound('Spot check not found');
    return doc;
  }

  async function get(learnerId: string, id: string) {
    const d = await owned(learnerId, id);
    return {
      id: String(d._id), skillId: d.skillId, status: d.status, question: d.question,
      excerpt: d.excerpt.map((e) => ({ no: e.no ?? 0, text: e.text ?? '', asked: Boolean(e.asked) })),
      createdAt: d.createdAt.toISOString()
    };
  }

  async function pending(learnerId: string) {
    const docs = await deps.spotChecks.find({ learnerId, status: 'pending' }).sort({ createdAt: 1 }).lean();
    return { items: docs.map((d) => ({ id: String(d._id), skillId: d.skillId, createdAt: d.createdAt.toISOString() })) };
  }

  /**
   * Scores the answer with the same rubric scorer as other explanations. The outcome is context only:
   * it never changes a level, and a failed check tells the learner a human review is available.
   */
  async function answer(learnerId: string, id: string, explanation: ExplanationInput) {
    const d = await owned(learnerId, id);
    if (d.status !== 'pending') throw new HttpError(409, 'ALREADY_ANSWERED', 'This question was already answered');
    const attempt = await deps.attempts.findById(d.attemptId, { code: 1 }).lean();
    const out = await deps.evaluate({ task: d.question, criteria: SPOT_CRITERIA, explanation: explanation.text, code: attempt?.code ?? undefined });
    const passed = spotCheckPassed(out.ticks);
    d.status = passed ? 'passed' : 'failed';
    d.set('ticks', out.ticks.map((t) => ({ criterion: t.criterion, met: t.met })));
    d.answeredAt = new Date();
    await d.save();
    return {
      status: d.status, ticks: out.ticks.map((t) => ({ criterion: t.criterion, met: t.met })),
      message: passed
        ? 'Thank you. Your explanation matches your code.'
        : 'This answer did not match your code closely enough. Your level has not changed. You can ask for a human review from the result page.'
    };
  }

  return { maybeCreate, get, pending, answer };
}

export type SpotCheckService = ReturnType<typeof createSpotCheckService>;
