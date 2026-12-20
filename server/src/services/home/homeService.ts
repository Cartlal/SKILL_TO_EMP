import type { Attempt } from '../../models/Attempt.js';
import { Types } from 'mongoose';
import { LEVEL_LABELS, type Dashboard, type Roadmap as RoadmapView } from 'shared';
import { badRequest, notFound } from '../../lib/http.js';
import type { Challenge } from '../../models/Challenge.js';
import type { Learner } from '../../models/Learner.js';
import type { Credential, Roadmap } from '../../models/Platform.js';
import type { Resource } from '../../models/Resource.js';
import type { Role } from '../../models/Role.js';
import type { Skill } from '../../models/Skill.js';
import type { SkillProfile } from '../../models/SkillProfile.js';
import { gapRows, readiness, type ProvenSkill } from '../gap/gap.js';
import { orderGaps, planWeeks } from '../gap/roadmap.js';
import { roleReference, skillReference } from '../gap/referenceRoadmaps.js';

export interface HomeDeps {
  learners: typeof Learner;
  roles: typeof Role;
  skills: typeof Skill;
  profiles: typeof SkillProfile;
  roadmaps: typeof Roadmap;
  resources: typeof Resource;
  challenges: typeof Challenge;
  credentials: typeof Credential;
  attempts: typeof Attempt;
  startAssessment: (learnerId: string, input: { skillId: string }) => Promise<unknown>;
  now?: () => Date;
}

type Name = { en: string; kn?: string; hi?: string };
const label = (n: number) => LEVEL_LABELS[n] ?? 'None';
const DAY = 86_400_000;

/** Growth points: one per snapshot, numbered by week since the first one. */
export function growthPoints(snapshots: { at: Date; levels?: Map<string, number> | Record<string, number> | null }[]) {
  const first = snapshots[0]?.at.getTime() ?? 0;
  return snapshots.slice(-8).map((s) => ({
    at: s.at.toISOString(),
    week: Math.floor((s.at.getTime() - first) / (7 * DAY)) + 1,
    levels: Object.fromEntries(s.levels instanceof Map ? s.levels : Object.entries(s.levels ?? {}))
  }));
}

export function createHomeService(deps: HomeDeps) {
  const now = deps.now ?? (() => new Date());

  async function context(learnerId: string) {
    const learner = await deps.learners.findById(learnerId, { auditOnly: 0 }).lean();
    if (!learner) throw notFound('Learner not found');
    const role = await deps.roles.findById(learner.targetRoleId).lean();
    if (!role) throw notFound('Target role not found');
    const profile = await deps.profiles.findOne({ learnerId: learner._id }).lean();
    const proven: ProvenSkill[] = (profile?.skills ?? []).map((s) => ({ skillId: s.skillId, level: s.level, score: s.score, source: s.source }));
    const skillDocs = await deps.skills.find({}, { name: 1, prereqs: 1, alsoCalled: 1 }).lean();
    const names = new Map(skillDocs.map((s) => [s._id, s.name as Name]));
    return { learner, role, profile, proven, skillDocs, names };
  }

  /** Builds and stores the plan from the current gap. Milestone passes survive a rebuild. */
  async function rebuild(learnerId: string) {
    const c = await context(learnerId);
    const rows = gapRows(c.role.required, c.proven);
    const gaps = rows.filter((r) => r.state === 'gap').map((r, i) => ({ skillId: r.skillId, from: r.level, to: r.required, weight: c.role.required[i]?.weight ?? 1 }));
    const provenMap = new Map(c.proven.map((p) => [p.skillId, p.level]));
    const ordered = orderGaps(gaps, c.skillDocs, provenMap);
    const resources = await deps.resources.find({ skillId: { $in: ordered.map((g) => g.skillId) } }).lean();
    const lowData = c.learner.connectivity !== 'stable';
    const weeks = planWeeks(ordered, resources, c.learner.lang ?? 'en', lowData);
    const old = await deps.roadmaps.findOne({ learnerId: c.learner._id }).lean();
    const passed = new Set((old?.weeks ?? []).filter((w) => w.milestonePassed).flatMap((w) => w.skills.map((s) => s.skillId)));
    const doc = {
      learnerId: c.learner._id, roleId: c.role._id, hoursPerWeek: c.learner.hoursPerWeek,
      weeks: weeks.map((w) => ({ ...w, milestonePassed: w.skills.every((s) => passed.has(s.skillId)) }))
    };
    await deps.roadmaps.updateOne({ learnerId: c.learner._id }, { $set: doc }, { upsert: true });
    return doc;
  }

  /** The stored plan, rebuilt when the role or hours changed since it was made. */
  async function plan(learnerId: string) {
    const c = await context(learnerId);
    const stored = await deps.roadmaps.findOne({ learnerId: c.learner._id }).lean();
    const fresh = stored && stored.roleId === c.role._id && stored.hoursPerWeek === c.learner.hoursPerWeek ? stored : await rebuild(learnerId);
    return { c, weeks: fresh.weeks };
  }

  /** Week states: done when every skill reached its target or the milestone passed; the first other week is in progress. */
  async function roadmap(learnerId: string): Promise<RoadmapView> {
    const { c, weeks } = await plan(learnerId);
    const levels = new Map(c.proven.map((p) => [p.skillId, p.level]));
    const skillIds = weeks.flatMap((w) => w.skills.map((s) => s.skillId ?? ''));
    const resources = await deps.resources.find({ _id: { $in: weeks.flatMap((w) => w.resourceIds) } }).lean();
    const resById = new Map(resources.map((r) => [r._id, r]));
    const firstItem = new Map<string, string>();
    for (const ch of await deps.challenges.find({ skillIds: { $in: skillIds } }, { skillIds: 1, irtB: 1 }).sort({ irtB: 1 }).lean()) {
      for (const s of ch.skillIds) if (!firstItem.has(s)) firstItem.set(s, ch._id);
    }
    let activeSeen = false;
    const out = weeks.map((w) => {
      const done = w.milestonePassed || w.skills.every((s) => (levels.get(s.skillId ?? '') ?? 0) >= (s.to ?? 1));
      const status = done ? 'done' as const : activeSeen ? 'locked' as const : 'in-progress' as const;
      if (status === 'in-progress') activeSeen = true;
      const sid = w.skills[0]?.skillId ?? '';
      const challengeId = firstItem.get(sid) ?? null;
      const mState = status === 'done' ? 'passed' as const : status === 'in-progress' && challengeId ? 'ready' as const : 'locked' as const;
      return {
        n: w.n, status,
        skills: w.skills.map((s) => ({
          skillId: s.skillId ?? '', name: c.names.get(s.skillId ?? '') ?? { en: s.skillId ?? '' },
          from: s.from ?? 0, fromLabel: label(s.from ?? 0), to: s.to ?? 1, toLabel: label(s.to ?? 1),
          reference: skillReference(s.skillId ?? '')
        })),
        resources: w.resourceIds.flatMap((id) => {
          const r = resById.get(id);
          return r ? [{ id: r._id, skillId: r.skillId, title: r.title, type: r.type, minutes: r.minutes, lang: r.lang, dataLight: r.dataUse === 'low', cost: r.cost, teachesUpToLevel: r.teachesUpToLevel }] : [];
        }),
        milestone: { challengeId, state: mState },
        unlockRule: status === 'locked' ? `Unlocks after week ${w.n - 1}` : status === 'in-progress' && !challengeId ? 'No challenge for this skill in the item bank yet' : null
      };
    });
    const rows = gapRows(c.role.required, c.proven);
    const gaps = out.flatMap((w) => w.skills.flatMap((s) => {
      const reasons: { skillId: string; reason: string }[] = [];
      if (!w.resources.some((r) => r.skillId === s.skillId)) reasons.push({ skillId: s.skillId, reason: `The kit has no free resource for ${s.name.en} yet.` });
      if (!firstItem.has(s.skillId)) reasons.push({ skillId: s.skillId, reason: `No challenge for ${s.name.en} yet, so this gap can only be closed with a project.` });
      return reasons;
    }));
    return {
      roleId: c.role._id, roleTitle: c.role.title, reference: roleReference(c.role._id), hoursPerWeek: c.learner.hoursPerWeek, lang: (c.learner.lang ?? 'en') as 'en',
      totalWeeks: out.length,
      counts: { required: rows.length, proven: rows.filter((r) => r.state !== 'gap').length, gap: rows.filter((r) => r.state === 'gap').length },
      weeks: out, gaps
    };
  }

  async function skillRows(learnerId: string) {
    const c = await context(learnerId);
    return gapRows(c.role.required, c.proven).map((r) => ({
      skillId: r.skillId, name: c.names.get(r.skillId) ?? { en: r.skillId },
      level: r.level, levelLabel: label(r.level), requiredLevel: r.required, score: r.score, source: (r.source ?? null) as 'challenge-verified' | null
    }));
  }

  /** Counts every graded answer, so the dashboard moves after each one. Never read for skill levels or credentials. */
  async function practiceCounts(learnerId: unknown) {
    const startOfDay = new Date(now());
    startOfDay.setHours(0, 0, 0, 0);
    const [answered, correct, today] = await Promise.all([
      deps.attempts.countDocuments({ learnerId }),
      deps.attempts.countDocuments({ learnerId, correct: true }),
      deps.attempts.countDocuments({ learnerId, createdAt: { $gte: startOfDay } })
    ]);
    return { answered, correct, today, accuracy: answered === 0 ? 0 : Math.round((correct / answered) * 100) };
  }

  async function dashboard(learnerId: string): Promise<Dashboard> {
    const c = await context(learnerId);
    const map = await roadmap(learnerId);
    const r = readiness(c.role.required, c.proven);
    const cred = await deps.credentials.findOne({ learnerId: c.learner._id }, { status: 1, issuedAt: 1 }).sort({ issuedAt: -1 }).lean();
    const current = map.weeks.find((w) => w.status === 'in-progress');
    const day = Math.max(1, Math.floor((now().getTime() - new Date(c.learner.startedAt ?? now()).getTime()) / DAY) + 1);
    return {
      learner: { pseudonym: c.learner.pseudonym, displayName: c.learner.displayName, lang: (c.learner.lang ?? 'en') as 'en', day, hoursPerWeek: Math.round(c.learner.hoursPerWeek), role: { id: c.role._id, title: c.role.title } },
      readiness: { percent: r.percent, provenCount: r.provenCount, requiredCount: r.requiredCount },
      verified: {
        total: c.proven.filter((p) => p.level >= 2).length,
        challenge: c.proven.filter((p) => p.level >= 2 && p.source === 'challenge-verified').length,
        project: c.proven.filter((p) => p.level >= 2 && p.source === 'project-verified').length
      },
      nextMilestone: current?.skills[0]
        ? { week: current.n, skillId: current.skills[0].skillId, title: current.skills[0].name.en, minutes: current.resources.reduce((a, x) => a + x.minutes, 0), state: current.milestone.state === 'ready' ? 'ready' : 'locked' }
        : null,
      activeCredential: cred ? { id: cred._id, status: cred.status as 'active', issuedAt: cred.issuedAt.toISOString() } : null,
      practice: await practiceCounts(c.learner._id),
      gapMap: r.rows.map((row) => ({ skillId: row.skillId, name: c.names.get(row.skillId) ?? { en: row.skillId }, required: row.required, proven: row.level })),
      skills: await skillRows(learnerId),
      roadmapNext: map.weeks.filter((w) => w.status !== 'done').slice(0, 3).map((w) => ({ n: w.n, title: w.skills.map((s) => s.name.en).join(', '), skillIds: w.skills.map((s) => s.skillId), status: w.status })),
      growth: growthPoints((c.profile?.snapshots ?? []) as never),
      offlinePack: { saved: 0 }
    };
  }

  async function startMilestone(learnerId: string, n: number) {
    const map = await roadmap(learnerId);
    const week = map.weeks.find((w) => w.n === n);
    if (!week) throw notFound(`Week ${n} is not in your plan`);
    if (week.milestone.state !== 'ready') throw badRequest(week.unlockRule ?? 'This milestone is not ready');
    return deps.startAssessment(learnerId, { skillId: week.skills[0]?.skillId ?? '' });
  }

  return { dashboard, skills: async (id: string) => ({ skills: await skillRows(id) }), roadmap, rebuild: async (id: string) => { await rebuild(id); return roadmap(id); }, startMilestone };
}

export type HomeService = ReturnType<typeof createHomeService>;
export const asObjectId = (id: string) => new Types.ObjectId(id);
