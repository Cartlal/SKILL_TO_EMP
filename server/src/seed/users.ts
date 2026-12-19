import type { Types } from 'mongoose';
import type { UserRole } from 'shared';
import { hashPassword } from '../services/auth/password.js';

/** Staff accounts from the Figma screens. Every kit learner also gets `<kitId>@demo.test`. */
const STAFF: { email: string; role: UserRole; displayName: string }[] = [
  { email: 'recruiter@demo.test', role: 'recruiter', displayName: 'Mr Rao' },
  { email: 'institution@demo.test', role: 'institution', displayName: 'Dr Menon' },
  { email: 'admin@demo.test', role: 'admin', displayName: 'Admin' }
];

export const learnerEmail = (kitId: string) => `${kitId.toLowerCase()}@demo.test`;

/**
 * Builds user documents for every learner and the staff accounts. All share one demo password,
 * hashed once: 123 separate bcrypt hashes would add seconds to every seed for no benefit.
 */
export async function buildUsers(
  learners: { _id: Types.ObjectId; kitId: string; displayName: string }[],
  demoPassword: string
) {
  const passwordHash = await hashPassword(demoPassword);
  return [
    ...learners.map((l) => ({
      email: learnerEmail(l.kitId),
      passwordHash,
      role: 'learner' as const,
      displayName: l.displayName,
      learnerId: l._id
    })),
    ...STAFF.map((s) => ({ ...s, passwordHash, learnerId: null }))
  ];
}
