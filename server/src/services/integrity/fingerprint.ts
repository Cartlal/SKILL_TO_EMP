/** Words that keep their own spelling when code is renamed to a neutral form. */
const KEEP = new Set((
  'function return const let var if else for while do switch case break continue new this class extends async await try catch finally throw typeof instanceof in of null undefined true false ' +
  'def lambda import from as pass with yield and or not is None True False elif except raise global nonlocal del assert'
).split(' '));

const MIN_LENGTH = 40;

/**
 * A short hash of the code's shape: comments and spacing removed, and every name the learner chose
 * replaced by v0, v1, ... in order of first use. Two answers that differ only in names, spacing or
 * comments give the same fingerprint, which is how copied code is noticed. Returns null for code too
 * short to compare fairly (a one-line answer is often identical by chance).
 */
export function codeFingerprint(code: string, hash: (s: string) => string): string | null {
  const stripped = code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/#[^\n]*/g, ' ');
  const names = new Map<string, string>();
  const shape = stripped
    .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/g, '"s"')
    .replace(/[A-Za-z_$][\w$]*/g, (w) => {
      if (KEEP.has(w)) return w;
      if (!names.has(w)) names.set(w, `v${names.size}`);
      return names.get(w) as string;
    })
    .replace(/\s+/g, '');
  return shape.length < MIN_LENGTH ? null : hash(shape);
}

/**
 * Does the explanation talk about this code at all? True when it shares at least one name the learner
 * wrote with the code. Names of three or fewer letters are skipped, since they match by chance.
 */
export function explanationMentionsCode(explanation: string, code: string): boolean {
  const text = explanation.toLowerCase();
  const names = new Set((code.match(/[A-Za-z_$][\w$]{3,}/g) ?? []).filter((w) => !KEEP.has(w)));
  if (names.size === 0) return true;
  return [...names].some((n) => text.includes(n.toLowerCase()));
}
