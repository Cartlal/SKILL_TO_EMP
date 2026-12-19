import { levelFor } from '../services/scorer/scorer.js';

export interface HistoryRow { learnerKitId: string; itemId: string; correct: boolean }

const MIN_ATTEMPTS = 2;
/** Kit items have no explanation, so history alone never reaches Advanced (it needs the rubric). */
const HISTORY_CAP = 3;

/**
 * Skill levels from a learner's kit history. Each skill's score is the share of its items
 * answered correctly, weighted by item difficulty, so getting hard items right counts more.
 */
export function levelsFromHistory(rows: { itemId: string; correct: boolean }[], items: Map<string, { skillIds: string[]; difficulty: number }>) {
  const per = new Map<string, { got: number; total: number; n: number }>();
  for (const r of rows) {
    const item = items.get(r.itemId);
    if (!item) continue;
    for (const skillId of item.skillIds) {
      const s = per.get(skillId) ?? { got: 0, total: 0, n: 0 };
      s.total += item.difficulty;
      if (r.correct) s.got += item.difficulty;
      s.n += 1;
      per.set(skillId, s);
    }
  }
  return [...per].filter(([, s]) => s.n >= MIN_ATTEMPTS).map(([skillId, s]) => {
    const score = Math.round((100 * s.got) / s.total);
    return { skillId, score, level: Math.min(HISTORY_CAP, levelFor(score, [])) };
  });
}

/** Three growth snapshots from the first third, two thirds and all of the history, a week apart. */
export function historySnapshots(rows: { itemId: string; correct: boolean }[], items: Map<string, { skillIds: string[]; difficulty: number }>, end: Date) {
  return [1, 2, 3].map((k) => {
    const part = rows.slice(0, Math.ceil((rows.length * k) / 3));
    const levels = Object.fromEntries(levelsFromHistory(part, items).map((s) => [s.skillId, s.level]));
    return { at: new Date(end.getTime() - (3 - k) * 7 * 86_400_000), levels };
  });
}
