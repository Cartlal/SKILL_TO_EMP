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
  ],
  // Open answers (kit prompts P1 to P3), scored with the kit's human guide.
  'Relevant answer': [
    'index', 'database', 'search', 'find', 'rows', 'sales', 'orders', 'customers', 'price', 'traffic', 'project', 'built', 'my part',
    'ಸೂಚ', 'ಡೇಟಾ', 'ಹುಡುಕ', 'ಮಾರಾಟ', 'ಪ್ರಾಜೆಕ್ಟ್', 'इंडेक्स', 'डेटा', 'खोज', 'बिक्री', 'प्रोजेक्ट'
  ],
  'Reason or example': [
    'because', 'so ', 'for example', 'like ', 'think of', 'such as', 'which means', 'that is why',
    'ಏಕೆಂದರೆ', 'ಉದಾಹರಣೆ', 'ಹಾಗೆ', 'ಆದ್ದರಿಂದ', 'क्योंकि', 'उदाहरण', 'जैसे', 'इसलिए'
  ],
  'Trade-offs or checking': [
    'cost', 'slower', 'trade', 'however', 'but ', 'downside', 'i checked', 'i tested', 'went wrong', 'mistake', 'learned', 'space',
    'ವೆಚ್ಚ', 'ಆದರೆ', 'ತಪ್ಪು', 'ನಿಧಾನ', 'लेकिन', 'कीमत', 'गलती', 'धीमा', 'जाँच'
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
