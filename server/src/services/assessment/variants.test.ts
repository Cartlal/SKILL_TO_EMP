import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OUR_CHALLENGES } from '../../seed/challenges.js';
import { REFERENCE_SOLUTIONS } from '../../seed/referenceSolutions.js';
import { runCode } from '../runner/runner.js';
import { applyVariant, seedFor } from './variants.js';

interface Item {
  _id: string;
  skillIds: string[];
  irtB: number;
  rubric: unknown;
  entry: string;
  hiddenTests: never[];
  variants?: { entry: string; hiddenTests: never[] }[];
}

const SOLUTIONS = REFERENCE_SOLUTIONS;

test('the same learner and item always give the same seed, and learners differ', () => {
  assert.equal(seedFor('L1', 'C-S02-003'), seedFor('L1', 'C-S02-003'));
  const seeds = new Set(Array.from({ length: 30 }, (_, i) => seedFor(`L${i}`, 'C-S02-003') % 3));
  assert.equal(seeds.size, 3);
});

test('an item with no variants is unchanged', () => {
  const item = { _id: 'X', prompt: { en: 'p' } };
  assert.equal(applyVariant(item, 12345).variantIndex, 0);
});

test('a variant replaces the task but keeps skill, difficulty and rubric', () => {
  const base = OUR_CHALLENGES.find((c) => c._id === 'C-S02-003') as unknown as Item;
  const seen = new Set<string>();
  for (let seed = 0; seed < 3; seed += 1) {
    const v = applyVariant(base, seed) as Item & { variantIndex: number };
    seen.add(v.entry as string);
    assert.deepEqual(v.skillIds, base.skillIds);
    assert.equal(v.irtB, base.irtB);
    assert.deepEqual(v.rubric, base.rubric);
  }
  assert.deepEqual([...seen].sort(), ['sumEven', 'sumOdd', 'sumThrees']);
});

test('every base task and every variant passes its own tests with a reference solution', async () => {
  for (const base of OUR_CHALLENGES.filter((c) => 'variants' in c) as unknown as Item[]) {
    const tasks = [{ entry: base.entry, tests: base.hiddenTests }, ...(base.variants ?? []).map((v) => ({ entry: v.entry, tests: v.hiddenTests }))];
    for (const t of tasks) {
      const out = await runCode({ code: SOLUTIONS[t.entry] as string, harness: '', entry: t.entry, tests: t.tests as never });
      assert.equal(out.passed, out.total, `${base._id}/${t.entry}: ${out.failedLabels.join(', ')}`);
      assert.ok(out.total >= 3);
    }
  }
});

test('a base solution fails a variant, so a copied answer does not carry over', async () => {
  const base = OUR_CHALLENGES.find((c) => c._id === 'C-S02-003') as unknown as Item;
  const variant = base.variants?.[0] as { entry: string; hiddenTests: never[] };
  const out = await runCode({ code: SOLUTIONS.sumEven as string, harness: '', entry: variant.entry, tests: variant.hiddenTests });
  assert.ok(out.passed < out.total);
});
