/** One past answer to an item, as recorded in the kit's past_attempts.csv. */
export interface ItemResponse {
  itemId: string;
  correct: boolean;
}

/** Items with fewer answers than this keep the kit's published difficulty. */
export const MIN_RESPONSES_FOR_CALIBRATION = 20;

/**
 * Estimates each item's difficulty `b` on the logit scale from past answers, so the
 * adaptive engine can pick the next item by `b` close to the learner's ability.
 * Harder items have higher `b`. Items missing from the returned map fall back to the
 * kit's published difficulty.
 */
export function calibrateItems(responses: ItemResponse[]): Map<string, number> {
  const tally = new Map<string, { correct: number; total: number }>();
  for (const r of responses) {
    const t = tally.get(r.itemId) ?? { correct: 0, total: 0 };
    t.total += 1;
    if (r.correct) t.correct += 1;
    tally.set(r.itemId, t);
  }

  const result = new Map<string, number>();
  for (const [itemId, { correct, total }] of tally) {
    if (total < MIN_RESPONSES_FOR_CALIBRATION) continue;
    result.set(itemId, difficultyFromCounts(correct, total));
  }
  return result;
}

/** Difficulty is kept inside this range so a perfect or empty record cannot produce an infinite value. */
const B_LIMIT = 4;

/**
 * Logit difficulty from a pass rate: b = -ln(p / (1 - p)), so an item most people get right
 * has a negative b. Half a pseudo-answer on each side keeps p away from 0 and 1.
 */
export function difficultyFromCounts(correct: number, total: number): number {
  const p = (correct + 0.5) / (total + 1);
  const b = -Math.log(p / (1 - p));
  // Adding 0 turns a negative zero into 0.
  return Math.round(Math.max(-B_LIMIT, Math.min(B_LIMIT, b)) * 100) / 100 + 0;
}
