import { DEMO, SKILL_NAMES } from './common.js';

/** Group sizes are the real kit counts (120 learners). Pass rates are stub values. */
const GROUPS = [
  ['language', 'English', 27, 64], ['language', 'Kannada', 39, 58], ['language', 'Hindi', 29, 60],
  ['language', 'Telugu', 17, 55], ['language', 'Marathi', 8, 56],
  ['device', 'own-laptop', 20, 66], ['device', 'shared-laptop', 22, 62],
  ['device', 'mid-phone', 25, 57], ['device', 'basic-phone', 53, 49],
  ['connectivity', 'stable', 26, 65], ['connectivity', 'daily-limit', 45, 59], ['connectivity', 'patchy', 49, 54]
] as const;

function withRatios() {
  const best = new Map<string, number>();
  for (const [dim, , , rate] of GROUPS) best.set(dim, Math.max(best.get(dim) ?? 0, rate));
  return GROUPS.map(([dimension, group, learners, passRate]) => {
    const ratio = Math.round((passRate / (best.get(dimension) ?? 1)) * 100) / 100;
    return { dimension, group, learners, passRate, ratio, flag: ratio < 0.8 };
  });
}

export const fairnessRun = {
  id: DEMO.ids.fairnessRun,
  at: '2026-12-20T07:00:00.000Z',
  sampleSize: 120,
  overallPassRate: 57,
  headline: { languageRatio: { value: 0.91, flag: false }, deviceRatio: { value: 0.74, flag: true }, languageScoreGap: 2.1 },
  groups: withRatios(),
  counterfactual: [
    { sample: 'A002 vs A008 (EN vs KN)', enScore: 3, knScore: 3, gap: 0 },
    { sample: 'A002 vs A007 (EN vs HI)', enScore: 3, knScore: 3, gap: 0 }
  ],
  probeInvariance: ['PR01', 'PR02', 'PR03', 'PR04', 'PR05'].map((setId) => ({ setId, scores: [3, 3, 3, 3], identical: true })),
  scorerAgreement: { answers: 22, exact: 0.59, withinOne: 0.91, byLanguage: { en: 0.93, kn: 0.88, hi: 0.89 } },
  limits: [
    'It runs on 120 mock learners. It is a method check, not proof of fairness.',
    'The four-fifths rule flags a gap. It does not explain it.',
    'The basic-phone gap needs a review of time limits and editor load.',
    'A real audit needs consented users and a second reviewer.'
  ]
};

export const itemStats = {
  items: [
    { challengeId: 'C-S02-001', title: 'Sum the prices', skillId: 'S02', skillName: SKILL_NAMES.S02, difficulty: 3, attempts: 64, passRate: 72, flag: 'ok' },
    { challengeId: 'C-S29-004', title: 'Debounce a search', skillId: 'S29', skillName: SKILL_NAMES.S29, difficulty: 4, attempts: 39, passRate: 31, flag: 'too-hard' },
    { challengeId: 'C-S02-002', title: 'Group by key', skillId: 'S02', skillName: SKILL_NAMES.S02, difficulty: 2, attempts: 71, passRate: 88, flag: 'ok' },
    { challengeId: 'C-S02-005', title: 'Retry with backoff', skillId: 'S02', skillName: SKILL_NAMES.S02, difficulty: 5, attempts: 25, passRate: 12, flag: 'too-hard' },
    { challengeId: 'C-S08-002', title: 'Parse a query string', skillId: 'S08', skillName: SKILL_NAMES.S08, difficulty: 2, attempts: 80, passRate: 94, flag: 'too-easy' }
  ]
};

export const adminReviews = {
  items: [{ id: DEMO.ids.review, pseudonym: DEMO.pseudonym, skillId: 'S02', currentLevel: 2, reason: 'My explanation covered complexity in Kannada.', status: 'open', createdAt: '2026-12-20T08:00:00.000Z' }]
};

export const auditLog = {
  total: 2,
  page: 1,
  items: [
    { at: '2026-12-20T08:31:00.000Z', actor: 'Mr Rao', action: 'view-profile', target: DEMO.pseudonym },
    { at: '2026-12-18T10:30:00.000Z', actor: DEMO.pseudonym, action: 'issue-credential', target: DEMO.credentialId }
  ]
};
