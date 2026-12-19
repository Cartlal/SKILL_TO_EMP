import { DEMO } from './common.js';

/** Item 3 of 5 on M2. `C-S02-001` is one of our own code items, seeded in B3. */
export function challengeItem(index = 3) {
  return {
    attemptId: DEMO.ids.attempt,
    assessmentId: DEMO.ids.assessment,
    challengeId: 'C-S02-001',
    index,
    total: 5,
    difficulty: 3,
    type: 'code',
    skillId: 'S02',
    topic: 'Async arrays',
    title: { en: 'Sum the prices', kn: 'ಬೆಲೆಗಳ ಮೊತ್ತ' },
    prompt: {
      en: 'Write fetchTotals(ids). Call getPrice(id) for every id at the same time and return the total. If a call fails, count it as 0.',
      kn: 'fetchTotals(ids) ಬರೆಯಿರಿ. ಪ್ರತಿ id ಗೆ getPrice(id) ಅನ್ನು ಒಂದೇ ಸಮಯದಲ್ಲಿ ಕರೆ ಮಾಡಿ ಮತ್ತು ಒಟ್ಟು ಮೊತ್ತವನ್ನು ಹಿಂತಿರುಗಿಸಿ. ಕರೆ ವಿಫಲವಾದರೆ 0 ಎಂದು ಎಣಿಸಿ.'
    },
    starterCode: 'async function fetchTotals(ids) {\n  // your code\n}\n',
    fileName: 'solution.js',
    options: null,
    untimed: false
  };
}

export const startAssessment = { assessmentId: DEMO.ids.assessment, item: challengeItem(1) };
export const nextItem = { done: false, item: challengeItem(3) };
export const runResult = { passed: 7, total: 8, failed: 1 };
export const submitResult = { attemptId: DEMO.ids.attempt, resultReady: true, hasNext: true };

export const offlinePack = {
  packToken: 'stub.offline-pack.token',
  expiresAt: '2026-12-27T00:00:00.000Z',
  items: [1, 2, 3].map((n) => {
    const { attemptId: _a, assessmentId: _b, ...item } = challengeItem(n);
    return { ...item, challengeId: `C-S02-00${n}`, variantSeed: 1000 + n };
  })
};

export const syncResult = { accepted: [], duplicates: [], rejected: [] };
