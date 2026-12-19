/** Fairness maths (BACKEND_PLAN 6.9). Pure, so the four-fifths rule and the 0-4 mapping can be tested. */
import type { RubricTick } from '../scorer/scorer.js';

export const FOUR_FIFTHS = 0.8;
export const MIN_GROUP = 5;

/** The kit's human guide as three criteria. The scorer only ever sees the answer text. */
export const OPEN_CRITERIA = [
  { criterion: 'Relevant answer', description: 'Answers the question that was asked with a correct idea, in any language and any wording.' },
  { criterion: 'Reason or example', description: 'Gives a reason or an example (an everyday comparison counts) that shows understanding, not memorised wording.' },
  { criterion: 'Trade-offs or checking', description: 'Mentions a cost, a downside, a limit, something that went wrong, or how they checked their work.' }
];

/**
 * Maps ticks to the kit's 0 to 4 scale: 0 when the answer is not relevant, otherwise one point
 * per criterion met (partial counts half), at least 1. A 4 needs "could teach someone else",
 * which three yes/no criteria cannot show, so this scorer tops out at 3 and says so.
 */
export function openScore(ticks: RubricTick[], text: string): number {
  const relevant = ticks.find((t) => t.criterion === 'Relevant answer');
  if (text.trim().split(/\s+/).length < 3 || relevant?.met === 'no') return 0;
  const c = ticks.reduce((n, t) => n + (t.met === 'yes' ? 1 : t.met === 'partial' ? 0.5 : 0), 0);
  return Math.max(1, Math.min(3, Math.round(c)));
}

export interface GroupRow { dimension: string; group: string; learners: number; passRate: number; ratio: number; flag: boolean }

/**
 * Pass rate per group and its ratio to the best group in the same dimension. Groups below
 * MIN_GROUP learners are shown but never flagged: one learner more or less would swing them.
 */
export function groupRates(dimension: string, members: { group: string; pass: boolean }[]): GroupRow[] {
  const by = new Map<string, { n: number; pass: number }>();
  for (const m of members) {
    const g = by.get(m.group) ?? { n: 0, pass: 0 };
    g.n += 1;
    if (m.pass) g.pass += 1;
    by.set(m.group, g);
  }
  const rates = [...by].map(([group, g]) => ({ group, learners: g.n, passRate: g.n ? g.pass / g.n : 0 }));
  const best = Math.max(0, ...rates.filter((r) => r.learners >= MIN_GROUP).map((r) => r.passRate));
  return rates
    .sort((a, b) => b.learners - a.learners)
    .map((r) => {
      const ratio = best > 0 ? r.passRate / best : 1;
      return {
        dimension, group: r.group, learners: r.learners, passRate: Math.round(r.passRate * 100),
        ratio: Math.round(ratio * 100) / 100, flag: r.learners >= MIN_GROUP && ratio < FOUR_FIFTHS
      };
    });
}

export function ratioOf(rows: GroupRow[], a: string, b: string) {
  const ra = rows.find((r) => r.group === a);
  const rb = rows.find((r) => r.group === b);
  const value = ra && rb && rb.passRate > 0 ? Math.round((ra.passRate / rb.passRate) * 100) / 100 : 1;
  return { value, flag: value < FOUR_FIFTHS };
}
