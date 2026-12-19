import { Worker } from 'node:worker_threads';

export interface HiddenTest {
  args: unknown[];
  expected: unknown;
  setup?: unknown;
  label: { en: string; kn?: string };
}

export interface RunRequest {
  code: string;
  /** Trusted setup code we wrote (helpers such as getPrice). It can read `__input.setup`. */
  harness: string;
  /** Name of the learner's function to call. */
  entry: string;
  tests: HiddenTest[];
}

export interface RunOutcome {
  passed: number;
  total: number;
  failedLabels: string[];
  /** True when the whole run was stopped for time or memory. */
  stopped: 'time' | 'memory' | null;
}

export const RUN_LIMITS = { wallMs: 2000, memoryMb: 32 };
const WORKER_URL = new URL('./sandbox.worker.mjs', import.meta.url);

/** Counts passes and collects the labels of failed tests (shown only on the result screen). */
function summarise(tests: HiddenTest[], results: { passed: boolean }[], stopped: RunOutcome['stopped']): RunOutcome {
  const failedLabels = tests.filter((_, i) => !results[i]?.passed).map((t) => t.label.en);
  return { passed: tests.length - failedLabels.length, total: tests.length, failedLabels, stopped };
}

/** Runs learner code in a fresh worker with a memory cap and a hard wall-clock limit. */
export function runCode(req: RunRequest): Promise<RunOutcome> {
  return new Promise((resolve) => {
    const worker = new Worker(WORKER_URL, {
      workerData: req,
      env: {},
      resourceLimits: { maxOldGenerationSizeMb: RUN_LIMITS.memoryMb, maxYoungGenerationSizeMb: 8 }
    });
    let settled = false;
    const finish = (results: { passed: boolean }[], stopped: RunOutcome['stopped']) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      void worker.terminate();
      resolve(summarise(req.tests, results, stopped));
    };
    const timer = setTimeout(() => finish([], 'time'), RUN_LIMITS.wallMs);
    worker.once('message', (results: { passed: boolean }[]) => finish(results, null));
    worker.once('error', (err) => finish([], /memory|heap/i.test(String(err)) ? 'memory' : null));
    worker.once('exit', () => finish([], null));
  });
}
