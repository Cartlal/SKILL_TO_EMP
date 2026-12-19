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
  // TODO(human): for each item in `tally` with at least MIN_RESPONSES_FOR_CALIBRATION answers,
  // turn its correct/total counts into a difficulty b and store it in `result`.
  return result;
}
