import { createHash } from 'node:crypto';

export const GENESIS_HASH = 'genesis';

/** Serialises a flat object with sorted keys so the same fields always give the same hash. */
export function canonicalJson(value: Record<string, unknown>): string {
  const sorted = Object.keys(value)
    .sort()
    .reduce<Record<string, unknown>>((acc, key) => {
      acc[key] = value[key];
      return acc;
    }, {});
  return JSON.stringify(sorted);
}

/** Hash of one chain link: the previous link's hash plus this link's canonical fields. */
export function linkHash(prevHash: string, fields: Record<string, unknown>): string {
  return createHash('sha256').update(prevHash).update(canonicalJson(fields)).digest('hex');
}
