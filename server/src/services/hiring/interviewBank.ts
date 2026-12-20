export interface QItem { question: string; guide: string; criteria: string[]; followUps: string[] }
export type QType = 'technical' | 'hr' | 'behavioural' | 'situational' | 'problem-solving';
export type Level = 'fresher' | 'junior' | 'mid' | 'senior';

const HR: QItem[] = [
  { question: 'Tell me about yourself and what led you to apply for this role.', guide: 'A short, relevant story: background, what they have built or learned, and why this job fits the next step.', criteria: ['Clear and structured', 'Relevant to the role', 'Shows motivation'], followUps: ['What part of the job description interests you most?', 'Where do you want to be in two years?'] },
  { question: 'What do you know about our company and why do you want to work here?', guide: 'Look for real preparation: product, customers, values. Generic praise is a weak answer.', criteria: ['Did research', 'Specific reasons', 'Links own goals to the company'], followUps: ['What would you change about our product?'] },
  { question: 'What are your main strengths and one area you are working to improve?', guide: 'Strengths backed by an example. The weakness should be real, with steps being taken.', criteria: ['Honest', 'Gives evidence', 'Shows self-awareness'], followUps: ['How has that improvement shown up in your work?'] },
  { question: 'Why are you leaving your current role or finishing your studies at this point?', guide: 'Positive and forward-looking. Blaming others is a flag.', criteria: ['Professional tone', 'Forward-looking'], followUps: ['What would make you stay in a role long term?'] },
  { question: 'What salary range and joining time do you expect?', guide: 'Check the expectation fits the posted range and notice period. Not a test of negotiation skill.', criteria: ['Realistic', 'Transparent'], followUps: ['Is the range flexible for the right role?'] },
  { question: 'How do you prefer to receive feedback?', guide: 'Open to feedback, gives an example of acting on it.', criteria: ['Open-minded', 'Gives an example'], followUps: ['Tell me about feedback that changed how you work.'] },
  { question: 'Are you comfortable with the work location, hours and any travel this job needs?', guide: 'Confirm practical fit plainly and note any constraint.', criteria: ['Clear answer'], followUps: [] },
  { question: 'What kind of team environment helps you do your best work?', guide: 'Look for self-awareness and fit with how the team works, not a single right answer.', criteria: ['Self-aware', 'Realistic'], followUps: ['Describe a team you enjoyed working in.'] }
];

const BEHAVIOURAL: QItem[] = [
  { question: 'Tell me about a time you had to learn something new quickly to finish a task.', guide: 'Situation, what they did to learn, result. Look for a concrete method, not just "I worked hard".', criteria: ['Specific example', 'Own actions clear', 'Outcome stated'], followUps: ['What would you do differently?'] },
  { question: 'Describe a disagreement with a teammate and how it was resolved.', guide: 'Respectful, focused on the problem, shows listening and a resolution.', criteria: ['Takes responsibility', 'Listens', 'Resolves'], followUps: ['What did you learn about working with that person?'] },
  { question: 'Tell me about a mistake you made at work or in a project and what you did next.', guide: 'Owns the mistake, fixes it, and changes a habit or process.', criteria: ['Honest', 'Corrective action', 'Learning'], followUps: ['How did you tell your team or manager?'] },
  { question: 'Give an example of when you worked under a tight deadline.', guide: 'Prioritisation, communication, and what was traded off.', criteria: ['Prioritises', 'Communicates', 'Delivers'], followUps: ['What would you have cut if time ran out?'] },
  { question: 'Describe a time you took the initiative without being asked.', guide: 'A concrete example with impact. Initiative that ignores the team is a flag.', criteria: ['Self-driven', 'Impact shown'], followUps: ['How did others react?'] },
  { question: 'Tell me about a project you are proud of and your part in it.', guide: 'Clear role, decisions made, result. Ask about the hardest part.', criteria: ['Clear role', 'Depth of detail'], followUps: ['What was the hardest decision?'] },
  { question: 'Describe a time you helped a teammate who was struggling.', guide: 'Empathy and practical help, without taking over their work.', criteria: ['Empathy', 'Practical help'], followUps: ['How did you know they needed help?'] }
];

const SITUATIONAL: QItem[] = [
  { question: 'A deadline is tomorrow and you find a serious bug in your own work. What do you do?', guide: 'Tell the team early, assess impact, fix or reduce scope, and do not hide it.', criteria: ['Communicates early', 'Assesses impact', 'Makes a plan'], followUps: ['What if the fix needs another day?'] },
  { question: 'Two stakeholders give you conflicting priorities. How do you decide what to do first?', guide: 'Clarify goals, surface the conflict to both, escalate for a decision if needed.', criteria: ['Clarifies', 'Escalates sensibly'], followUps: ['What if neither will compromise?'] },
  { question: 'A customer or user reports a problem you cannot reproduce. What are your next steps?', guide: 'Ask for details, check logs, try their setup, keep them informed.', criteria: ['Systematic', 'Communicates'], followUps: ['When would you close the issue?'] },
  { question: 'You are asked to estimate a task you have never done before. How do you answer?', guide: 'Break it down, state assumptions, give a range, and agree to revisit.', criteria: ['Breaks down work', 'States assumptions'], followUps: ['What if your estimate was too low halfway through?'] },
  { question: 'You notice a colleague is not following an agreed process. What do you do?', guide: 'Raise it privately and respectfully first, then involve the lead if it continues.', criteria: ['Respectful', 'Proportionate'], followUps: ['What if it affects a release?'] },
  { question: 'You are given a task with unclear requirements. How do you proceed?', guide: 'Ask clarifying questions, write down assumptions, deliver a small first version for feedback.', criteria: ['Asks questions', 'Iterates'], followUps: ['What if nobody can answer?'] }
];

const PROBLEM: QItem[] = [
  { question: 'You have a list of one million numbers and need the ten largest. How would you do it?', guide: 'A heap of size ten, or a partial sort, avoids sorting everything. Look for time and memory reasoning.', criteria: ['Valid approach', 'Complexity reasoning', 'Edge cases'], followUps: ['What if the numbers do not fit in memory?'] },
  { question: 'A web page that used to load quickly is now slow. How do you find out why?', guide: 'Measure first: network, server, database, front end. Narrow down before changing anything.', criteria: ['Measures first', 'Narrows systematically'], followUps: ['What would you check if only some users are affected?'] },
  { question: 'How would you check whether a string is a palindrome, ignoring case and punctuation?', guide: 'Normalise then compare from both ends. Discuss empty strings and non-letter input.', criteria: ['Correct approach', 'Edge cases'], followUps: ['How would you handle very long input?'] },
  { question: 'You must merge two sorted lists into one sorted list. Walk me through it.', guide: 'Two pointers, linear time. Look for handling of leftovers and duplicates.', criteria: ['Correct', 'Linear time', 'Handles leftovers'], followUps: ['What if there are k lists?'] },
  { question: 'How would you design a simple system that counts how many times each word appears in a large text file?', guide: 'Hash map of counts, streaming reads, then partitioning for very large data.', criteria: ['Right data structure', 'Scales the idea'], followUps: ['How would you get the top words?'] },
  { question: 'A report adds up to a different total than the database. How do you track down the difference?', guide: 'Compare a small slice, check filters, duplicates, time zones and rounding.', criteria: ['Isolates the cause', 'Checks assumptions'], followUps: ['How do you prevent it recurring?'] }
];

const TECH: ((s: string, level: Level) => QItem)[] = [
  (s, l) => ({ question: l === 'fresher' ? `Explain the basic idea of ${s} in your own words.` : `Explain ${s} to someone new to it, then tell me where it goes wrong in practice.`, guide: `Accurate, plain explanation of ${s}. Prefer a short example to a memorised definition.`, criteria: ['Accurate', 'Clear', 'Gives an example'], followUps: [`Where have you used ${s}?`] }),
  (s) => ({ question: `Describe a project or task where you used ${s}. What did you build and what was your part?`, guide: 'A specific project with their own decisions. Probe the details to check it is their work.', criteria: ['Specific', 'Own contribution', 'Depth when probed'], followUps: ['What was the hardest problem and how did you solve it?', 'What would you change now?'] }),
  (s) => ({ question: `What are common mistakes people make with ${s}, and how do you avoid them?`, guide: 'Practical, experience-based answers rather than a list copied from a tutorial.', criteria: ['Practical', 'Has seen real issues'], followUps: ['How would you spot that mistake in a code review?'] }),
  (s) => ({ question: `Suppose something using ${s} stops working in production. How do you debug it?`, guide: 'Reproduce, read logs and errors, narrow down the cause, fix, then prevent.', criteria: ['Systematic', 'Uses tools', 'Prevents recurrence'], followUps: ['What would you log to make this easier next time?'] }),
  (s, l) => ({ question: l === 'senior' || l === 'mid' ? `What trade-offs would you weigh when choosing ${s} for a new project?` : `Why would you choose ${s} for a small project, and when would you not?`, guide: 'Names real alternatives and the situations each suits.', criteria: ['Considers alternatives', 'Reasons clearly'], followUps: ['How would your choice change at ten times the scale?'] }),
  (s) => ({ question: `How do you test work that depends on ${s}?`, guide: 'Mentions unit and integration tests, test data and what is hard to test.', criteria: ['Has a testing approach', 'Realistic'], followUps: ['What would you not bother testing?'] }),
  (s, l) => ({ question: l === 'fresher' ? `What would you like to learn next about ${s}?` : `How do you keep your ${s} knowledge current and share it with a team?`, guide: 'Shows continued learning and sensible sources.', criteria: ['Learns actively'], followUps: [] })
];

function hash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) { h ^= input.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function pick<T>(items: T[], n: number, seed: string): T[] {
  const keyed = items.map((it, i) => ({ it, k: hash(`${seed}:${i}`) })).sort((a, b) => a.k - b.k);
  return keyed.slice(0, n).map((x) => x.it);
}

/** A deterministic set of questions. The same inputs give the same set, so it can be saved and exported without surprises. */
export function generateQuestions(input: { role: string; level: Level; type: QType; skills: string[]; count: number }): QItem[] {
  const seed = `${input.role}|${input.level}|${input.type}|${input.skills.join(',')}`;
  if (input.type === 'hr') return pick(HR, input.count, seed);
  if (input.type === 'behavioural') return pick(BEHAVIOURAL, input.count, seed);
  if (input.type === 'situational') return pick(SITUATIONAL, input.count, seed);
  if (input.type === 'problem-solving') return pick(PROBLEM, input.count, seed);
  const subjects = input.skills.length ? input.skills : [input.role];
  const out: QItem[] = [];
  const pool = subjects.flatMap((s, si) => pick(TECH.map((f, fi) => ({ f, fi })), TECH.length, `${seed}:${s}`).map((t, k) => ({ s, si, k, f: t.f })));
  // Round-robin over the skills so every skill gets questions before any gets a second.
  const bySkill = subjects.map((s) => pool.filter((p) => p.s === s).sort((a, b) => a.k - b.k));
  for (let round = 0; out.length < input.count && round < TECH.length; round++) {
    for (const list of bySkill) {
      const next = list[round];
      if (next && out.length < input.count) out.push(next.f(next.s, input.level));
    }
  }
  return out;
}
