// Runs one learner submission against hidden tests inside a worker thread.
// Plain JavaScript on purpose: it is loaded by path with no TypeScript step.
//
// Safety layers:
// 1. A fresh vm context per test with no require, process, fetch, timers or Buffer.
// 2. codeGeneration.strings = false, so eval and new Function(...) throw inside the context.
// 3. Only strings cross into the context (code, harness, JSON input), never host objects, so
//    obj.constructor.constructor cannot reach the host Function and its `process`.
// 4. The parent thread caps memory (resourceLimits) and terminates the worker on a time limit,
//    which also stops async infinite loops that a vm timeout cannot see.
import { parentPort, workerData } from 'node:worker_threads';
import vm from 'node:vm';

const SYNC_TIMEOUT_MS = 1000;

/** Builds the script that runs inside the context and returns a JSON string. */
function program(code, harness, entry, inputJson) {
  return `
    (async () => {
      const __input = JSON.parse(${JSON.stringify(inputJson)});
      ${harness}
      ${code}
      ;const __fn = typeof ${entry} === 'function' ? ${entry} : undefined;
      if (!__fn) return JSON.stringify({ error: 'Function ${entry} was not found' });
      const __out = await __fn(...__input.args);
      return JSON.stringify({ value: __out === undefined ? null : __out });
    })()`;
}

async function runOne(code, harness, entry, test) {
  const context = vm.createContext(Object.create(null), {
    codeGeneration: { strings: false, wasm: false }
  });
  const inputJson = JSON.stringify({ args: test.args, setup: test.setup ?? null });
  try {
    const raw = await vm.runInContext(program(code, harness, entry, inputJson), context, { timeout: SYNC_TIMEOUT_MS });
    const parsed = JSON.parse(String(raw));
    if (parsed.error) return { passed: false, error: parsed.error };
    return { passed: JSON.stringify(parsed.value) === JSON.stringify(test.expected), value: parsed.value === undefined ? null : parsed.value };
  } catch (err) {
    return { passed: false, error: String(err && err.message ? err.message : err).slice(0, 200) };
  }
}

const { code, harness, entry, tests } = workerData;
const results = [];
for (const test of tests) results.push(await runOne(code, harness, entry, test));
parentPort.postMessage(results);
