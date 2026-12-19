import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkLearningReply, checkProjectReply, isGrounded, looksMultipleChoice } from './validate.js';

const CODE = 'async function saveOrder(order) {\n  const row = await db.insert(order);\n  return row.id;\n}';

test('multiple choice wording is caught', () => {
  assert.equal(looksMultipleChoice('Which of the following is correct?'), true);
  assert.equal(looksMultipleChoice('Choose one of the options: (a) yes (b) no'), true);
  assert.equal(looksMultipleChoice('What happens if saveOrder runs twice at once?'), false);
});

test('a question is grounded only when it names something in the code', () => {
  assert.equal(isGrounded('What if saveOrder is called twice for the same order?', CODE), true);
  assert.equal(isGrounded('Explain how databases work in general terms.', CODE), false);
});

test('project replies keep good prompts and drop ungrounded or multiple choice ones', () => {
  const raw = JSON.stringify({
    questions: [
      { n: 1, prompt: 'What happens in saveOrder if db.insert is slow and the user taps the button twice?' },
      { n: 2, prompt: 'Explain how databases work in general terms and why they matter today.' },
      { n: 3, prompt: 'Which of the following describes saveOrder? (a) saves (b) deletes' }
    ]
  });
  const out = checkProjectReply(raw, new Map([[1, CODE], [2, CODE], [3, CODE]]));
  assert.deepEqual([...out.keys()], [1]);
  assert.equal(checkProjectReply('not json', new Map([[1, CODE]])).size, 0);
});

const good = {
  kind: 'estimate',
  prompt: 'A shop owner says the loan interest is small. You borrow 20,000 rupees and repay 23,000 in two months. Work out the interest rate and write what you tell him before he signs.',
  twist: 'The lender now adds a 1,000 rupee fee taken upfront. Redo the numbers and say whether you still sign.',
  stage1: [{ criterion: 'Rate', description: 'States 15 percent over two months.' }, { criterion: 'Method', description: 'Shows the working, not only the result.' }, { criterion: 'Check', description: 'Names another thing to check before signing.' }],
  stage2: [{ criterion: 'Redo', description: 'Uses 19,000 received and 4,000 cost.' }, { criterion: 'Decision', description: 'Gives a clear decision with a reason.' }]
};

test('a good learning reply becomes a check with a stable id and the kind time', () => {
  const c = checkLearningReply(JSON.stringify(good), 'Interest and loans', 11, 'learning:interest:0');
  assert.ok(c);
  assert.equal(c.seconds[0], 300);
  assert.match(c.id, /^ai-[a-f0-9]{10}$/);
  assert.equal(checkLearningReply(JSON.stringify(good), 'Interest and loans', 11, 'learning:interest:0')?.id, c.id);
});

test('a topic word matches by its stem, so budget fits budgeting', () => {
  const text = { ...good, prompt: 'You earn 25,000 rupees a month. Write your budget for the month and explain each line, with rent at 8,000 and food at 4,500.' };
  assert.ok(checkLearningReply(JSON.stringify(text), 'Income, expenses, savings and budgeting', 11, 'k'));
});

test('learning replies that are multiple choice, off topic or malformed are refused', () => {
  const t = 'Interest and loans';
  assert.equal(checkLearningReply(JSON.stringify({ ...good, prompt: good.prompt + ' Which of the following is right? (a) yes (b) no' }), t, 11, 'k'), null);
  assert.equal(checkLearningReply(JSON.stringify(good), 'Welding safety procedures', 17, 'k'), null);
  assert.equal(checkLearningReply(JSON.stringify({ ...good, stage1: good.stage1.slice(0, 2) }), t, 11, 'k'), null);
  assert.equal(checkLearningReply('nope', t, 11, 'k'), null);
});
