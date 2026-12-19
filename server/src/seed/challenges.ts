/**
 * Our own code items (the kit has no code items, and none at all for S02 JavaScript).
 * Each is tied to a kit skill. Starting difficulty b = (d - 3) * 0.9 until calibrated.
 * `harness` is trusted code we wrote; it can read `__input.setup` inside the sandbox.
 */
export const RUBRIC = [
  { criterion: 'Approach', description: 'Says how the solution works, step by step or in one line' },
  { criterion: 'Edge cases', description: 'Says what happens in an unusual case (a failure, an empty or bad input) and how the code handles it' },
  { criterion: 'Complexity', description: 'Says something about speed, cost or how much work is done, such as calls running at once or a single pass' }
];

export const b = (d: number) => Math.round((d - 3) * 0.9 * 100) / 100;

function item(id: string, skillId: string, d: number, topic: string, rest: Record<string, unknown>) {
  return { _id: id, skillIds: [skillId], type: 'code', topic, difficulty: d, irtB: b(d), irtSource: 'kit', fileName: 'solution.js', rubric: RUBRIC, harness: '', ...rest };
}

const BASE_CHALLENGES = [
  item('C-S02-003', 'S02', 1, 'Arrays', {
    title: { en: 'Total of even numbers', kn: 'ಸಮ ಸಂಖ್ಯೆಗಳ ಮೊತ್ತ' },
    prompt: { en: 'Write sumEven(nums). Return the sum of the even numbers in the array.' },
    entry: 'sumEven', starterCode: 'function sumEven(nums) {\n  // your code\n}\n',
    hiddenTests: [
      { args: [[1, 2, 3, 4]], expected: 6, label: { en: 'mixed numbers' } },
      { args: [[]], expected: 0, label: { en: 'empty list input' } },
      { args: [[-2, -3]], expected: -2, label: { en: 'negative numbers' } },
      { args: [[1, 3, 5]], expected: 0, label: { en: 'no even numbers' } }
    ]
  }),
  item('C-S02-002', 'S02', 2, 'Arrays and objects', {
    title: { en: 'Group by key', kn: 'ಕೀ ಪ್ರಕಾರ ಗುಂಪು' },
    prompt: { en: 'Write groupBy(items, key). Return an object mapping each value of item[key] to the list of items with that value, in input order.' },
    entry: 'groupBy', starterCode: 'function groupBy(items, key) {\n  // your code\n}\n',
    hiddenTests: [
      { args: [[{ t: 'a', n: 1 }, { t: 'b', n: 2 }, { t: 'a', n: 3 }], 't'], expected: { a: [{ t: 'a', n: 1 }, { t: 'a', n: 3 }], b: [{ t: 'b', n: 2 }] }, label: { en: 'two groups' } },
      { args: [[], 't'], expected: {}, label: { en: 'empty list input' } },
      { args: [[{ t: 'x' }], 't'], expected: { x: [{ t: 'x' }] }, label: { en: 'single item' } }
    ]
  }),
  item('C-S02-001', 'S02', 3, 'Async and promises', {
    title: { en: 'Sum the prices', kn: 'ಬೆಲೆಗಳ ಮೊತ್ತ' },
    prompt: { en: 'Write fetchTotals(ids). Call getPrice(id) for every id at the same time and return the total. If a call fails, count it as 0.' },
    entry: 'fetchTotals', starterCode: 'async function fetchTotals(ids) {\n  // your code\n}\n',
    harness: "const getPrice = async (id) => { if (__input.setup.fail.includes(id)) throw new Error('down'); return __input.setup.prices[id]; };",
    hiddenTests: [
      { args: [[1, 2]], setup: { prices: { 1: 10, 2: 5 }, fail: [] }, expected: 15, label: { en: 'two ids' } },
      { args: [[1, 2, 3]], setup: { prices: { 1: 10, 2: 5, 3: 7 }, fail: [2] }, expected: 17, label: { en: 'one call fails' } },
      { args: [[1]], setup: { prices: { 1: 4 }, fail: [1] }, expected: 0, label: { en: 'every call fails' } },
      { args: [[]], setup: { prices: {}, fail: [] }, expected: 0, label: { en: 'empty list input' } }
    ]
  }),
  item('C-S02-004', 'S02', 4, 'Recursion', {
    title: { en: 'Flatten a nested list', kn: 'ಗೂಡು ಪಟ್ಟಿಯನ್ನು ಸಮತಟ್ಟು ಮಾಡಿ' },
    prompt: { en: 'Write flatten(list). Return a flat array of every value in a list that may contain lists at any depth.' },
    entry: 'flatten', starterCode: 'function flatten(list) {\n  // your code\n}\n',
    hiddenTests: [
      { args: [[1, [2, [3, [4]]]]], expected: [1, 2, 3, 4], label: { en: 'deep nesting' } },
      { args: [[]], expected: [], label: { en: 'empty list input' } },
      { args: [[[], [[]]]], expected: [], label: { en: 'only empty lists' } },
      { args: [[1, 2]], expected: [1, 2], label: { en: 'already flat' } }
    ]
  }),
  item('C-S02-005', 'S02', 5, 'Async and promises', {
    title: { en: 'Retry with backoff', kn: 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ' },
    prompt: { en: 'Write retry(task, tries). Call await task(). If it throws, call await wait(ms) and try again, doubling ms from 100, up to `tries` attempts in total. Return the first result, or throw the last error.' },
    entry: '__run', starterCode: 'async function retry(task, tries) {\n  // wait(ms) is provided\n}\n',
    harness: [
      'const __waits = []; const wait = async (ms) => { __waits.push(ms); };',
      'let __calls = 0; const __task = async () => { __calls += 1; if (__calls <= __input.setup.failFirst) throw new Error("fail " + __calls); return "ok"; };',
      'const __run = async (tries) => { try { const v = await retry(__task, tries); return { v, calls: __calls, waits: __waits }; } catch (e) { return { error: e.message, calls: __calls, waits: __waits }; } };'
    ].join('\n'),
    hiddenTests: [
      { args: [3], setup: { failFirst: 0 }, expected: { v: 'ok', calls: 1, waits: [] }, label: { en: 'works first time' } },
      { args: [3], setup: { failFirst: 2 }, expected: { v: 'ok', calls: 3, waits: [100, 200] }, label: { en: 'succeeds on the last try' } },
      { args: [2], setup: { failFirst: 5 }, expected: { error: 'fail 2', calls: 2, waits: [100] }, label: { en: 'gives up and throws the last error' } }
    ]
  }),
  item('C-S08-001', 'S08', 2, 'HTTP and query strings', {
    title: { en: 'Parse a query string', kn: 'ಕ್ವೆರಿ ಸ್ಟ್ರಿಂಗ್ ಓದಿ' },
    prompt: { en: 'Write parseQuery(qs). Turn "?a=1&b=two" into { a: "1", b: "two" }. Decode %20 and +. The leading ? is optional.' },
    entry: 'parseQuery', starterCode: 'function parseQuery(qs) {\n  // your code\n}\n',
    hiddenTests: [
      { args: ['?a=1&b=two'], expected: { a: '1', b: 'two' }, label: { en: 'two pairs' } },
      { args: [''], expected: {}, label: { en: 'empty string' } },
      { args: ['name=Asha%20K&city=Hubli+Dharwad'], expected: { name: 'Asha K', city: 'Hubli Dharwad' }, label: { en: 'encoded spaces' } }
    ]
  }),
  item('C-S29-001', 'S29', 2, 'DOM', {
    title: { en: 'Escape text for HTML', kn: 'HTML ಗಾಗಿ ಪಠ್ಯ' },
    prompt: { en: 'Write escapeHtml(text). Replace & < > " and \' with their HTML entities so user text is safe to insert into a page.' },
    entry: 'escapeHtml', starterCode: 'function escapeHtml(text) {\n  // your code\n}\n',
    hiddenTests: [
      { args: ['<b>hi</b>'], expected: '&lt;b&gt;hi&lt;/b&gt;', label: { en: 'tags' } },
      { args: ['Tom & "Jerry"'], expected: 'Tom &amp; &quot;Jerry&quot;', label: { en: 'ampersand and quotes' } },
      { args: [''], expected: '', label: { en: 'empty string' } },
      { args: ["it's"], expected: 'it&#39;s', label: { en: 'single quote' } }
    ]
  })
];

/**
 * Alternative tasks for the same item. A learner sees the base task or one of these, chosen by a
 * seed that is fixed per learner, so a neighbour's answer usually solves a different function.
 * Each variant keeps the base item's skill, difficulty and rubric.
 */
const VARIANTS: Record<string, unknown[]> = {
  'C-S02-003': [
    {
      title: { en: 'Total of odd numbers' },
      prompt: { en: 'Write sumOdd(nums). Return the sum of the odd numbers in the array.' },
      entry: 'sumOdd', starterCode: 'function sumOdd(nums) {\n  // your code\n}\n',
      hiddenTests: [
        { args: [[1, 2, 3, 4]], expected: 4, label: { en: 'mixed numbers' } },
        { args: [[]], expected: 0, label: { en: 'empty list input' } },
        { args: [[-1, -2]], expected: -1, label: { en: 'negative numbers' } },
        { args: [[2, 4]], expected: 0, label: { en: 'no odd numbers' } }
      ]
    },
    {
      title: { en: 'Total of multiples of three' },
      prompt: { en: 'Write sumThrees(nums). Return the sum of the numbers in the array that divide evenly by 3.' },
      entry: 'sumThrees', starterCode: 'function sumThrees(nums) {\n  // your code\n}\n',
      hiddenTests: [
        { args: [[3, 4, 6]], expected: 9, label: { en: 'mixed numbers' } },
        { args: [[]], expected: 0, label: { en: 'empty list input' } },
        { args: [[-3, 1]], expected: -3, label: { en: 'negative numbers' } },
        { args: [[1, 2, 4]], expected: 0, label: { en: 'no multiples' } }
      ]
    }
  ],
  'C-S02-002': [
    {
      title: { en: 'Count by key' },
      prompt: { en: 'Write countBy(items, key). Return an object mapping each value of item[key] to how many items have that value.' },
      entry: 'countBy', starterCode: 'function countBy(items, key) {\n  // your code\n}\n',
      hiddenTests: [
        { args: [[{ t: 'a' }, { t: 'b' }, { t: 'a' }], 't'], expected: { a: 2, b: 1 }, label: { en: 'two groups' } },
        { args: [[], 't'], expected: {}, label: { en: 'empty list input' } },
        { args: [[{ t: 'x' }], 't'], expected: { x: 1 }, label: { en: 'single item' } }
      ]
    }
  ],
  'C-S02-004': [
    {
      title: { en: 'Add up a nested list' },
      prompt: { en: 'Write sumNested(list). Return the sum of every number in a list that may contain lists at any depth.' },
      entry: 'sumNested', starterCode: 'function sumNested(list) {\n  // your code\n}\n',
      hiddenTests: [
        { args: [[1, [2, [3, [4]]]]], expected: 10, label: { en: 'deep nesting' } },
        { args: [[]], expected: 0, label: { en: 'empty list input' } },
        { args: [[[], [[]]]], expected: 0, label: { en: 'only empty lists' } },
        { args: [[1, 2]], expected: 3, label: { en: 'already flat' } }
      ]
    }
  ]
};

export const OUR_CHALLENGES = BASE_CHALLENGES.map((c) => (VARIANTS[c._id] ? { ...c, variants: VARIANTS[c._id] } : c));
