import { DEMO, LABEL, SKILL_NAMES, type StubSkillId } from './common.js';

const step = (skillId: StubSkillId, from: number, to: number) => ({
  skillId, name: SKILL_NAMES[skillId], from, fromLabel: LABEL[from], to, toLabel: LABEL[to], reference: null
});

/** Real kit resources (R010, R043 for S03). S02 has none in the kit, so its week lists none. */
export const roadmap = {
  roleId: DEMO.roleId,
  roleTitle: DEMO.roleTitle,
  reference: { title: 'Frontend roadmap', url: 'https://roadmap.sh/frontend' },
  hoursPerWeek: 3,
  lang: 'kn',
  totalWeeks: 4,
  counts: { required: 5, proven: 3, gap: 2 },
  weeks: [
    {
      n: 1,
      status: 'done',
      skills: [step('S03', 2, 3)],
      resources: [
        { id: 'R010', skillId: 'S03', title: 'HTML and CSS: guided project 10', type: 'project guide', minutes: 20, lang: 'hi', dataLight: true, cost: 'free', teachesUpToLevel: 2 },
        { id: 'R043', skillId: 'S03', title: 'HTML and CSS: practice set 43', type: 'short course', minutes: 60, lang: 'en', dataLight: true, cost: 'free', teachesUpToLevel: 1 }
      ],
      milestone: { challengeId: 'I037', state: 'passed' },
      unlockRule: null
    },
    {
      n: 2,
      status: 'in-progress',
      skills: [step('S02', 1, 2)],
      resources: [],
      milestone: { challengeId: 'C-S02-001', state: 'ready' },
      unlockRule: null
    },
    {
      n: 3,
      status: 'locked',
      skills: [step('S29', 1, 2)],
      resources: [],
      milestone: { challengeId: null, state: 'locked' },
      unlockRule: 'Unlocks after week 02'
    },
    {
      n: 4,
      status: 'locked',
      skills: [step('S04', 0, 1)],
      resources: [],
      milestone: { challengeId: null, state: 'locked' },
      unlockRule: 'Unlocks after week 03'
    }
  ],
  gaps: [{ skillId: 'S02', reason: 'The kit has no free resource for JavaScript yet.' }]
};
