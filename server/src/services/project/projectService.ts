import { Types } from 'mongoose';
import type { IntegritySignals, Project } from 'shared';
import { HttpError, notFound } from '../../lib/http.js';
import { computeFlags } from '../integrity/flags.js';
import type { ProjectSubmission } from '../../models/Platform.js';
import type { Skill } from '../../models/Skill.js';
import { SAMPLE_REPO, SAMPLE_REPO_URL } from '../../seed/sampleRepo.js';
import type { EvaluateInput } from '../evaluator/evaluate.js';
import type { RunOutcome, RunRequest } from '../runner/runner.js';
import type { RubricTick } from '../scorer/scorer.js';
import type { QuestionGenerator } from '../generation/questionGenerator.js';
import { detectSkills, fetchGithubRepo, findFunctions, pickQuestions, QUESTION_CRITERIA, repoStats, type RepoFile } from './reader.js';

export interface ProjectDeps {
  projects: typeof ProjectSubmission;
  skills: typeof Skill;
  evaluate: (input: EvaluateInput) => Promise<{ ticks: RubricTick[] }>;
  runCode: (req: RunRequest) => Promise<RunOutcome>;
  recordEvidence: (learnerId: Types.ObjectId, skillId: string, r: { level: number; score: number; attemptId: Types.ObjectId; source: 'project-verified' }) => Promise<void>;
  githubToken?: string;
  /** Writes the code questions with the model. Absent or failing means the fixed templates are used. */
  generator?: Pick<QuestionGenerator, 'projectQuestions'>;
  now?: () => Date;
}

export const LIVE_MINUTES = 15;
const PASS_SHARE = 0.75;

/** The live change: a small, new feature on top of the learner's own domain, tested in the sandbox. */
export const LIVE_TASK = {
  id: 'low-stock',
  task: 'Add lowStock(items, threshold): return the names of items whose qty is below threshold, sorted A to Z.',
  starterCode: 'function lowStock(items, threshold) {\n  // items: [{ name, qty }]\n}\n',
  entry: 'lowStock',
  tests: [
    { args: [[{ name: 'rice', qty: 2 }, { name: 'dal', qty: 9 }, { name: 'atta', qty: 1 }], 5], expected: ['atta', 'rice'], label: { en: 'two items below' } },
    { args: [[], 5], expected: [], label: { en: 'empty list' } },
    { args: [[{ name: 'oil', qty: 5 }], 5], expected: [], label: { en: 'equal to threshold is not low' } },
    { args: [[{ name: 'b', qty: 0 }, { name: 'a', qty: 0 }], 1], expected: ['a', 'b'], label: { en: 'sorted by name' } }
  ]
};

/**
 * Credit rule: a detected skill becomes project-verified at Working once the live change passes
 * in time and at least one question shows two of the three criteria. Strong needs every answered
 * question to meet all criteria, at least two answers, a full test pass and a Working-level detection.
 */
export function creditLevels(
  detected: { skillId: string; level: number }[],
  questions: { state: string; criteria: { met: boolean | null }[] }[],
  live: { passed: number; total: number; inTime: boolean }
) {
  const answered = questions.filter((q) => q.state === 'answered');
  const metCount = (q: { criteria: { met: boolean | null }[] }) => q.criteria.filter((c) => c.met).length;
  const liveOk = live.inTime && live.total > 0 && live.passed / live.total >= PASS_SHARE;
  if (!liveOk || !answered.some((q) => metCount(q) >= 2)) return [];
  const strong = answered.length >= 2 && answered.every((q) => metCount(q) === q.criteria.length) && live.passed === live.total;
  return detected.map((d) => ({ skillId: d.skillId, level: strong && d.level >= 2 ? 3 : 2 }));
}

type Doc = InstanceType<ProjectDeps['projects']>;

/** Plain reasons shown with the result, so a learner who earns nothing knows what to do next. */
export function explainOutcome(
  questions: { state: string; criteria: { met: boolean | null }[] }[],
  live: { passed: number; total: number; credited: number }
): string[] {
  const answered = questions.filter((q) => q.state === 'answered');
  const best = Math.max(0, ...answered.map((q) => q.criteria.filter((c) => c.met).length));
  const out: string[] = [];
  if (live.total > 0 && live.passed / live.total < PASS_SHARE) out.push(`The live change passed ${live.passed} of ${live.total} tests. At least ${Math.round(PASS_SHARE * 100)} percent is needed.`);
  if (answered.length === 0) out.push('No code question was answered. Answer at least one to earn credit.');
  else if (best < 2) out.push('No answer showed two of the three points (how it works, an edge case, why). Explain more of what your code does.');
  if (live.credited === 0 && out.length === 0) out.push('The live change was submitted after the time limit.');
  return out;
}

export function createProjectService(deps: ProjectDeps) {
  const now = deps.now ?? (() => new Date());

  async function read(repoUrl: string): Promise<{ files: RepoFile[]; source: 'github' | 'sample' }> {
    if (repoUrl.replace(/\/$/, '') === SAMPLE_REPO_URL) return { files: SAMPLE_REPO, source: 'sample' };
    try {
      return { files: await fetchGithubRepo(repoUrl, deps.githubToken), source: 'github' };
    } catch (err) {
      throw new HttpError(422, 'REPO_UNREADABLE', `Could not read this repository: ${(err as Error).message}. Try the sample ${SAMPLE_REPO_URL}.`);
    }
  }

  /** Questions are written by the model from the learner's own functions; a fixed template is the fallback per question. */
  async function analyse(files: RepoFile[]) {
    const fns = findFunctions(files);
    const questions = pickQuestions(fns);
    const written = deps.generator ? await deps.generator.projectQuestions(questions.map((q) => ({ n: q.n, file: q.file, code: q.code }))) : new Map<number, string>();
    return {
      stats: repoStats(files), detected: detectSkills(files),
      questions: questions.map((q) => (written.has(q.n) ? { ...q, prompt: written.get(q.n) as string, source: 'ai' as const } : { ...q, source: 'template' as const }))
    };
  }

  async function view(p: Doc): Promise<Project> {
    const names = new Map((await deps.skills.find({ _id: { $in: p.detected.map((d) => d.skillId) } }, { name: 1 }).lean()).map((s) => [s._id, s.name as { en: string }]));
    const questionsDone = p.questions.every((q) => q.state !== 'open');
    const lc = p.liveChange;
    const liveState = lc?.done ? 'done' : lc?.startedAt ? 'running' : questionsDone ? 'ready' : 'locked';
    return {
      id: String(p._id), repoUrl: p.repoUrl,
      steps: {
        submit: 'done', skills: p.detected.length ? 'done' : 'active',
        explain: questionsDone ? 'done' : 'active',
        live: liveState === 'done' ? 'done' : liveState === 'locked' ? 'locked' : 'active'
      },
      stats: p.stats ? { files: p.stats.files ?? 0, lines: p.stats.lines ?? 0, jsPercent: p.stats.jsPercent ?? 0 } : null,
      detected: p.detected.map((d) => ({ skillId: d.skillId ?? '', name: names.get(d.skillId ?? '') ?? { en: d.skillId ?? '' }, topic: d.topic ?? '', level: d.level ?? 1, file: d.file ?? '', line: d.line ?? 1 })),
      questions: p.questions.map((q) => ({
        n: q.n ?? 0, file: q.file ?? '', code: q.code ?? '', prompt: q.prompt ?? '', state: q.state as 'open', source: (q.source ?? 'template') as 'template',
        criteria: q.criteria.map((c) => ({ key: c.key ?? '', label: c.label ?? '', met: c.met ?? null }))
      })),
      liveChange: {
        task: LIVE_TASK.task, minutes: LIVE_MINUTES, state: liveState,
        deadline: lc?.deadline ? lc.deadline.toISOString() : null, testsPassed: lc?.testsPassed ?? null, testsTotal: lc?.testsTotal ?? null
      },
      result: lc?.done ? {
        passed: lc.testsPassed ?? 0, total: lc.testsTotal ?? 0,
        credited: (p.get('credited') as { skillId: string; level: number }[] | undefined ?? []).map((c) => ({ skillId: c.skillId, name: names.get(c.skillId) ?? { en: c.skillId }, level: c.level })),
        reasons: explainOutcome(p.questions as never, { passed: lc.testsPassed ?? 0, total: lc.testsTotal ?? 0, credited: (p.get('credited') as unknown[] | undefined ?? []).length })
      } : null
    };
  }

  async function own(learnerId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) throw notFound('Project not found');
    const p = await deps.projects.findOne({ _id: id, learnerId });
    if (!p) throw notFound('Project not found');
    return p;
  }

  async function create(learnerId: string, repoUrl: string) {
    const { files, source } = await read(repoUrl);
    const p = await deps.projects.create({ learnerId, repoUrl, source, ...(await analyse(files)), liveChange: { templateId: LIVE_TASK.id } });
    return view(p);
  }

  async function get(learnerId: string, id: string) { return view(await own(learnerId, id)); }

  /** Re-reads the code; answers and the live change start over because the code may have changed. */
  async function rescan(learnerId: string, id: string) {
    const p = await own(learnerId, id);
    const { files } = await read(p.repoUrl);
    Object.assign(p, await analyse(files), { liveChange: { templateId: LIVE_TASK.id }, credited: [] });
    await p.save();
    return view(p);
  }

  async function answer(learnerId: string, id: string, body: { questionN: number; answer?: { text: string }; skip?: boolean }) {
    const p = await own(learnerId, id);
    const q = p.questions.find((x) => x.n === body.questionN);
    if (!q) throw notFound('No such question');
    if (q.state !== 'open') throw new HttpError(409, 'ALREADY_ANSWERED', 'This question is already answered');
    if (body.skip) q.state = 'skipped';
    else {
      const text = body.answer?.text ?? '';
      const { ticks } = await deps.evaluate({
        task: `${q.prompt}\n\nCode from ${q.file}:\n${q.code}`,
        criteria: QUESTION_CRITERIA.map((c) => ({ criterion: c.label, description: c.label })), explanation: text, code: q.code ?? ''
      });
      q.criteria.forEach((c) => { const t = ticks.find((x) => x.criterion === c.label); c.met = t ? t.met !== 'no' : false; });
      Object.assign(q, { state: 'answered', answer: text });
    }
    await p.save();
    return view(p);
  }

  async function startLive(learnerId: string, id: string) {
    const p = await own(learnerId, id);
    if (p.questions.some((q) => q.state === 'open')) throw new HttpError(409, 'QUESTIONS_OPEN', 'Answer or skip the code questions first');
    if (p.liveChange?.done) throw new HttpError(409, 'LIVE_DONE', 'The live change is already done');
    const startedAt = p.liveChange?.startedAt ?? now();
    const deadline = p.liveChange?.deadline ?? new Date(startedAt.getTime() + LIVE_MINUTES * 60_000);
    p.liveChange = { ...p.liveChange, templateId: LIVE_TASK.id, startedAt, deadline, testsPassed: null, testsTotal: null, done: false };
    await p.save();
    return { task: LIVE_TASK.task, starterCode: LIVE_TASK.starterCode, deadline: deadline.toISOString() };
  }

  async function submitLive(learnerId: string, id: string, code: string, signals?: IntegritySignals) {
    const p = await own(learnerId, id);
    if (!p.liveChange?.startedAt || !p.liveChange.deadline) throw new HttpError(409, 'LIVE_NOT_STARTED', 'Start the live change first');
    if (p.liveChange.done) throw new HttpError(409, 'LIVE_DONE', 'The live change is already done');
    const out = await deps.runCode({ code, harness: '', entry: LIVE_TASK.entry, tests: LIVE_TASK.tests });
    const inTime = now() <= p.liveChange.deadline;
    const credited = creditLevels(p.detected.map((d) => ({ skillId: d.skillId ?? '', level: d.level ?? 1 })), p.questions as never, { passed: out.passed, total: out.total, inTime });
    for (const c of credited) await deps.recordEvidence(p.learnerId as Types.ObjectId, c.skillId, { level: c.level, score: c.level === 3 ? 80 : 60, attemptId: p._id as Types.ObjectId, source: 'project-verified' });
    p.liveChange = { ...p.liveChange, testsPassed: out.passed, testsTotal: out.total, done: true };
    p.set('credited', credited);
    // Focus-mode and camera counters become plain-language reasons. The pace check does not apply to a long project proof.
    if (signals) p.set('integrity', { flags: computeFlags({ type: 'project', secondsTaken: 3600, signals }) });
    await p.save();
    return { passed: out.passed, total: out.total, inTime, credited };
  }

  return { create, get, rescan, answer, startLive, submitLive };
}

export type ProjectService = ReturnType<typeof createProjectService>;
