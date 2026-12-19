import { chip, DEMO, DEMO_GROWTH, DEMO_LEVELS, J02_REQUIRED, LABEL, SKILL_NAMES } from './common.js';

const SOURCES = { S02: 'challenge-verified', S03: 'challenge-verified', S29: 'challenge-verified', S08: 'project-verified' } as const;
const TOPICS: Record<string, string> = { S02: 'Async and promises', S03: 'Layout and forms', S29: 'DOM', S08: 'REST routes', S04: 'Commits and branches' };
const SCORES: Record<string, number | null> = { S02: 62, S03: 81, S29: 34, S08: 58, S04: null };

const skillRows = J02_REQUIRED.map(({ skillId, minLevel }) => {
  const level = DEMO_LEVELS[skillId];
  return {
    ...chip(skillId, level),
    topic: TOPICS[skillId],
    requiredLevel: minLevel,
    score: SCORES[skillId] ?? null,
    source: level > 0 ? (SOURCES[skillId as keyof typeof SOURCES] ?? null) : null
  };
});

export const dashboard = {
  learner: {
    pseudonym: DEMO.pseudonym,
    displayName: DEMO.displayName,
    lang: 'kn',
    day: 12,
    hoursPerWeek: 3,
    role: { id: DEMO.roleId, title: DEMO.roleTitle }
  },
  readiness: { percent: 70, provenCount: 3, requiredCount: 5 },
  verified: { total: 3, challenge: 2, project: 1 },
  nextMilestone: { week: 2, skillId: 'S02', title: 'Async and promises', minutes: 15, state: 'ready' },
  activeCredential: { id: DEMO.credentialId, status: 'active', issuedAt: DEMO.issuedAt },
  gapMap: J02_REQUIRED.map(({ skillId, minLevel }) => ({
    skillId, name: SKILL_NAMES[skillId], required: minLevel, proven: DEMO_LEVELS[skillId]
  })),
  skills: skillRows,
  roadmapNext: [
    { n: 2, title: 'Async and promises', skillIds: ['S02'], status: 'in-progress' },
    { n: 3, title: 'DOM and events', skillIds: ['S29'], status: 'locked' },
    { n: 4, title: 'Git basics', skillIds: ['S04'], status: 'locked' }
  ],
  growth: DEMO_GROWTH,
  offlinePack: { saved: 3 }
};

/** The M3 card for the "Sum the prices" attempt, word for word from Figma. */
export const attemptResult = {
  attemptId: DEMO.ids.attempt,
  skillId: 'S02',
  topic: 'Async and promises',
  verified: true,
  score: 62,
  level: 2,
  levelLabel: LABEL[2],
  components: [
    { key: 'tests', label: 'Hidden tests passed', weight: 50, points: 44, sentence: '7 of 8 passed. Failed: empty list input.' },
    { key: 'difficulty', label: 'Difficulty reached', weight: 25, points: 15, sentence: 'Solved a difficulty-3 item, attempted 4.' },
    { key: 'rubric', label: 'Explanation rubric', weight: 25, points: 3, sentence: 'Approach and edge cases clear. Complexity missing.' }
  ],
  rubric: [
    { criterion: 'Approach', met: 'yes', quote: 'I start every price request together using Promise.all', note: 'Explains running the calls in parallel.' },
    { criterion: 'Edge cases', met: 'yes', quote: 'If one fails, catch gives 0', note: 'Handles a failed call.' },
    { criterion: 'Complexity', met: 'no', quote: null, note: 'No sentence about time or cost found' }
  ],
  failedLabels: ['empty list input'],
  languageNote: 'Language, grammar and accent were not scored. Only logic and evidence count.',
  scoredBy: 'keyword-fallback'
};

export const reviewRequest = {
  id: DEMO.ids.review, skillId: 'S02', status: 'open', createdAt: '2026-12-20T08:00:00.000Z'
};

export const learnerSkills = { skills: skillRows };
