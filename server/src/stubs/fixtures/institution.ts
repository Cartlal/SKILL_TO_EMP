import { SKILL_NAMES, type StubSkillId } from './common.js';

/** Kit cohort: 120 learners in sections A to F (20 each). Percentages are stub values from Figma. */
const SECTIONS = ['A', 'B', 'C', 'D', 'E', 'F'];
const HEAT: [StubSkillId, number[]][] = [
  ['S03', [90, 85, 80, 90, 75, 85]],
  ['S02', [55, 50, 40, 60, 35, 45]],
  ['S29', [50, 45, 50, 40, 45, 35]],
  ['S08', [35, 30, 25, 40, 20, 30]],
  ['S28', [20, 15, 25, 20, 10, 18]],
  ['S05', [25, 30, 20, 35, 15, 22]],
  ['S04', [60, 40, 50, 55, 30, 45]]
];

export const overview = {
  cohortLabel: 'Final-year CSE // 120 students (sample)',
  students: 120,
  credentialsIssued: 64,
  avgReadiness: 52,
  topGap: { skillId: 'S28', name: SKILL_NAMES.S28 },
  namesHidden: true
};

export const heatmap = {
  sections: SECTIONS,
  rows: HEAT.map(([skillId, values]) => ({ skillId, name: SKILL_NAMES[skillId], values }))
};

export const gaps = {
  items: [
    { rank: 1, skillId: 'S28', name: SKILL_NAMES.S28, percentBelowWorking: 82 },
    { rank: 2, skillId: 'S05', name: SKILL_NAMES.S05, percentBelowWorking: 74 },
    { rank: 3, skillId: 'S08', name: SKILL_NAMES.S08, percentBelowWorking: 68 },
    { rank: 4, skillId: 'S29', name: SKILL_NAMES.S29, percentBelowWorking: 55 }
  ]
};

export const credentialsTimeline = {
  weeks: [4, 9, 14, 22, 31, 64].map((cumulative, i) => ({ week: i + 1, label: `W${i + 1}`, cumulative }))
};

export const reportCsv =
  'skill,section_A,section_B,section_C,section_D,section_E,section_F\n' +
  HEAT.map(([id, v]) => `${SKILL_NAMES[id].en},${v.join(',')}`).join('\n') + '\n';
