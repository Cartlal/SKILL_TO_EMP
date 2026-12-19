import { DEMO, SKILL_NAMES } from './common.js';

/** W2 for the sample repository `shop-inventory`, as on the Figma screen. */
export const project = {
  id: DEMO.ids.project,
  repoUrl: 'https://github.com/asha-demo/shop-inventory',
  steps: { submit: 'done', skills: 'done', explain: 'active', live: 'locked' },
  stats: { files: 42, lines: 3120, jsPercent: 91 },
  detected: [
    { skillId: 'S08', name: SKILL_NAMES.S08, topic: 'Express routing', level: 2, file: 'routes/stock.js', line: 14 },
    { skillId: 'S28', name: SKILL_NAMES.S28, topic: 'MongoDB queries', level: 2, file: 'models/item.js', line: 22 },
    { skillId: 'S02', name: SKILL_NAMES.S02, topic: 'Async / await', level: 1, file: 'services/sales.js', line: 41 },
    { skillId: 'S29', name: SKILL_NAMES.S29, topic: 'DOM events', level: 1, file: 'public/app.js', line: 68 }
  ],
  questions: [
    {
      n: 1,
      file: 'services/stock.js',
      code: 'async function updateStock(itemId, qty) {\n  const item = await Item.findById(itemId);\n  item.count = item.count - qty;\n  return item.save();\n}',
      prompt: 'What happens if two people buy the last item at the same time?',
      criteria: [
        { key: 'explains', label: 'Explains what it does', met: null },
        { key: 'race', label: 'Finds the race', met: null },
        { key: 'fix', label: 'Proposes a fix', met: null }
      ],
      state: 'open'
    }
  ],
  liveChange: { task: 'Add a low-stock warning to your inventory app', minutes: 15, state: 'locked', deadline: null, testsPassed: null, testsTotal: null }
};

export const liveChangeStart = {
  task: 'Add a low-stock warning to your inventory app',
  starterCode: '// routes/stock.js\n',
  deadline: '2026-12-20T10:15:00.000Z'
};

export const liveChangeResult = { passed: 4, total: 4, inTime: true, credited: [{ skillId: 'S08', level: 2 }] };
