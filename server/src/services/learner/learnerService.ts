import type { LearnerPatch } from 'shared';
import { badRequest, notFound } from '../../lib/http.js';
import type { Learner } from '../../models/Learner.js';
import type { Role } from '../../models/Role.js';

export interface LearnerDeps {
  learners: typeof Learner;
  roles: typeof Role;
}

/**
 * Fields a learner may see about themselves. `auditOnly` (gender, college tier, marks) is left
 * out on purpose: it is for the fairness audit and is never shown, scored or searched.
 */
const SELF_PROJECTION = { auditOnly: 0 } as const;

export function createLearnerService(deps: LearnerDeps) {
  async function getSelf(learnerId: string) {
    const learner = await deps.learners.findById(learnerId, SELF_PROJECTION).lean();
    if (!learner) throw notFound('Learner profile not found');
    return learner;
  }

  async function updateSelf(learnerId: string, patch: LearnerPatch) {
    if (patch.targetRoleId && !(await deps.roles.exists({ _id: patch.targetRoleId }))) {
      throw badRequest(`Unknown role ${patch.targetRoleId}`);
    }
    const { access, ...rest } = patch;
    const set: Record<string, unknown> = { ...rest };
    // Set each access flag on its own so a partial update does not wipe the others.
    for (const [key, value] of Object.entries(access ?? {})) set[`access.${key}`] = value;

    const learner = await deps.learners
      .findByIdAndUpdate(learnerId, { $set: set }, { new: true, projection: SELF_PROJECTION })
      .lean();
    if (!learner) throw notFound('Learner profile not found');
    return learner;
  }

  return { getSelf, updateSelf };
}

export type LearnerService = ReturnType<typeof createLearnerService>;
