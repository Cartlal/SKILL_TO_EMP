import { Types } from 'mongoose';
import { z } from 'zod';
import { HttpError, notFound } from '../../lib/http.js';

const conflict = (message: string, code: string) => new HttpError(409, code, message);
import type { Challenge } from '../../models/Challenge.js';
import type { GeneratedChallenge } from '../../models/GeneratedChallenge.js';
import type { AuditLog } from '../../models/Platform.js';
import type { Skill } from '../../models/Skill.js';
import { b as startingDifficulty, RUBRIC } from '../../seed/challenges.js';
import type { LlmClient } from '../evaluator/gemini.js';
import type { RunOutcome, RunRequest } from '../runner/runner.js';
import { CODE_SYSTEM, DIFFICULTY_NOTES, draftSchema, verifyDraft, type CodeDraft } from './codeChallenge.js';

export interface CodeChallengeDeps {
  llm: LlmClient | null;
  enabled: boolean;
  skills: typeof Skill;
  challenges: typeof Challenge;
  drafts: typeof GeneratedChallenge;
  audit: typeof AuditLog;
  runCode: (req: RunRequest) => Promise<RunOutcome>;
}

const MAX_ATTEMPTS = 3;

type Row = Awaited<ReturnType<typeof rowOf>>;
const rowOf = (d: { _id: unknown; skillId: string; difficulty: number; status: string; draft: unknown; report?: { name?: string | null; ok?: boolean | null; detail?: string | null }[]; challengeId?: string | null; note?: string | null; createdAt?: Date }) => {
  const draft = d.draft as CodeDraft;
  return {
    id: String(d._id), skillId: d.skillId, difficulty: d.difficulty, status: d.status as 'pending-review',
    title: draft.title, prompt: draft.prompt, entry: draft.entry, starterCode: draft.starterCode,
    tests: draft.tests.map((t) => ({ args: t.args, expected: t.expected ?? null, label: t.label })),
    // The reference solution is for the reviewer. It is never part of a learner-facing route.
    solution: draft.solutionA,
    checks: (d.report ?? []).map((c) => ({ name: c.name ?? '', ok: Boolean(c.ok), detail: c.detail ?? '' })),
    challengeId: d.challengeId ?? null, note: d.note ?? null, createdAt: (d.createdAt ?? new Date()).toISOString()
  };
};

/**
 * Code tasks written by the model. Hidden tests grade learners with nobody reading the code, so a task
 * is never used straight away: it must pass the server checks (verifyDraft) and then a person approves it.
 */
export function createCodeChallengeService(deps: CodeChallengeDeps) {
  async function generate(skillId: string, difficulty: number): Promise<Row> {
    if (!deps.enabled || !deps.llm) throw conflict('Question generation is off or no model key is set', 'GENERATION_OFF');
    const skill = await deps.skills.findById(skillId).lean();
    if (!skill) throw notFound('Skill not found');
    const user = `Skill: ${skill.name?.en ?? skillId}\n${DIFFICULTY_NOTES[difficulty] ?? ''}\nWrite a task that is clearly different from common textbook exercises such as FizzBuzz, reverse a string or palindromes.`;
    // Up to three tries. After a failure the model is told exactly what broke, so it can repair its own task.
    let feedback = '';
    let last: { draft: CodeDraft; ok: boolean; checks: { name: string; ok: boolean; detail: string }[] } | null = null;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      let draft: CodeDraft;
      try {
        draft = draftSchema.parse(JSON.parse(await deps.llm.completeJson(CODE_SYSTEM, user + feedback)));
      } catch (err) {
        const issues = err instanceof z.ZodError ? err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).slice(0, 4).join('; ') : 'the reply was not valid JSON';
        feedback = `\nYour previous reply was rejected: ${issues}. Fix this and reply again with the full JSON.`;
        continue;
      }
      const result = await verifyDraft(draft, deps.runCode);
      last = { draft, ...result };
      if (result.ok) break;
      const broken = result.checks.filter((c) => !c.ok).map((c) => `${c.name}${c.detail ? ` (${c.detail})` : ''}`).join('; ');
      feedback = `\nYour previous task failed these server checks: ${broken}. Write a corrected task. The tests and both solutions must agree exactly.`;
    }
    if (!last) throw conflict('The model did not return a usable task. Try again.', 'BAD_MODEL_REPLY');
    const doc = await deps.drafts.create({
      skillId, difficulty, status: last.ok ? 'pending-review' : 'failed-verification',
      model: deps.llm.name, draft: last.draft, report: last.checks
    });
    return rowOf(doc.toObject());
  }

  async function list(): Promise<{ items: Row[] }> {
    const docs = await deps.drafts.find().sort({ createdAt: -1 }).limit(50).lean();
    return { items: docs.map((d) => rowOf(d)) };
  }

  async function load(id: string) {
    if (!Types.ObjectId.isValid(id)) throw notFound('Generated task not found');
    const doc = await deps.drafts.findById(id);
    if (!doc) throw notFound('Generated task not found');
    return doc;
  }

  /** Copies the task into the challenge bank. Only a task that passed the checks and is still waiting can be approved. */
  async function approve(id: string, actor: string): Promise<Row> {
    const doc = await load(id);
    if (doc.status !== 'pending-review') throw conflict('Only a task that passed the checks and is waiting for review can be approved', 'NOT_REVIEWABLE');
    const d = doc.draft as CodeDraft;
    const challengeId = `G-${doc.skillId}-${String(doc._id).slice(-8)}`;
    await deps.challenges.create({
      _id: challengeId, skillIds: [doc.skillId], type: 'code', topic: 'Generated', difficulty: doc.difficulty,
      irtB: startingDifficulty(doc.difficulty), irtSource: 'kit', generated: true, fileName: 'solution.js', rubric: RUBRIC, harness: '',
      title: { en: d.title }, prompt: { en: d.prompt }, entry: d.entry, starterCode: d.starterCode,
      hiddenTests: d.tests.map((t) => ({ args: t.args, expected: t.expected ?? null, label: { en: t.label } }))
    });
    Object.assign(doc, { status: 'approved', challengeId, reviewedBy: actor, reviewedAt: new Date() });
    await doc.save();
    await deps.audit.create({ actor, action: 'approve-challenge', target: `${challengeId}` });
    return rowOf(doc.toObject());
  }

  async function reject(id: string, note: string, actor: string): Promise<Row> {
    const doc = await load(id);
    if (doc.status === 'approved') throw conflict('An approved task is already in the bank', 'NOT_REVIEWABLE');
    Object.assign(doc, { status: 'rejected', note, reviewedBy: actor, reviewedAt: new Date() });
    await doc.save();
    await deps.audit.create({ actor, action: 'reject-challenge', target: `${doc.skillId} draft ${id}` });
    return rowOf(doc.toObject());
  }

  return { generate, list, approve, reject };
}
export type CodeChallengeService = ReturnType<typeof createCodeChallengeService>;
