import type { RubricTick } from '../scorer/scorer.js';

/**
 * The fallback when Gemini is unavailable. Concept words per criterion in English, Kannada and
 * Hindi, so a short Kannada answer is judged on the idea, not on English vocabulary.
 */
const CONCEPTS: Record<string, string[]> = {
  Approach: [
    'promise.all', 'parallel', 'together', 'at the same time', 'loop', 'map', 'reduce', 'filter', 'recurs',
    'split', 'replace', 'push', 'add them', 'adds',
    'ಒಟ್ಟಿಗೆ', 'ಪ್ರತಿ', 'ಮೊದಲು', 'ನಂತರ', 'साथ', 'हर', 'पहले', 'फिर'
  ],
  'Edge cases': [
    'empty', 'fail', 'error', 'catch', 'null', 'undefined', 'zero', ' 0', 'edge', 'negative', 'missing', 'throw',
    'ಖಾಲಿ', 'ವಿಫಲ', 'ದೋಷ', 'ಸೊನ್ನೆ', 'खाली', 'गलती', 'विफल', 'शून्य'
  ],
  Complexity: [
    'o(n', 'o(1', 'linear', 'complexity', 'time', 'fast', 'slow', 'calls', 'cost', 'memory', 'once', 'quick',
    'ಸಮಯ', 'ವೇಗ', 'समय', 'तेज़', 'तेज'
  ]
};

/** Splits into sentences, keeping Kannada and Hindi full stops. */
export function sentences(text: string): string[] {
  return text.split(/(?<=[.!?\u0964])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
}

export function keywordTicks(criteria: string[], explanation: string): RubricTick[] {
  const parts = sentences(explanation);
  return criteria.map((criterion) => {
    const words = CONCEPTS[criterion] ?? [];
    const hit = parts.find((s) => words.some((w) => s.toLowerCase().includes(w)));
    return hit
      ? { criterion, met: 'yes' as const, quote: hit, note: 'Matched a concept word for this criterion.' }
      : { criterion, met: 'no' as const, quote: null, note: `No sentence about ${criterion.toLowerCase()} found` };
  });
}
