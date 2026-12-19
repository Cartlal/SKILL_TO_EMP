import { createHash } from 'node:crypto';

/** One alternative task for the same item: different prompt and tests, same skill and difficulty. */
export interface VariantSpec {
  title?: { en?: string | null; kn?: string | null } | null;
  prompt: { en?: string | null; kn?: string | null };
  entry?: string | null;
  starterCode?: string | null;
  harness?: string | null;
  hiddenTests?: unknown[] | null;
}

interface WithVariants {
  _id: string;
  /** Typed loosely: stored documents give a mongoose array here, which holds VariantSpec entries. */
  variants?: unknown;
}

/**
 * A stable number for one learner and one item, so the same learner always sees the same variant
 * and a neighbour usually sees another. Not secret; it only spreads learners across variants.
 */
export function seedFor(learnerId: string, challengeId: string): number {
  return parseInt(createHash('sha256').update(`${learnerId}:${challengeId}`).digest('hex').slice(0, 8), 16);
}

/**
 * The item as this seed sees it. Index 0 is the base item; 1..n are `variants`. Only the fields a
 * variant defines are replaced, so skill, difficulty and rubric always stay those of the base item.
 */
export function applyVariant<T extends WithVariants>(item: T, seed: number): T & { variantIndex: number } {
  const options = (item.variants ?? []) as VariantSpec[];
  const index = options.length === 0 ? 0 : Math.abs(seed) % (options.length + 1);
  const v = index === 0 ? undefined : options[index - 1];
  if (!v) return Object.assign({}, item, { variantIndex: 0 });
  const over: Record<string, unknown> = { prompt: { ...v.prompt }, variantIndex: index };
  if (v.title) over.title = v.title;
  if (v.entry) over.entry = v.entry;
  if (v.starterCode) over.starterCode = v.starterCode;
  if (v.harness !== undefined && v.harness !== null) over.harness = v.harness;
  if (v.hiddenTests) over.hiddenTests = v.hiddenTests;
  return Object.assign({}, item, over) as unknown as T & { variantIndex: number };
}
