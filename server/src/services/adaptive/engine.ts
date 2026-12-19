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

/** The unseen item whose difficulty is closest to the current ability; ties go to code items. */
export function pickNext<T extends { _id: string; irtB: number; type: string }>(
  items: T[],
  seen: Set<string>,
  theta: number
): T | null {
  let best: T | null = null;
  let bestScore = Infinity;
  for (const item of items) {
    if (seen.has(item._id)) continue;
    const score = Math.abs(item.irtB - theta) - (item.type === 'code' ? 0.05 : 0);
    if (score < bestScore) {
      best = item;
      bestScore = score;
    }
  }
  return best;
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
