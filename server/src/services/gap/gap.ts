/** Gap, readiness and fit (BACKEND_PLAN 6.3 and 6.6). Pure functions: no database. */

export interface Requirement { skillId: string; minLevel: number; weight?: number | null }
export interface ProvenSkill { skillId: string; level: number; score?: number; source: string }

export type GapState = 'met' | 'above' | 'gap';

export interface GapRow { skillId: string; required: number; level: number; source: string | null; score: number | null; state: GapState }

/** Proven level per skill. With `includeProject: false` only challenge evidence counts. */
export function levelMap(skills: ProvenSkill[], includeProject = true): Map<string, ProvenSkill> {
  const m = new Map<string, ProvenSkill>();
  for (const s of skills) {
    if (!includeProject && s.source !== 'challenge-verified') continue;
    const cur = m.get(s.skillId);
    if (!cur || s.level > cur.level) m.set(s.skillId, s);
  }
  return m;
}

/** One row per role skill. Claimed skills never count: only skills with evidence are in `skills`. */
export function gapRows(required: Requirement[], skills: ProvenSkill[], includeProject = true): GapRow[] {
  const m = levelMap(skills, includeProject);
  return required.map((r) => {
    const p = m.get(r.skillId);
    const level = p?.level ?? 0;
    const state: GapState = level > r.minLevel ? 'above' : level >= r.minLevel && level > 0 ? 'met' : 'gap';
    return { skillId: r.skillId, required: r.minLevel, level, source: p?.source ?? null, score: p?.score ?? null, state };
  });
}

/** Readiness = weighted share of proven role skills, with half credit one level below required. */
export function readiness(required: Requirement[], skills: ProvenSkill[]) {
  const rows = gapRows(required, skills);
  let total = 0;
  let got = 0;
  rows.forEach((row, i) => {
    const w = required[i]?.weight ?? 1;
    total += w;
    if (row.state !== 'gap') got += w;
    else if (row.level > 0 && row.level === row.required - 1) got += w / 2;
  });
  const percent = total === 0 ? 0 : Math.round((100 * got) / total);
  return { percent, provenCount: rows.filter((r) => r.state !== 'gap').length, requiredCount: rows.length, rows };
}

/** Fit to a role: each skill counts up to 1.2 times its requirement, so being above helps a little. */
export function fitScore(required: Requirement[], skills: ProvenSkill[], includeProject = true): number {
  const m = levelMap(skills, includeProject);
  let num = 0;
  let den = 0;
  for (const r of required) {
    const w = r.weight ?? 1;
    const need = Math.max(r.minLevel, 1);
    num += w * Math.min((m.get(r.skillId)?.level ?? 0) / need, 1.2);
    den += w * 1.2;
  }
  return den === 0 ? 0 : Math.round((100 * num) / den);
}
