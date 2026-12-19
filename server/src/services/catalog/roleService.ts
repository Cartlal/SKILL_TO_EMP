import { notFound } from '../../lib/http.js';
import type { Role } from '../../models/Role.js';
import type { Skill } from '../../models/Skill.js';

export interface CatalogDeps {
  roles: typeof Role;
  skills: typeof Skill;
}

/** Role cards for onboarding (M1) and the recruiter role picker (W3), with skill names filled in. */
export function createRoleService(deps: CatalogDeps) {
  async function skillNames(ids: string[]) {
    const skills = await deps.skills.find({ _id: { $in: ids } }, { name: 1, category: 1 }).lean();
    return new Map(skills.map((s) => [s._id, s]));
  }

  async function list() {
    const roles = await deps.roles.find({}, { jdText: 0 }).sort({ _id: 1 }).lean();
    const names = await skillNames([...new Set(roles.flatMap((r) => r.required.map((q) => q.skillId)))]);
    return roles.map((r) => ({
      id: r._id,
      title: r.title,
      openPosts: r.openPosts,
      skillCount: r.required.length,
      required: r.required.map((q) => ({ ...q, name: names.get(q.skillId)?.name ?? null }))
    }));
  }

  async function get(id: string) {
    const role = await deps.roles.findById(id).lean();
    if (!role) throw notFound(`Role ${id} not found`);
    const names = await skillNames(role.required.map((q) => q.skillId));
    return {
      id: role._id,
      title: role.title,
      jdText: role.jdText,
      openPosts: role.openPosts,
      required: role.required.map((q) => ({ ...q, name: names.get(q.skillId)?.name ?? null }))
    };
  }

  return { list, get };
}

export type RoleService = ReturnType<typeof createRoleService>;
