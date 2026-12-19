import type { Types } from 'mongoose';
import type { Attempt } from '../../models/Attempt.js';
import { GENESIS_HASH, linkHash } from './hash.js';

/** Fields that are not part of the hash: the id, the links themselves and the server timestamp. */
const NOT_HASHED = new Set(['_id', 'hash', 'prevHash', 'createdAt']);

/** The exact fields a hash covers. The same function is used to append and to re-walk the chain. */
export function hashableFields(doc: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc)) {
    if (NOT_HASHED.has(k) || v === undefined) continue;
    out[k] = v !== null && typeof v === 'object' && 'toHexString' in v ? String(v) : v;
  }
  return out;
}

/**
 * Appends one attempt to the learner's chain. The unique (learnerId, seq) index makes a race
 * between two appends fail instead of forking the chain; we then retry on the new head.
 */
export async function appendAttempt(
  attempts: typeof Attempt,
  learnerId: Types.ObjectId,
  fields: Record<string, unknown>,
  id?: Types.ObjectId
) {
  for (let tryNo = 0; tryNo < 3; tryNo += 1) {
    const head = await attempts.findOne({ learnerId }, { seq: 1, hash: 1 }).sort({ seq: -1 }).lean();
    const doc = { ...fields, learnerId, seq: (head?.seq ?? 0) + 1 };
    const prevHash = head?.hash ?? GENESIS_HASH;
    const hash = linkHash(prevHash, hashableFields(JSON.parse(JSON.stringify(doc)) as Record<string, unknown>));
    try {
      return await attempts.create({ ...doc, ...(id && { _id: id }), prevHash, hash });
    } catch (err) {
      if ((err as { code?: number }).code !== 11000 || tryNo === 2) throw err;
    }
  }
  throw new Error('Could not append attempt');
}
