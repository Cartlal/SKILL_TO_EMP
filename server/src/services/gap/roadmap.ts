/** Roadmap builder (BACKEND_PLAN 6.3). Pure: the service loads data and stores the result. */

export interface RoadmapSkill { _id: string; prereqs?: string[] | null }
export interface RoadmapResource { _id: string; skillId: string; teachesUpToLevel: number; minutes: number; lang: string; dataUse: string }
export interface GapInput { skillId: string; from: number; to: number; weight: number }

export interface PlannedWeek {
  n: number;
  skills: { skillId: string; from: number; to: number }[];
  resourceIds: string[];
}

/**
 * Orders gap skills so prerequisites come first (Kahn's algorithm). Ties go to the higher JD
 * weight, then the skill id, so the same input always gives the same plan. Missing prerequisites
 * that the learner has not proven are pulled in as extra gap skills at level 1.
 */
export function orderGaps(gaps: GapInput[], skills: RoadmapSkill[], proven: Map<string, number>): GapInput[] {
  const byId = new Map(skills.map((s) => [s._id, s]));
  const all = new Map(gaps.map((g) => [g.skillId, g]));
  const queue = [...gaps];
  while (queue.length) {
    const g = queue.shift() as GapInput;
    for (const p of byId.get(g.skillId)?.prereqs ?? []) {
      if (all.has(p) || (proven.get(p) ?? 0) >= 1) continue;
      const extra = { skillId: p, from: proven.get(p) ?? 0, to: 1, weight: 0 };
      all.set(p, extra);
      queue.push(extra);
    }
  }
  const indeg = new Map([...all.keys()].map((k) => [k, 0]));
  for (const k of all.keys()) for (const p of byId.get(k)?.prereqs ?? []) if (all.has(p)) indeg.set(k, (indeg.get(k) ?? 0) + 1);
  const pickOrder = (a: GapInput, b: GapInput) => b.weight - a.weight || a.skillId.localeCompare(b.skillId);
  const ready = [...all.values()].filter((g) => indeg.get(g.skillId) === 0).sort(pickOrder);
  const out: GapInput[] = [];
  while (ready.length) {
    const g = ready.shift() as GapInput;
    out.push(g);
    for (const k of all.keys()) {
      if (!(byId.get(k)?.prereqs ?? []).includes(g.skillId)) continue;
      indeg.set(k, (indeg.get(k) ?? 0) - 1);
      if (indeg.get(k) === 0) { ready.push(all.get(k) as GapInput); ready.sort(pickOrder); }
    }
  }
  // A prerequisite cycle in the data would leave skills out; add them at the end instead of losing them.
  for (const g of all.values()) if (!out.includes(g)) out.push(g);
  return out;
}

const LANG_CODE: Record<string, string> = { en: 'English', kn: 'Kannada', hi: 'Hindi', mr: 'Marathi' };

/** 1 or 2 resources that reach the target level: learner language first, then low data if needed, then shortest. */
export function pickResources(skillId: string, to: number, resources: RoadmapResource[], lang: string, lowDataFirst: boolean): RoadmapResource[] {
  const langName = LANG_CODE[lang] ?? lang;
  const rank = (r: RoadmapResource) => [r.lang === langName || r.lang === lang ? 0 : r.lang === 'English' ? 1 : 2, lowDataFirst && r.dataUse !== 'low' ? 1 : 0, r.minutes];
  const cmp = (a: RoadmapResource, b: RoadmapResource) => {
    const ra = rank(a); const rb = rank(b);
    for (let i = 0; i < ra.length; i += 1) if ((ra[i] ?? 0) !== (rb[i] ?? 0)) return (ra[i] ?? 0) - (rb[i] ?? 0);
    return a._id.localeCompare(b._id);
  };
  const usable = resources.filter((r) => r.skillId === skillId && r.teachesUpToLevel >= to).sort(cmp);
  const fallback = usable.length ? usable : resources.filter((r) => r.skillId === skillId).sort(cmp);
  return fallback.slice(0, 2);
}

/** One skill per week keeps milestones clear; a week runs longer than the hours when a resource needs it. */
export function planWeeks(ordered: GapInput[], resources: RoadmapResource[], lang: string, lowDataFirst: boolean): PlannedWeek[] {
  return ordered.map((g, i) => ({
    n: i + 1,
    skills: [{ skillId: g.skillId, from: g.from, to: g.to }],
    resourceIds: pickResources(g.skillId, g.to, resources, lang, lowDataFirst).map((r) => r._id)
  }));
}
