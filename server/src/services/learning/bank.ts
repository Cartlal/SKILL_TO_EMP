/**
 * Pressure checks: the questions that decide whether a learning topic counts as completed.
 *
 * Every check is a short scene with a deadline, then a second stage that changes the facts
 * (a twist) with less time. None is multiple choice: the learner writes what they would do and
 * why, and the rubric ticks are scored by the same evaluator as every other explanation.
 *
 * `{topic}` is replaced by the title of the topic the learner just studied, so the answer has to
 * connect the scene to that topic. Two checks per category: a retry gets the other one.
 */

export interface BankCriterion {
  criterion: string;
  description: string;
}

export type CheckKind = 'scenario' | 'estimate' | 'spot-the-flaw' | 'prioritise';

export interface PressureCheck {
  /** Stable id, stored on every attempt: `<category order>-<a or b>`. */
  id: string;
  /** 1 to 25: the order of the category in `seed/learning/topics.json`. */
  categoryOrder: number;
  kind: CheckKind;
  prompt: string;
  twist: string;
  /** Seconds allowed for stage 1 and stage 2. */
  seconds: [number, number];
  stage1: BankCriterion[];
  stage2: BankCriterion[];
}

const S1 = ['First move', 'Reason from the topic', 'Risk or check'] as const;
const S2 = ['Adapts', 'Holds the line'] as const;

const SECONDS: Record<CheckKind, [number, number]> = {
  scenario: [240, 120],
  estimate: [300, 150],
  'spot-the-flaw': [240, 120],
  prioritise: [240, 120]
};

function make(
  id: string,
  kind: CheckKind,
  prompt: string,
  twist: string,
  s1: [string, string, string],
  s2: [string, string]
): PressureCheck {
  return {
    id,
    categoryOrder: Number.parseInt(id, 10),
    kind,
    prompt,
    twist,
    seconds: SECONDS[kind],
    stage1: S1.map((criterion, i) => ({ criterion, description: s1[i] as string })),
    stage2: S2.map((criterion, i) => ({ criterion, description: s2[i] as string }))
  };
}

export const PRESSURE_CHECKS: PressureCheck[] = [
  // 1 Foundational Literacy and Thinking
  make('1-a', 'scenario',
    'Your supervisor hands you a two-page vendor contract. Sign today and keep a 10 percent discount, or lose it. You have just studied "{topic}". Say how you go through the document, what you check first, and what you will not agree to without proof.',
    'The vendor calls: three other buyers are waiting and the discount ends in 30 minutes. One clause you flagged is still unclear.',
    ['Names a concrete way to read or test the document or the claim, not just "read it carefully".', 'Links the method to the studied topic with a reason.', 'Names what could be wrong or missing and how to check it.'],
    ['Changes the plan for the new time pressure without dropping the unclear clause.', 'Says what they will not agree to, or what they will ask in writing first.']),
  make('1-b', 'estimate',
    'A shop owner says sales rose "by 40 percent" after a discount. Last month: 250 sales at 80 rupees each. This month: 300 sales at 72 rupees each. Using what you just learned about "{topic}", work out whether sales and revenue really rose by 40 percent. Show your working.',
    'The owner adds: each item costs 60 rupees to buy, in both months. Is the discount helping profit? Redo your numbers.',
    ['States that sales rose 20 percent and revenue rose about 8 percent (20,000 to 21,600), so 40 percent is wrong.', 'Shows the calculation steps instead of only the result, and ties them to the topic.', 'Names what else the claim leaves out (costs, period, what "sales" means).'],
    ['Recomputes profit: 5,000 last month against 3,600 this month, so profit fell.', 'Concludes the discount is not helping profit and says what they would test next.']),

  // 2 Communication and Language
  make('2-a', 'scenario',
    'A customer writes: "Third time my order is late. Cancel everything and refund me." You have four minutes to write the reply you would actually send. Use what you studied about "{topic}". Write the message itself.',
    'Your manager reads the draft: the refund policy only allows refunds after 7 days, and it is day 5. Rewrite the key lines.',
    ['Contains a real message addressed to the customer, not advice about writing one.', 'Names the specific problem and gives a concrete next step with a time.', 'Tone and structure show the studied topic in a visible choice.'],
    ['Keeps the promise inside the refund policy, with no false promise.', 'Rewrites specific lines instead of saying "I would be more polite".']),
  make('2-b', 'spot-the-flaw',
    'A trainee sent this to a team of twelve: "Hi all, the thing from yesterday needs doing ASAP pls, whoever can. Client is upset. Thx." Using "{topic}", list what is wrong and rewrite it so that one named person knows what to do and by when.',
    'Two people reply "on it" and one asks "which thing?". Repair the thread in two lines.',
    ['Finds at least three real faults (no owner, no deadline, no named task, vague "thing").', 'Explains each fault using the studied topic.', 'The rewrite names one owner, one task and one time.'],
    ['Two lines that stop the duplicated work and answer the question.', 'Keeps a calm, clear tone without blaming anyone.']),

  // 3 Digital and Computer Literacy
  make('3-a', 'scenario',
    'At 5:50 pm an email from "IT-Support" says your account locks in 10 minutes unless you click a link and enter your password. You have four minutes. Using "{topic}", say what you check, what you do, and whom you tell.',
    'You already clicked the link on your phone but did not type anything. What now, in order?',
    ['Names concrete checks (sender address, where the link really goes) and does not use the link.', 'Connects the checks to the studied topic.', 'Reports it through a real channel instead of only ignoring it.'],
    ['Gives ordered steps: stop, check the phone, change the password if in doubt, report.', 'Does not hide the click or blame themselves; says who must know.']),
  make('3-b', 'prioritise',
    'Your laptop shows: low storage, fourteen browser tabs, a pending update, a backup three weeks old, and a presentation due in 90 minutes. Using "{topic}", rank what you do before the presentation and what you postpone, and defend the order.',
    'The laptop restarts for the update by itself and the file now says "recovered". What do you check first?',
    ['Puts protecting the presentation file first (copy or save elsewhere) before anything else.', 'Uses the studied topic to justify the order.', 'Names a risk of the update or cleanup and how to limit it.'],
    ['Checks the recovered file against the saved copy before presenting.', 'Has a fallback if the file is damaged.']),

  // 4 Technical Career Foundations
  make('4-a', 'scenario',
    'You inherit a half-working script from a colleague who left. About 1 in 20 records comes out wrong. You have five minutes. Using "{topic}", describe how you find the cause without rewriting everything.',
    'You find that the bad records were all entered on Mondays. What do you test next and what do you tell your lead?',
    ['Starts by reproducing the fault on a small case and keeping the original.', 'Uses the studied topic to choose what to look at.', 'Says how they will know the cause is found, not guessed.'],
    ['Forms a test about Monday data (format, date, shift, source) rather than a vague guess.', 'Tells the lead what is known, unknown and the next step.']),
  make('4-b', 'scenario',
    'Your lead asks how long a small change will take. You know it touches three parts you have never seen. Four minutes. Using "{topic}", give an honest answer: what you commit to, what you ask first, and how you reduce the unknowns.',
    'The lead says: "Just give me a number, one day or two?" Say what you answer and what you refuse to promise.',
    ['Separates what is known from what is not, and commits only to the known part.', 'Uses the studied topic to explain a way to reduce the unknowns.', 'Names a first question or a small spike to do.'],
    ['Gives a range or a conditional number with its condition instead of a bare guess.', 'Refuses a promise that cannot be kept, politely.']),

  // 5 Software and IT Specialisations
  make('5-a', 'scenario',
    'Production incident: after your 4 pm release, 1 in 10 users see an error page. You have five minutes before the customer call. Using "{topic}", say what you check first, what you decide about rolling back, and what you tell the call.',
    'The logs show errors only for users whose saved address is longer than 100 characters. Your release added a field. What now?',
    ['Checks the release change and the error logs first, and decides on rollback with a stated reason.', 'Uses the studied topic in the diagnosis or the decision.', 'Names a risk of rolling back or of waiting.'],
    ['Links the 100-character finding to the new field and picks a fix or a rollback.', 'Says what they tell the customer: facts, impact, next update time.']),
  make('5-b', 'spot-the-flaw',
    'A teammate\'s pull request for a login feature stores the password exactly as sent, logs the whole request body "for debugging", and skips tests "to save time". Four minutes. Using "{topic}", review it: what you flag, in what order, and what you would still approve.',
    'The teammate says the demo is tomorrow and asks you to approve now and fix later. Reply.',
    ['Flags plain-text password storage and logging of secrets as blocking, and in front of the test gap.', 'Explains the harm using the studied topic.', 'Says what part is fine or can wait.'],
    ['Declines to approve the unsafe parts and offers a quick safe alternative for the demo.', 'Stays respectful and specific.']),

  // 6 Data, Mathematics and Analytical Skills
  make('6-a', 'estimate',
    'A report says complaints fell from 200 to 150, "a 25 percent improvement". A footnote says customers fell from 1,000 to 600 over the same period. Using "{topic}", judge the claim with numbers.',
    'The manager says: "Complaints per 100 customers is not how we measure." Offer one fair measure and say what you would still need to know.',
    ['Computes the rate: 20 per 100 customers before and 25 per 100 after, so it got worse.', 'Explains why raw counts mislead here, using the studied topic.', 'Names another explanation (customer mix, period, definition of a complaint).'],
    ['Proposes a defensible measure (per customer, per order) and defends it.', 'Names the missing data instead of asserting an answer.']),
  make('6-b', 'scenario',
    'You get 40 survey replies, 31 of them from one college, and are asked: "Do students prefer online classes?" Four minutes. Using "{topic}", say what you can and cannot claim, and what you do before reporting.',
    'The deadline moves up by an hour and the manager wants one sentence. Write it.',
    ['Says the sample is small and from one place, so the claim cannot cover all students.', 'Uses the studied topic to explain the limit.', 'Names a concrete step (more colleges, weighting, wording check).'],
    ['Writes one honest sentence that includes the limit.', 'Does not inflate the claim to please the manager.']),

  // 7 Business and Organisational Knowledge
  make('7-a', 'estimate',
    'A bakery earns 1,20,000 rupees a month and spends 1,05,000 on ingredients, rent and wages. The owner wants to hire a second baker for 18,000. Five minutes. Using "{topic}", say whether to hire, what you need to know, and what you would test.',
    'The owner says orders are rising and a rival nearby has closed. What number would convince you, and how do you check it within 30 days?',
    ['States the current profit is 15,000 and that hiring leaves a loss of 3,000 unless revenue grows.', 'Uses the studied topic in the reasoning.', 'Names what is unknown (extra orders, capacity limit, prices).'],
    ['Gives a number (extra revenue needed, about 3,000 or more a month) and a 30-day check.', 'Keeps the decision conditional on that evidence.']),
  make('7-b', 'scenario',
    'Two departments blame each other for late deliveries: sales promises dates without asking operations, and operations never shares its capacity. Four minutes. Using "{topic}", say what you change first and why.',
    'The director says: no new meetings and no new software. What is left?',
    ['Picks one first change at the point where the dates are promised.', 'Uses the studied topic to explain why that change comes first.', 'Names how they will see whether lateness falls.'],
    ['Finds a no-meeting, no-software change (a shared sheet, a rule, a handover step).', 'Keeps one measurable target.']),

  // 8 Non-Technical Professional Skills
  make('8-a', 'scenario',
    'You and a teammate share a deliverable due Friday. It is Thursday noon, they have not started and say "I am swamped". Four minutes. Using "{topic}", say what you do in the next hour and what you say to them.',
    'They snap: "Do not tell me how to do my job. Tell the manager if you want." Reply in one or two lines.',
    ['Splits or clarifies the work and the deadline in concrete terms.', 'Uses the studied topic in what they say or do.', 'Names the risk if nothing changes and when they will escalate.'],
    ['Replies calmly with facts, not blame.', 'Keeps the deadline and the shared plan in view.']),
  make('8-b', 'prioritise',
    'Your Monday: a client call at 11, a report due at 5 that is half done, a colleague who has asked for help twice, and a manager who "wants a quick word". Four minutes. Using "{topic}", plan the day and name what you drop.',
    'At 2 pm the manager adds an urgent two-hour task. Re-plan, and say what you tell the client and the colleague.',
    ['Puts the fixed commitments (call, deadline) in the plan with times.', 'Uses the studied topic to justify the order.', 'Names what is dropped or delegated, openly.'],
    ['Re-plans with the two-hour task and says which thing slips.', 'Tells the client and colleague early, with a new time.']),

  // 9 Employability and Career Development
  make('9-a', 'scenario',
    'A recruiter calls: interview tomorrow at 10. Your CV has a 14-month gap, one project, and no experience in the role\'s main tool. Four minutes. Using "{topic}", say how you prepare tonight and how you handle the gap.',
    'The interviewer opens: "Why should we hire you over someone with experience?" Answer in four sentences.',
    ['Gives a concrete plan for tonight (the project, the tool basics, questions to ask).', 'Uses the studied topic in the preparation.', 'Prepares an honest, short answer for the gap.'],
    ['Answers with evidence (the project, learning speed) instead of claiming experience.', 'Does not run down other candidates.']),
  make('9-b', 'spot-the-flaw',
    'A CV says: "Hardworking, team player, good communication. Worked on many projects. Knows computers." Four minutes. Using "{topic}", rewrite the top four lines with evidence. Use placeholders where a fact is missing; do not make facts up.',
    'The recruiter points at one project and asks: "What exactly did you do, and what went wrong?" Answer.',
    ['Replaces claims with specific, checkable details or clear placeholders.', 'Explains the choices using the studied topic.', 'Notes what evidence to gather (links, numbers, names).'],
    ['Describes their own part and a real problem with how it was handled.', 'Does not exaggerate; admits limits.']),

  // 10 Interview and Assessment Preparation
  make('10-a', 'scenario',
    'In a technical interview you are asked something you do not know. Four minutes. Using "{topic}", write what you say, in order.',
    'They give a hint and you still do not get it. They say: "Two minutes left." What do you do with them?',
    ['Says honestly that they do not know, then shows how they would work it out.', 'Uses the studied topic in the approach.', 'Names an assumption they check aloud.'],
    ['Uses the hint and reasons step by step instead of freezing or guessing.', 'Ends by summarising what they would do next.']),
  make('10-b', 'scenario',
    'Group discussion on "AI will take more jobs than it creates." You are the fourth speaker and three people already made your point. Four minutes. Using "{topic}", write your 60-second contribution.',
    'A loud participant interrupts and misquotes you. Respond without raising your voice.',
    ['Adds a new point or angle instead of repeating the others.', 'Uses the studied topic to support it with a reason or an example.', 'Names a counterpoint or limit.'],
    ['Corrects the misquote calmly and returns to the point.', 'Stays brief and respectful.']),

  // 11 Financial Literacy
  make('11-a', 'estimate',
    'Your first salary of 22,000 rupees arrives. A cousin wants you to put 15,000 into a scheme that "doubles money in 6 months, guaranteed". Rent is 6,000 and food and travel are 7,000. Five minutes. Using "{topic}", say what you do with this month\'s money and the first questions you ask your cousin.',
    'The cousin shows a messaging group full of payout screenshots and says the offer closes tonight.',
    ['Notices that 13,000 is spent on fixed costs, leaving 9,000, so 15,000 is not even available.', 'Uses the studied topic, and treats a guaranteed doubling as a warning sign.', 'Asks for the registration, who pays the returns, and how to withdraw.'],
    ['Treats screenshots and urgency as pressure, not proof.', 'Keeps an emergency amount and does not commit money they need.']),
  make('11-b', 'estimate',
    'A loan app offers 30,000 rupees instantly; you repay 36,000 after 3 months. Four minutes. Using "{topic}", work out the real cost and decide.',
    'The app adds a 1,500 processing fee taken upfront. Redo the numbers.',
    ['States the cost is 6,000 on 30,000: 20 percent in 3 months, about 80 percent a year (simple).', 'Uses the studied topic to compare with other ways of getting money.', 'Names what else to check (late fees, who the lender is).'],
    ['Recomputes: you receive 28,500 and repay 36,000, so the cost is 7,500, about 26 percent in 3 months.', 'Reaches a clear decision and an alternative.']),

  // 12 Personal Management and Independent Living
  make('12-a', 'scenario',
    'You moved to a new city for a job. The night before your first day your bag with ID, wallet and phone is stolen. Four minutes. Using "{topic}", list what you do, in order, tonight and tomorrow morning.',
    'Your landlord wants this month\'s rent by tomorrow and your bank app needs the stolen phone for the one-time code. Fix the order.',
    ['Starts with blocking cards, SIM and accounts and filing a report, in a sensible order.', 'Uses the studied topic in the plan.', 'Tells the employer early with a realistic plan for day one.'],
    ['Reorders to handle the bank and rent issue, for example by contacting the bank and landlord directly.', 'Keeps the first-day commitment.']),
  make('12-b', 'prioritise',
    'Your week: an exam on Friday, shift work on four evenings, laundry, groceries, a friend\'s wedding on Saturday, and you feel unwell. Four minutes. Using "{topic}", build a realistic plan and say what you drop.',
    'You get a fever on Wednesday night. What changes?',
    ['Gives a plan with times that fits the shifts and the exam.', 'Uses the studied topic to choose what to protect.', 'Names what is dropped on purpose.'],
    ['Re-plans: rest, tell the employer early, move or cut something, protect the exam.', 'Does not pretend nothing changed.']),

  // 13 Health, Wellbeing and Safety
  make('13-a', 'scenario',
    'In a workshop a coworker has a deep cut and is bleeding heavily. You are the only one with first-aid training and others are shouting. Four minutes. Using "{topic}", say in order what you do and what you tell others to do.',
    'The ambulance says 20 minutes away and the coworker becomes pale and dizzy. What changes?',
    ['Gives clear, ordered steps: call for help, press on the wound, keep the person still.', 'Uses the studied topic in the steps.', 'Gives other people specific jobs.'],
    ['Adapts for faintness (lie down, keep pressing, keep warm, watch them).', 'Keeps the emergency services informed.']),
  make('13-b', 'scenario',
    'For two weeks you have worked 12-hour days and slept four hours, and you notice you are irritable and making mistakes. Four minutes. Using "{topic}", say what you do this week and what you tell your manager.',
    'Your manager says: "Everyone is tired. The deadline stays." Reply.',
    ['Names specific changes this week (sleep, breaks, workload) and one measurable step.', 'Uses the studied topic.', 'Notes warning signs and when to seek help.'],
    ['Replies with facts about errors and risk and offers a workable option.', 'Does not just agree or just refuse.']),

  // 14 Civic, Legal and Social Awareness
  make('14-a', 'scenario',
    'Your landlord keeps your 30,000 rupee deposit "for painting" with no receipt and no notice. Five minutes. Using "{topic}", say what you do first, in writing, and what records you gather.',
    'He says the agreement lets him deduct "anything he wants" and you signed it. What now?',
    ['Starts with a written request that states the amount, the date and asks for an itemised list.', 'Uses the studied topic to name a right or a process.', 'Lists records to gather (agreement, payment proof, photos, messages).'],
    ['Reads the clause for reasonableness and keeps to a written, dated process.', 'Names the next official step without threats.']),
  make('14-b', 'scenario',
    'A viral post says: "New rule: everyone must link X to Y by Friday or lose benefits." It is forwarded in your family group. Four minutes. Using "{topic}", say how you check it and what you post.',
    'Your uncle says: "I trust it, it is from a government employee." Reply respectfully.',
    ['Checks an official source directly instead of the forward.', 'Uses the studied topic.', 'Posts a short reply that corrects without mocking.'],
    ['Responds to the uncle kindly with a source he can open.', 'Keeps to what is verified.']),

  // 15 Design, Media and Creative Skills
  make('15-a', 'scenario',
    'A client says of your poster: "Make it pop, bigger logo, more colours, but keep it clean." Deadline tonight. Four minutes. Using "{topic}", say what you ask and what you change.',
    'The client then says: "I do not know what I want, just try again." How do you stop the loop?',
    ['Asks two or three pointed questions about the goal and the audience.', 'Uses the studied topic to choose a concrete change.', 'Notes the contradiction in "more colours but clean" and handles it.'],
    ['Offers two clear options and asks for a choice.', 'Sets a limit on revisions politely.']),
  make('15-b', 'spot-the-flaw',
    'A student event poster has five fonts, light-grey text on white, the date in a small corner, and a blurry stretched logo. Four minutes. Using "{topic}", give the three fixes in order of impact.',
    'You can change only one thing before printing in 10 minutes. Which, and why?',
    ['Finds the real faults (too many fonts, low contrast, buried date, stretched logo).', 'Explains impact using the studied topic.', 'Orders fixes by what the reader needs first.'],
    ['Chooses one change, most likely the date or the contrast, and justifies it.', 'Says what they would leave for next time.']),

  // 16 Sales, Marketing and Customer-Facing Skills
  make('16-a', 'scenario',
    'A customer says your product is 30 percent more expensive than a competitor and starts to leave. Four minutes. Using "{topic}", write what you say next.',
    'They say: "Give 20 percent off right now or I walk." Your limit is 5 percent. Reply.',
    ['Asks what they are comparing before answering the price.', 'Uses the studied topic to show value or fit.', 'Does not argue or attack the competitor.'],
    ['Holds the 5 percent limit and offers something else of value.', 'Accepts that the customer may leave and stays polite.']),
  make('16-b', 'scenario',
    'A cafe has a 10,000 rupee budget, two weeks, and slow weekdays. Four minutes. Using "{topic}", say how you spend it and how you will know it worked.',
    'After a week, 400 people liked the post but 3 used the offer. What do you change?',
    ['Splits the budget across specific actions with a target.', 'Uses the studied topic to choose the audience or message.', 'Names a measure (redemptions, walk-ins) set before the start.'],
    ['Sees that likes are not sales and changes the offer, place or message.', 'Re-allocates money based on what happened.']),

  // 17 Manufacturing, Engineering and Operations
  make('17-a', 'scenario',
    'On your line 3 percent of parts now fail inspection, up from 1 percent this week. Five minutes. Using "{topic}", say what you check first and what you do with the parts made since.',
    'The defects began when a new batch of material arrived on Monday. The supervisor wants to keep running to meet the order. Argue your position.',
    ['Contains suspect parts and checks what changed since the rise.', 'Uses the studied topic.', 'Says how they confirm the cause with a small test.'],
    ['Argues with data for stopping or sorting the Monday batch.', 'Offers a way to keep part of the order moving safely.']),
  make('17-b', 'estimate',
    'A machine needs 2 hours of maintenance, and a rush order due in 3 hours needs the same machine for 2.5 hours. Four minutes. Using "{topic}", decide and justify.',
    'The vibration sensor is also reading higher than usual. Update the decision.',
    ['Notices both cannot fit: 4.5 hours needed in 3.', 'Uses the studied topic to compare risks.', 'Names options (delay the order, partial order, outsource, shorten maintenance).'],
    ['Takes the sensor into account and does not run the machine unsafely.', 'Informs the customer with a realistic new time.']),

  // 18 Education, Research and Knowledge Work
  make('18-a', 'scenario',
    'You must brief your team in 10 minutes on something you did not know yesterday. You found three sources and two contradict each other. Four minutes. Using "{topic}", say how you decide what to say.',
    'Someone challenges: "Where did that number come from?" Answer.',
    ['Weighs the sources by reliability and date, and states which one they lean on.', 'Uses the studied topic.', 'Is open about the disagreement in the briefing.'],
    ['Names the exact source and how far they trust it.', 'Says what they cannot yet claim.']),
  make('18-b', 'spot-the-flaw',
    'A study you want to cite surveyed 25 people from one class and concludes "students everywhere prefer X". Four minutes. Using "{topic}", say what you can honestly cite and how you would word it.',
    'Your supervisor wants the stronger claim in the headline. Respond.',
    ['Identifies the small, single-group sample and the overreach.', 'Uses the studied topic.', 'Words a claim that matches the evidence.'],
    ['Pushes back with a reason and offers a defensible headline.', 'Does not just give in or refuse.']),

  // 19 AI, Automation and the Future of Work
  make('19-a', 'scenario',
    'An AI tool drafted a client summary that includes a statistic and a quote you cannot find anywhere. It is due in 20 minutes. Four minutes. Using "{topic}", say what you do.',
    'The client says: "We loved the statistic, send the source." Reply.',
    ['Treats the statistic and quote as unverified and checks or removes them.', 'Uses the studied topic.', 'Does not invent a source.'],
    ['Tells the client the truth and offers a verified alternative.', 'Keeps their own responsibility for the content.']),
  make('19-b', 'scenario',
    'Your team wants to automate invoice approval. You notice 5 percent of invoices come in unusual formats. Four minutes. Using "{topic}", say what you automate, what stays human, and how you check it.',
    'A month in, the system approves a duplicate invoice worth 2 lakh rupees. What now, in order?',
    ['Automates the regular cases and keeps unusual ones for a person.', 'Uses the studied topic to justify the split.', 'Sets a check (sample review, duplicate rule, limit).'],
    ['Gives ordered steps: stop or recover the payment, find the gap, fix the rule.', 'Reports it openly.']),

  // 20 Entrepreneurship and Innovation
  make('20-a', 'scenario',
    'You want to sell home-cooked tiffins to office workers. You have 15,000 rupees and three weeks. Five minutes. Using "{topic}", say what the smallest test is and what result means go or stop.',
    'On day 5 you have 4 orders and 2 complaints about late delivery. Continue, change or stop?',
    ['Describes a small, cheap test with a number that would count as success.', 'Uses the studied topic.', 'Names the riskiest assumption being tested.'],
    ['Decides with reasons and one change to try (timing, route, menu).', 'Sticks to the success measure set earlier.']),
  make('20-b', 'scenario',
    'An investor asks: "Why will a bigger company not copy this in six months?" Four minutes. Using "{topic}", answer honestly.',
    'The investor asks: "What would make you quit this?" Answer in two sentences with a number.',
    ['Gives a real answer (speed, access, relationships, cost) and admits where it is weak.', 'Uses the studied topic.', 'Does not claim "no competition".'],
    ['Names a specific, measurable quit condition.', 'Is direct and short.']),

  // 21 Global and Intercultural Readiness
  make('21-a', 'scenario',
    'A remote teammate in another country goes quiet on calls, says "yes" to everything and misses deadlines. Four minutes. Using "{topic}", say what could be going on and what you try.',
    'Their manager says: "That is just how they are." What do you do with that?',
    ['Offers more than one possible cause (language, hierarchy, unclear asks) and a way to test them.', 'Uses the studied topic.', 'Changes how they ask (written, specific, a check-back).'],
    ['Does not accept a stereotype; asks for specifics and agrees on a plan.', 'Keeps the deadline in view.']),
  make('21-b', 'scenario',
    'A client meeting is at 9 am their time. You are 4.5 hours ahead, and a public holiday you did not know about falls that day. Four minutes. Using "{topic}", fix the plan and write the message.',
    'They reply "any time works" but do not confirm. Interpret it and act.',
    ['Converts the time zones correctly and proposes a specific new slot.', 'Uses the studied topic.', 'Writes a courteous message that acknowledges the holiday.'],
    ['Reads "any time works" as unconfirmed and sends a clear, specific proposal.', 'Asks for a yes in a way that is easy to give.']),

  // 22 Practical Projects and Experience
  make('22-a', 'scenario',
    'You have three weeks to build a small project to show recruiters. Four minutes. Using "{topic}", say what you build, what you cut, and what the proof is at the end.',
    'In week 2 you are stuck on a core piece. Cut or push through? Decide with reasons.',
    ['Picks a small scope with a clear finish and a week-by-week outline.', 'Uses the studied topic.', 'Says what proof a recruiter will see (link, demo, tests, write-up).'],
    ['Decides using time left and the value of the piece.', 'Keeps a working version to show.']),
  make('22-b', 'spot-the-flaw',
    'A recruiter opens your repository: no README, one 400-line file, no tests, and a last commit called "final final2". Four minutes. Using "{topic}", say what you fix in the next hour, in order.',
    'They ask: "What would you do differently if 1,000 people used it?" Answer.',
    ['Starts with the README and a clear run step before anything else.', 'Uses the studied topic.', 'Says what they leave, with reasons.'],
    ['Names real concerns (data, errors, speed, security) and one first change.', 'Is honest about what they have not done.']),

  // 23 Industry Awareness
  make('23-a', 'scenario',
    'In an interview you are asked: "Pick one industry, tell us one change threatening it and one opportunity." Four minutes. Using "{topic}", answer and say how you would verify it.',
    'The interviewer says: "That is already in the news. Tell me something less obvious." Respond.',
    ['Gives one specific threat and one specific opportunity.', 'Uses the studied topic.', 'Says how they would check or follow the claim.'],
    ['Offers a less obvious point with a reason.', 'Does not bluff beyond what they know.']),
  make('23-b', 'scenario',
    'You applied to a company. Two reviews say overtime is unpaid, and an official page calls it a "great workplace". Four minutes. Using "{topic}", say how you decide whether to join.',
    'The offer expires tomorrow with a salary 15 percent higher than your other offers. Decide, and say what you ask for in writing.',
    ['Weighs the sources and does not take any one as the truth.', 'Uses the studied topic.', 'Lists questions to ask (hours, overtime pay, contract).'],
    ['Decides with reasons and asks for the overtime terms in writing.', 'Does not let the deadline replace the check.']),

  // 24 Professional Tools To Recognise
  make('24-a', 'scenario',
    'A new team uses four tools you have not used: a tracker, a chat app, a shared drive and a version tool. First day. Four minutes. Using "{topic}", say how you become useful within a week without breaking anything.',
    'You accidentally delete a shared file. What do you do in the next ten minutes?',
    ['Gives a safe order for learning (read first, ask, small tasks).', 'Uses the studied topic.', 'Names what they will not touch yet.'],
    ['Tells the owner at once and tries to recover it (bin, history).', 'Does not hide it.']),
  make('24-b', 'scenario',
    'You must choose between a spreadsheet and a database to track 5,000 customer orders edited by three people. Four minutes. Using "{topic}", choose and justify with the risks.',
    'Two people edit the same row at once and one change is lost. Redesign minimally.',
    ['Makes a clear choice and names the main risk of the other option.', 'Uses the studied topic.', 'Says how data is kept correct (rules, backups, ownership).'],
    ['Adds a small fix (one editor per row, locking, history, or moving to a database).', 'Explains the cost of the fix.']),

  // 25 Ethics, Trust and Professional Responsibility
  make('25-a', 'scenario',
    'Your manager asks you to backdate a record by two days so a deadline looks met. Four minutes. Using "{topic}", say what you say and do.',
    'He says: "It is harmless, everyone does it. Do it or I will give your work to someone else." Respond.',
    ['Declines to falsify and says so plainly, with an alternative.', 'Uses the studied topic.', 'Names who to tell or what to record.'],
    ['Holds the position under pressure without threats.', 'Offers a truthful way to report the delay.']),
  make('25-b', 'scenario',
    'You notice a colleague has been sharing a customer list with a friend\'s business. Four minutes. Using "{topic}", say what you do first, what you do not do, and whom you tell.',
    'The colleague finds out and says: "I covered for you when you were late." Respond.',
    ['Starts by checking the facts and the policy, not accusing.', 'Uses the studied topic.', 'Reports it through the right channel and keeps it confidential.'],
    ['Separates the favour from the duty to report.', 'Stays calm and does not bargain.'])
];

/** Checks for one category, in a stable order. */
export function checksForCategory(categoryOrder: number): PressureCheck[] {
  return PRESSURE_CHECKS.filter((c) => c.categoryOrder === categoryOrder);
}
