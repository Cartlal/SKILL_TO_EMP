/**
 * Shared constants for the B1 stub fixtures. The story is the demo learner L004
 * (Candidate 4821) aiming at kit role J02, with the J02 skills exactly as the kit lists them.
 * Figma's labels ("Async and promises", "DOM") appear only as `topic` on kit skills.
 */
export const DEMO = {
  pseudonym: 'Candidate 4821',
  displayName: 'Lakshmi',
  roleId: 'J02',
  roleTitle: 'Web Developer (trainee)',
  credentialId: 'cred_8f2a91',
  issuerKeyId: 'ed25519:9f3c2b7da71e',
  issuer: 'https://skill-to-emp.example/issuer',
  startedAt: '2026-12-08T09:00:00.000Z',
  issuedAt: '2026-12-18T10:30:00.000Z',
  ids: {
    assessment: '64b000000000000000000a01',
    attempt: '64b000000000000000000b03',
    project: '64b000000000000000000c01',
    review: '64b000000000000000000d01',
    fairnessRun: '64b000000000000000000e01'
  }
} as const;

export const SKILL_NAMES = {
  S02: { en: 'JavaScript' },
  S03: { en: 'HTML and CSS' },
  S04: { en: 'Git and version control' },
  S05: { en: 'SQL' },
  S08: { en: 'APIs and JSON' },
  S28: { en: 'Backend development' },
  S29: { en: 'Frontend development' }
} as const;

export type StubSkillId = keyof typeof SKILL_NAMES;

export const LABEL = ['None', 'Beginner', 'Working', 'Strong', 'Advanced'] as const;

/** J02 required levels from the kit's roles.json. */
export const J02_REQUIRED: { skillId: StubSkillId; minLevel: number }[] = [
  { skillId: 'S03', minLevel: 2 },
  { skillId: 'S02', minLevel: 2 },
  { skillId: 'S29', minLevel: 2 },
  { skillId: 'S04', minLevel: 1 },
  { skillId: 'S08', minLevel: 1 }
];

/** Candidate 4821's levels in the stub story. Readiness: 3 proven + half for S29 = 3.5 / 5 = 70%. */
export const DEMO_LEVELS: Record<StubSkillId, number> = {
  S02: 2, S03: 3, S04: 0, S05: 0, S08: 2, S28: 0, S29: 1
};

export const chip = (skillId: StubSkillId, level: number) => ({
  skillId,
  name: SKILL_NAMES[skillId],
  level,
  levelLabel: LABEL[level] ?? 'None'
});

/** The growth line (M5, W1, W4): one snapshot per retest, all hash-chained. */
export const DEMO_GROWTH = [
  { at: '2026-12-08T10:00:00.000Z', week: 1, levels: { S02: 1, S03: 2, S29: 0, S08: 0, S04: 0 } },
  { at: '2026-12-11T10:00:00.000Z', week: 1, levels: { S02: 1, S03: 3, S29: 1, S08: 0, S04: 0 } },
  { at: '2026-12-15T10:00:00.000Z', week: 2, levels: { S02: 2, S03: 3, S29: 1, S08: 1, S04: 0 } },
  { at: '2026-12-18T10:00:00.000Z', week: 2, levels: { S02: 2, S03: 3, S29: 1, S08: 2, S04: 0 } }
];
