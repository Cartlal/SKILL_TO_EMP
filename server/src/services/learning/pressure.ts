import { createHash } from 'node:crypto';
import type { RubricTick } from '../scorer/scorer.js';
import { checksForCategory, type PressureCheck } from './bank.js';

/** One place for the rules that decide whether a topic counts as completed. */
export const RULES = {
  /** Study time that must pass between opening a topic and starting its check. */
  minStudySeconds: 120,
  /** Wait after a failed check before the next one on the same topic. */
  cooldownSeconds: 600,
  /** A stage answer may arrive this long after its deadline, to cover a slow connection. */
  graceSeconds: 10,
  /** Fewer words than this is not an answer to a scene that asks for a plan. */
  minWords: 20,
  /** Share of the rubric needed to pass, both stages together. */
  passShare: 0.6,
  /** Weight of stage 1 and stage 2 in the total. */
  weights: [0.6, 0.4] as const
} as const;

/** Replaces `{topic}` with the studied topic's title. */
export const fillTopic = (text: string, title: string) => text.replaceAll('{topic}', title);

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Which check a learner gets for a topic. The start depends on learner and topic, so two
 * neighbours usually get different scenes. Each failed check moves to the other one, so a retry
 * is never the same scene.
 */
export function pickCheck(categoryOrder: number, learnerId: string, topicSlug: string, failedBefore: number): PressureCheck | null {
  const list = checksForCategory(categoryOrder);
  if (list.length === 0) return null;
  return list[(startIndex(learnerId, topicSlug) + failedBefore) % list.length] ?? null;
}

/** A number fixed by learner and topic. Used so neighbours start on different scenes. */
export function startIndex(learnerId: string, topicSlug: string): number {
  return Number.parseInt(createHash('sha256').update(`${learnerId}:${topicSlug}`).digest('hex').slice(0, 8), 16);
}

/** How many generated scenes exist per topic. Each failed check moves to the next one. */
export const GENERATED_VARIANTS = 3;

const credit = (t: RubricTick) => (t.met === 'yes' ? 1 : t.met === 'partial' ? 0.5 : 0);

/** Share of the stage rubric earned, 0 to 1. */
export function stageScore(ticks: RubricTick[]): number {
  if (ticks.length === 0) return 0;
  return ticks.reduce((sum, t) => sum + credit(t), 0) / ticks.length;
}

/** Total out of 100: stage 1 weighs 60 percent, stage 2 weighs 40 percent. */
export function totalScore(stage1: number, stage2: number): number {
  return Math.round(100 * (RULES.weights[0] * stage1 + RULES.weights[1] * stage2));
}

/** Passing needs both stages in time and at least the pass share of the total. */
export function hasPassed(total: number, inTime: [boolean, boolean]): boolean {
  return inTime[0] && inTime[1] && total >= Math.round(RULES.passShare * 100);
}

export const deadlineFor = (startedAt: Date, seconds: number) => new Date(startedAt.getTime() + seconds * 1000);

/** True when an answer arrived after the deadline and its grace period. */
export const isLate = (now: Date, deadline: Date) => now.getTime() > deadline.getTime() + RULES.graceSeconds * 1000;

/** The text the evaluator is given as the task for each stage. */
export function stageTask(check: PressureCheck, stage: 1 | 2, topicTitle: string): string {
  const scene = fillTopic(check.prompt, topicTitle);
  return stage === 1
    ? scene
    : `${scene}\nNew information: ${check.twist}\nAnswer how this changes what you do and what you keep the same.`;
}
