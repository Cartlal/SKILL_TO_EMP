import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { CheckKind, PressureCheck } from '../learning/bank.js';

/**
 * Checks on model output. A generated question is used only if it passes every rule here;
 * otherwise the caller falls back to the written question. Pure functions, so they are tested.
 */

const MCQ = /\b(multiple choice|which of the following|choose one of|options?:|\([a-d]\)|^[a-d]\)\s)/im;

export const looksMultipleChoice = (text: string) => MCQ.test(text);

const KEYWORDS = new Set(['function', 'return', 'const', 'let', 'var', 'async', 'await', 'this', 'true', 'false', 'null', 'undefined', 'else', 'catch', 'throw', 'new', 'class', 'import', 'export', 'default', 'typeof', 'from', 'then', 'with']);

/** Names from the code that a question about it can point at. */
export function identifiersIn(code: string): Set<string> {
  const out = new Set<string>();
  for (const m of code.matchAll(/[A-Za-z_$][\w$]{3,}/g)) if (!KEYWORDS.has(m[0])) out.add(m[0]);
  return out;
}

/** True when the question names something that is really in the code, so it is about this code. */
export function isGrounded(prompt: string, code: string): boolean {
  const names = identifiersIn(code);
  for (const m of prompt.matchAll(/[A-Za-z_$][\w$]{3,}/g)) if (names.has(m[0])) return true;
  return false;
}

const projectReply = z.object({ questions: z.array(z.object({ n: z.number().int(), prompt: z.string() })) });

/** Prompts by question number that passed the rules. A failed one is simply absent. */
export function checkProjectReply(raw: string, codeByN: Map<number, string>): Map<number, string> {
  const out = new Map<number, string>();
  let parsed: z.infer<typeof projectReply>;
  try { parsed = projectReply.parse(JSON.parse(raw)); } catch { return out; }
  for (const q of parsed.questions) {
    const code = codeByN.get(q.n);
    const prompt = q.prompt.trim();
    if (!code || prompt.length < 30 || prompt.length > 420 || looksMultipleChoice(prompt) || !isGrounded(prompt, code)) continue;
    if (!out.has(q.n)) out.set(q.n, prompt);
  }
  return out;
}

const criterion = z.object({ criterion: z.string().min(2).max(40), description: z.string().min(15).max(220) });
const learningReply = z.object({
  kind: z.enum(['scenario', 'estimate', 'spot-the-flaw', 'prioritise']),
  prompt: z.string().min(80).max(700),
  twist: z.string().min(25).max(320),
  stage1: z.array(criterion).length(3),
  stage2: z.array(criterion).length(2)
});

const SECONDS: Record<CheckKind, [number, number]> = {
  scenario: [240, 120], estimate: [300, 150], 'spot-the-flaw': [240, 120], prioritise: [240, 120]
};

const topicWords = (title: string) => title.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 5);

/** A learning check from model output, or null when it breaks a rule (not written, multiple choice, off topic). */
export function checkLearningReply(raw: string, topicTitle: string, categoryOrder: number, key: string): PressureCheck | null {
  let r: z.infer<typeof learningReply>;
  try { r = learningReply.parse(JSON.parse(raw)); } catch { return null; }
  const text = `${r.prompt} ${r.twist}`;
  if (looksMultipleChoice(text)) return null;
  // The scene must be about the studied topic: the first five letters of at least one meaningful
  // word of its title appear (so "budgeting" is matched by "budget").
  const words = topicWords(topicTitle);
  if (words.length > 0 && !words.some((w) => text.toLowerCase().includes(w.slice(0, 5)))) return null;
  // The prompt must ask for writing, not for a pick.
  if (!/\b(write|say|explain|describe|list|decide|rank|reply|answer|show|work out|rewrite)\b/i.test(r.prompt)) return null;
  return {
    id: `ai-${createHash('sha256').update(key).digest('hex').slice(0, 10)}`,
    categoryOrder, kind: r.kind, prompt: r.prompt.trim(), twist: r.twist.trim(), seconds: SECONDS[r.kind],
    stage1: r.stage1, stage2: r.stage2
  };
}
