import { LEVEL_LABELS } from 'shared';

/** One place for the weights and bands (BACKEND_PLAN 6.2). */
export const WEIGHTS = { tests: 50, difficulty: 25, rubric: 25 } as const;

export type Tick = 'yes' | 'partial' | 'no';
export interface RubricTick { criterion: string; met: Tick; quote: string | null; note: string }

export interface ScoreInput {
  testsPassed: number;
  testsTotal: number;
  failedLabels: string[];
  /** Highest display difficulty solved and attempted in this run (1 to 5). */
  solvedDifficulty: number;
  attemptedDifficulty: number;
  rubric: RubricTick[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Kit scale: 1 Beginner (1-39), 2 Working (40-74), 3 Strong (75-89), 4 Advanced (90+ with every criterion met). */
export function levelFor(score: number, rubric: RubricTick[]): number {
  if (score <= 0) return 0;
  if (score >= 90 && rubric.length > 0 && rubric.every((r) => r.met === 'yes')) return 4;
  if (score >= 75) return 3;
  if (score >= 40) return 2;
  return 1;
}

function rubricSentence(rubric: RubricTick[]): string {
  if (rubric.length === 0) return 'No explanation was scored.';
  const pick = (m: Tick) => rubric.filter((r) => r.met === m).map((r) => r.criterion).join(' and ');
  const parts = [
    pick('yes') && `${pick('yes')} clear.`,
    pick('partial') && `${pick('partial')} partly covered.`,
    pick('no') && `${pick('no')} missing.`
  ];
  return parts.filter(Boolean).join(' ');
}

/** Score, level and the three plain sentences shown on M3. */
export function score(input: ScoreInput) {
  const testsPts = input.testsTotal > 0 ? (WEIGHTS.tests * input.testsPassed) / input.testsTotal : 0;
  const diffPts = (WEIGHTS.difficulty * input.solvedDifficulty) / 5;
  const credit = input.rubric.reduce((sum, r) => sum + (r.met === 'yes' ? 1 : r.met === 'partial' ? 0.5 : 0), 0);
  const rubricPts = input.rubric.length > 0 ? (WEIGHTS.rubric * credit) / input.rubric.length : 0;
  const total = Math.round(testsPts + diffPts + rubricPts);
  const level = levelFor(total, input.rubric);

  const failedNote = input.failedLabels.length > 0 ? ` Failed: ${input.failedLabels.join(', ')}.` : '';
  return {
    score: total,
    level,
    levelLabel: LEVEL_LABELS[level] ?? 'None',
    components: [
      { key: 'tests' as const, label: 'Hidden tests passed', weight: WEIGHTS.tests, points: round1(testsPts), sentence: `${input.testsPassed} of ${input.testsTotal} passed.${failedNote}` },
      { key: 'difficulty' as const, label: 'Difficulty reached', weight: WEIGHTS.difficulty, points: round1(diffPts), sentence: input.solvedDifficulty > 0 ? `Solved a difficulty-${input.solvedDifficulty} item, attempted ${input.attemptedDifficulty}.` : `No item solved yet, attempted difficulty ${input.attemptedDifficulty}.` },
      { key: 'rubric' as const, label: 'Explanation rubric', weight: WEIGHTS.rubric, points: round1(rubricPts), sentence: rubricSentence(input.rubric) }
    ]
  };
}
