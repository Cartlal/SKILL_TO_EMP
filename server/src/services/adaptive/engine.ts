/**
 * The adaptive engine (BACKEND_PLAN 6.1). Ability `theta` and item difficulty `b` share the
 * kit's logit scale. Pure functions only, so they are easy to unit-test.
 */
export const K = 0.6;
export const MAX_ITEMS = 5;
export const PASS_RATIO = 0.75;
const SETTLE_DELTA = 0.2;

/** Chance of a correct answer under the Rasch model. */
export function pCorrect(theta: number, b: number): number {
  return 1 / (1 + Math.exp(-(theta - b)));
}

/** Elo-style Rasch update after one graded item. */
export function updateTheta(theta: number, b: number, correct: boolean): number {
  return theta + K * ((correct ? 1 : 0) - pCorrect(theta, b));
}

/** Starting ability from earlier answers to this skill's items, oldest first. 0 with none. */
export function warmStart(history: { b: number; correct: boolean }[]): number {
  return history.reduce((theta, h) => updateTheta(theta, h.b, h.correct), 0);
}

/** Items whose difficulty is within this many logits of the best match count as equally good. */
export const PICK_BAND = 0.5;

export interface PickOptions {
  /** Items from the learner's recent attempts at this skill. Avoided while fresh ones remain. */
  recent?: Set<string>;
  /** Random source, 0 <= r < 1. Tests pass a fixed one. */
  rng?: () => number;
}

/**
 * An unseen item close to the current ability. Always taking the single closest item made every
 * challenge open with the same question, so the pick is random among the items within PICK_BAND
 * of the best match. Items from recent attempts are skipped unless nothing else is left.
 * Code items get a small bonus, as before.
 */
export function pickNext<T extends { _id: string; irtB: number; type: string }>(
  items: T[],
  seen: Set<string>,
  theta: number,
  opts: PickOptions = {}
): T | null {
  const unseen = items.filter((i) => !seen.has(i._id));
  if (unseen.length === 0) return null;
  const fresh = opts.recent ? unseen.filter((i) => !opts.recent!.has(i._id)) : unseen;
  const pool = fresh.length > 0 ? fresh : unseen;

  const scored = pool
    .map((item) => ({ item, score: Math.abs(item.irtB - theta) - (item.type === 'code' ? 0.05 : 0) }))
    .sort((a, b) => a.score - b.score);
  const best = scored[0]!.score;
  const near = scored.filter((s) => s.score <= best + PICK_BAND);
  const r = (opts.rng ?? Math.random)();
  return near[Math.min(near.length - 1, Math.floor(r * near.length))]!.item;
}

/** Stop after MAX_ITEMS, or once theta moved less than SETTLE_DELTA on two items in a row. */
export function shouldStop(thetaTrail: number[]): boolean {
  const answered = thetaTrail.length - 1;
  if (answered >= MAX_ITEMS) return true;
  if (answered < 3) return false;
  const last = thetaTrail.slice(-3);
  const d1 = Math.abs((last[1] ?? 0) - (last[0] ?? 0));
  const d2 = Math.abs((last[2] ?? 0) - (last[1] ?? 0));
  return d1 < SETTLE_DELTA && d2 < SETTLE_DELTA;
}

/** Display difficulty 1 to 5 from b. */
export function displayDifficulty(b: number): number {
  return Math.min(5, Math.max(1, Math.round(b / 0.9 + 3)));
}
