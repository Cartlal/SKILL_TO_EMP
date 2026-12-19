import type { Types } from 'mongoose';
import type { Attempt } from '../../models/Attempt.js';
import { hashableFields } from './append.js';
import { GENESIS_HASH, linkHash } from './hash.js';

/** Re-walks a learner's chain from genesis. One edited, removed or reordered attempt makes it false. */
export async function chainIntact(attempts: typeof Attempt, learnerId: Types.ObjectId | string): Promise<boolean> {
  const docs = await attempts.find({ learnerId }).sort({ seq: 1 }).lean();
  let prev = GENESIS_HASH;
  for (const [i, d] of docs.entries()) {
    if (d.seq !== i + 1 || d.prevHash !== prev) return false;
    const fields = hashableFields(JSON.parse(JSON.stringify(d)) as Record<string, unknown>);
    if (linkHash(prev, fields) !== d.hash) return false;
    prev = d.hash;
  }
  return true;
}
