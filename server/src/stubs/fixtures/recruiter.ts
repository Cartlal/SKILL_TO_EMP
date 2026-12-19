import { chip, DEMO, DEMO_GROWTH, DEMO_LEVELS, J02_REQUIRED, SKILL_NAMES } from './common.js';

/** Real seeded pseudonyms of kit learners who target J02. Levels are stub values. */
const CARDS = [
  { pseudonym: DEMO.pseudonym, levels: { S03: 3, S02: 2, S08: 2, S29: 1 }, sources: ['challenge-verified', 'project-verified'], fit: 86 },
  { pseudonym: 'Candidate 7386', levels: { S03: 3, S02: 2, S29: 2 }, sources: ['challenge-verified'], fit: 81 },
  { pseudonym: 'Candidate 5005', levels: { S03: 2, S02: 2, S08: 2, S04: 1 }, sources: ['challenge-verified'], fit: 77 },
  { pseudonym: 'Candidate 6130', levels: { S03: 2, S02: 2, S08: 1 }, sources: ['project-verified'], fit: 71 },
  { pseudonym: 'Candidate 2178', levels: { S03: 2, S02: 1, S29: 1 }, sources: ['challenge-verified'], fit: 66 }
] as const;

export function searchResult(blind: boolean, need?: string) {
  return {
    total: CARDS.length,
    page: 1,
    pageSize: 20,
    blind,
    cards: CARDS.map((c, i) => ({
      rank: i + 1,
      pseudonym: c.pseudonym,
      credentialStatus: 'valid',
      unproctored: true,
      chips: Object.entries(c.levels).map(([id, lvl]) => chip(id as keyof typeof SKILL_NAMES, lvl)),
      evidenceSources: [...c.sources],
      fit: c.fit
    })),
    parsedNeed: need
      ? { skills: [{ skillId: 'S02', minLevel: 2 }, { skillId: 'S03', minLevel: 2 }], workLanguages: ['Kannada'], suggestedRoleId: 'J02', unmatched: ['location'] }
      : null
  };
}

const EVIDENCE: Record<string, { source: string; evidence: string }> = {
  S03: { source: 'challenge-verified', evidence: '8/8 tests, difficulty 4. Edge cases and layout trade-offs explained.' },
  S02: { source: 'challenge-verified', evidence: '7/8 tests, difficulty 3. "Promise.all runs them together; catch gives 0."' },
  S08: { source: 'project-verified', evidence: 'Read from repo. Explained updateStock() and fixed a race in a 15 min live change.' },
  S29: { source: 'challenge-verified', evidence: '4/8 tests. Event handling correct, no delegation.' }
};

export function candidateDetail(pseudonym: string) {
  return {
    pseudonym,
    roleId: DEMO.roleId,
    credential: { id: DEMO.credentialId, status: 'active', issuedAt: DEMO.issuedAt, signatureValid: true },
    skills: Object.entries(EVIDENCE).map(([id, e]) => ({ ...chip(id as keyof typeof SKILL_NAMES, DEMO_LEVELS[id as keyof typeof SKILL_NAMES]), ...e })),
    growth: { snapshots: DEMO_GROWTH, chainIntact: true },
    fit: {
      score: 86,
      rows: J02_REQUIRED.map(({ skillId, minLevel }) => {
        const level = DEMO_LEVELS[skillId];
        const state = level > minLevel ? 'above' : level === minLevel ? 'met' : 'gap';
        return { skillId, name: SKILL_NAMES[skillId], requiredLevel: minLevel, level, state };
      })
    },
    integrity: { unproctored: true, tier: 'standard', flags: [], pasteEvents: 2, spotCheck: 'passed', chainIntact: true },
    auditNote: 'Your view of this profile is written to the audit log.'
  };
}

export const shortlist = {
  items: [{ pseudonym: DEMO.pseudonym, roleId: DEMO.roleId, fit: 86, addedAt: '2026-12-20T08:30:00.000Z' }]
};

export const recruiterRoles = {
  roles: [{ id: 'J02', title: DEMO.roleTitle, openPosts: 3, skillCount: 5 }]
};

export const shortlistCsv = 'pseudonym,role,fit,credential\nCandidate 4821,J02,86,cred_8f2a91\n';
