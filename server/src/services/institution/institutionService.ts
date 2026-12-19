import type { Challenge } from '../../models/Challenge.js';
import type { Learner } from '../../models/Learner.js';
import type { AuditLog, Credential } from '../../models/Platform.js';
import type { Role } from '../../models/Role.js';
import type { Skill } from '../../models/Skill.js';
import type { SkillProfile } from '../../models/SkillProfile.js';
import { levelMap, readiness, type ProvenSkill } from '../gap/gap.js';

export interface InstitutionDeps {
  learners: typeof Learner;
  roles: typeof Role;
  skills: typeof Skill;
  profiles: typeof SkillProfile;
  credentials: typeof Credential;
  audit: typeof AuditLog;
  challenges: typeof Challenge;
  now?: () => Date;
}

/** Groups smaller than this are merged, so no number can point at one student. */
export const MIN_GROUP = 5;
const WORKING = 2;
const pct = (n: number, d: number) => (d === 0 ? 0 : Math.round((100 * n) / d));

/**
 * Cohort aggregates for W5. Nothing here returns a learner row: every output is a count or a
 * percentage over a group of at least MIN_GROUP learners.
 */
export function createInstitutionService(deps: InstitutionDeps) {
  const now = deps.now ?? (() => new Date());

  async function cohort() {
    const learners = await deps.learners.find({}, { section: 1, targetRoleId: 1 }).lean();
    const profiles = await deps.profiles.find({}, { learnerId: 1, skills: 1 }).lean();
    const roles = new Map((await deps.roles.find().lean()).map((r) => [r._id, r]));
    const skills = new Map((await deps.skills.find({}, { name: 1 }).lean()).map((s) => [s._id, s.name as { en: string }]));
    const bySkills = new Map(profiles.map((p) => [String(p.learnerId), levelMap(p.skills as ProvenSkill[])]));
    const rows = learners.map((l) => ({
      section: l.section, role: roles.get(l.targetRoleId),
      levels: bySkills.get(String(l._id)) ?? new Map<string, ProvenSkill>(),
      skills: (profiles.find((p) => String(p.learnerId) === String(l._id))?.skills ?? []) as ProvenSkill[]
    }));
    const assessable = (await deps.challenges.distinct('skillIds')) as string[];
    return { rows, skills, assessable, learnerIds: learners.map((l) => l._id) };
  }

  /** Sections under MIN_GROUP learners are reported together as "Other". */
  function sectionOf(rows: { section: string }[]) {
    const counts = new Map<string, number>();
    for (const r of rows) counts.set(r.section, (counts.get(r.section) ?? 0) + 1);
    return (s: string) => ((counts.get(s) ?? 0) < MIN_GROUP ? 'Other' : s);
  }

  /** Skills ranked by how many learners' target roles need them, with the share below Working. */
  function gapList(c: Awaited<ReturnType<typeof cohort>>) {
    const need = new Map<string, { n: number; below: number }>();
    for (const r of c.rows) for (const q of r.role?.required ?? []) {
      const cur = need.get(q.skillId) ?? { n: 0, below: 0 };
      cur.n += 1;
      if ((r.levels.get(q.skillId)?.level ?? 0) < WORKING) cur.below += 1;
      need.set(q.skillId, cur);
    }
    return [...need].filter(([, v]) => v.n >= MIN_GROUP)
      .map(([skillId, v]) => ({ skillId, name: c.skills.get(skillId) ?? { en: skillId }, percentBelowWorking: pct(v.below, v.n), demand: v.n }))
      .sort((a, b) => b.percentBelowWorking - a.percentBelowWorking || b.demand - a.demand);
  }

  async function overview() {
    const c = await cohort();
    const ready = c.rows.map((r) => (r.role ? readiness(r.role.required, r.skills).percent : 0));
    const active = await deps.credentials.distinct('learnerId', { status: 'active' });
    const top = gapList(c)[0];
    return {
      cohortLabel: `Final-year CSE // ${c.rows.length} students (sample)`,
      students: c.rows.length,
      credentialsIssued: active.length,
      avgReadiness: ready.length ? Math.round(ready.reduce((a, b) => a + b, 0) / ready.length) : 0,
      topGap: top ? { skillId: top.skillId, name: top.name } : null,
      namesHidden: true
    };
  }

  /** Percent of each section at Working or above, for the skills the cohort's roles need most. */
  async function heatmap() {
    const c = await cohort();
    const group = sectionOf(c.rows);
    const sections = [...new Set(c.rows.map((r) => group(r.section)))].sort();
    // Only skills the item bank can test: a row of zeros for an untestable skill says nothing.
    const testable = new Set(c.assessable);
    const skillIds = gapList(c).filter((g) => testable.has(g.skillId)).sort((a, b) => b.demand - a.demand).slice(0, 7).map((g) => g.skillId);
    return {
      sections,
      rows: skillIds.map((skillId) => ({
        skillId, name: c.skills.get(skillId) ?? { en: skillId },
        values: sections.map((s) => {
          const inSec = c.rows.filter((r) => group(r.section) === s);
          return pct(inSec.filter((r) => (r.levels.get(skillId)?.level ?? 0) >= WORKING).length, inSec.length);
        })
      }))
    };
  }

  async function gaps() {
    const list = gapList(await cohort()).slice(0, 5);
    return { items: list.map((g, i) => ({ rank: i + 1, skillId: g.skillId, name: g.name, percentBelowWorking: g.percentBelowWorking })) };
  }

  /** Cumulative credentials issued over the last 6 weeks. */
  async function credentialsTimeline() {
    const issued = await deps.credentials.find({}, { issuedAt: 1 }).lean();
    const end = now().getTime();
    const week = 7 * 86_400_000;
    return {
      weeks: Array.from({ length: 6 }, (_, i) => {
        const until = end - (5 - i) * week;
        return { week: i + 1, label: `W${i + 1}`, cumulative: issued.filter((c) => c.issuedAt.getTime() <= until).length };
      })
    };
  }

  async function reportCsv(actor: { userId: string; label: string }) {
    const [o, h, g] = await Promise.all([overview(), heatmap(), gaps()]);
    await deps.audit.create({ actorUserId: actor.userId, actor: actor.label, action: 'export', target: 'institution report (aggregates)' });
    return [
      'metric,value', `students,${o.students}`, `credentials_active,${o.credentialsIssued}`, `average_readiness_percent,${o.avgReadiness}`, '',
      `skill,${h.sections.map((s) => `section_${s}_percent_working_or_above`).join(',')}`,
      ...h.rows.map((r) => `${r.name.en},${r.values.join(',')}`), '',
      'rank,skill,percent_below_working', ...g.items.map((i) => `${i.rank},${i.name.en},${i.percentBelowWorking}`)
    ].join('\n');
  }

  return { overview, heatmap, gaps, credentialsTimeline, reportCsv };
}

export type InstitutionService = ReturnType<typeof createInstitutionService>;
