/** One line of the learner's code worth asking about, with its 1-based number. */
export interface AskedLine {
  no: number;
  text: string;
}

const LOGIC = /(=>|\bif\b|\bfor\b|\bwhile\b|\breduce\b|\bfilter\b|\bmap\b|\bawait\b|\btry\b|\bcatch\b|\|\||&&|\?|[+\-*/%]=?|\[|\])/g;

/**
 * Picks the line that does the most work: not a brace, a signature or a comment. Ties go to the
 * earlier line. The pick depends only on the code, so a retry asks the same question.
 */
export function pickLine(code: string): AskedLine | null {
  let best: (AskedLine & { points: number }) | null = null;
  code.split(/\r?\n/).forEach((raw, i) => {
    const text = raw.trim();
    if (text.length < 8 || /^(\/\/|#|\/\*|\*)/.test(text) || /^[{}()\[\];,]+$/.test(text)) return;
    // A signature alone says nothing about the logic; a one-line function with its body does.
    if (/^(async\s+)?function\b[^{]*\{?\s*$|^def\b.*:\s*$|^class\b/.test(text)) return;
    const points = (text.match(LOGIC) ?? []).length;
    if (points > 0 && (!best || points > best.points)) best = { no: i + 1, text, points };
  });
  return best ? { no: (best as AskedLine).no, text: (best as AskedLine).text } : null;
}

/** The lines shown to the learner: two before and two after the asked line. */
export function excerptAround(code: string, askedNo: number, radius = 2) {
  const lines = code.split(/\r?\n/);
  const from = Math.max(1, askedNo - radius);
  const to = Math.min(lines.length, askedNo + radius);
  const out: { no: number; text: string; asked: boolean }[] = [];
  for (let n = from; n <= to; n += 1) out.push({ no: n, text: lines[n - 1] ?? '', asked: n === askedNo });
  return out;
}

export const SPOT_CRITERIA = [
  { criterion: 'Purpose', description: 'Says what the asked line does in this solution, in the learner\'s own words' },
  { criterion: 'If removed', description: 'Says what would go wrong or change if the asked line were removed or changed' }
];

export function questionFor(line: AskedLine): string {
  return `Look at line ${line.no} of your solution: ${line.text}\nIn your own words, what does this line do, and what would go wrong if it were removed?`;
}

/** Yes counts 1, partial counts half. A pass needs at least one point across the two criteria. */
export function spotCheckPassed(ticks: { met: 'yes' | 'partial' | 'no' }[]): boolean {
  const points = ticks.reduce((n, t) => n + (t.met === 'yes' ? 1 : t.met === 'partial' ? 0.5 : 0), 0);
  return points >= 1;
}

/** When to ask: a correct code answer that reached a high level, jumped two levels, or was flagged. */
export function shouldSpotCheck(a: { type: string; correct: boolean; level: number; previousLevel: number; flagged: boolean }): boolean {
  if (a.type !== 'code' || !a.correct) return false;
  return a.level >= 3 || a.level - a.previousLevel >= 2 || a.flagged;
}
