# Dynamic questions

Which questions are written by the model on demand, which are fixed, how generated ones are kept honest, and how to turn generation off.

## 1. What is dynamic and what is not

| Question source | How it is made | Served by |
|---|---|---|
| Project code questions ("prove your project") | Written by the model from the learner's own repository code. Fixed templates are the fallback per question | `POST /projects`, `POST /projects/:id/rescan`, `GET /projects/:id` |
| Learning pressure checks | Written by the model for the studied topic (three scenes per topic, cached). The 50 written scenes are the fallback | `POST /learning/topics/:slug/check` |
| Explanation scoring | Always model ticks with a keyword fallback (existing) | every answer route |
| Follow-up on the learner's own code (spot check) | The line is picked by rule from the learner's code; the question text is a fixed form | `GET /spot-checks/:id` |
| Code challenges with hidden tests | Written by the model on request from an admin, verified by the server, approved by a person, then added to the bank (section 5). The existing bank and per-learner variants stay | `POST /admin/challenges/generate` and the review routes; learners get them through `POST /assessments` |
| Kit items | Fixed (published kit) | `GET /assessments/:id/next` |
| Live change task in a project | One fixed task with hidden tests. Not generated | `POST /projects/:id/live-change/start` |

Why code challenges are never served straight from the model: they are graded by hidden tests, and a wrong test fails an honest learner who cannot tell the test is wrong. So a generated task is verified by the server and approved by a person before any learner can get it. Written questions are graded by a rubric, so they can go live without that step. The live change task stays fixed because its tests also depend on the sample repository.

## 2. Project questions

Flow in `projectService.analyse`:

1. The reader finds the learner's functions and picks three (one async that writes, one that writes, the longest). Each is a snippet of up to 14 lines.
2. One model call receives the three snippets in `<snippet>` tags and returns one question per snippet.
3. A question is kept only if it passes `checkProjectReply` (validate.ts): 30 to 420 characters, not multiple choice, and it names an identifier that really appears in that snippet. This is the grounding check: a generic question that could be asked of any code is rejected.
4. A question that is rejected, or a failed call, keeps the fixed template for that question. Each question carries `source` (`ai` or `template`) so the client can say who asked it.
5. The result is cached by a hash of the snippets: the same code is asked the same way every time; changed code gets new questions.

The rubric stays fixed (explains the flow, names a failure or edge case, gives a reason) so scoring is comparable between learners. The model writes only the question text. Learner code is passed as data and the prompt tells the model to ignore instructions inside it.

Example from the sample repository: "In updateStock, what happens if two concurrent requests call this function simultaneously for the same item ID with negative changes that together exceed the current stock?"

## 3. Learning checks

Flow in `learningService.startCheck`:

1. `variant = (hash(learner, topic) + failed checks) % 3`. Neighbours start on different scenes, and every failure moves to the next one.
2. `generator.learningCheck(topic, variant)` returns a cached scene for `learning:<slug>:<variant>`, or asks the model for one: category and topic in, a scene with real figures and a deadline feeling, a twist, a three-criterion rubric for stage 1 and two for stage 2, each criterion with concrete facts from the scene.
3. `checkLearningReply` accepts it only if the shape is exact, it is not multiple choice, it asks for writing (write, explain, decide, rank, reply and similar), and the scene is about the topic (the first five letters of a word of the topic title appear).
4. If generation is off, slow, overloaded or rejected, the written bank scene for the category is used (`pickCheck`).
5. The question as asked, with its rubric, is stored on the check (`def`, `source`). Scoring uses exactly what the learner saw, even if the cache changes later.

Timing is set by kind (scenario 240 and 120 seconds, estimate 300 and 150), not by the model, so a generated question cannot make the check easier by giving more time.

## 4. Safeguards common to both

- Cache: collection `generatedquestions` keyed by hash, so one topic or code is asked the same way and the model is called once.
- One retry after 1.2 seconds on a 503 or 429, then the fallback.
- Topic names and learner code are data in the prompt; instructions inside them are ignored. Output is validated, never trusted.
- Generated rubrics are used for scoring, but the quote check still applies: a tick needs a quote that is really in the learner's answer.
- `GENERATE_QUESTIONS=false` in `server/.env` turns generation off and uses only written questions. With no `GEMINI_API_KEY` it is off automatically.
- Costs: one call per new topic scene, one per new project code, then cache hits.

## 5. Code challenges (verified, then approved)

Flow, in `codeChallengeService.generate` and `codeChallenge.verifyDraft`:

1. An admin calls `POST /admin/challenges/generate` with a skill and a difficulty (1 to 5). The model writes one pure function task: title, prompt, function name, starter code, 6 to 12 tests, 4 to 10 extra input "probes" with no expected value, and two reference solutions written in different styles.
2. The server runs these checks in the same sandbox learners use:
   - the function name is in the prompt, the starter and both solutions;
   - inputs and expected values are plain JSON data; no decimals and no objects with several keys (those compare unfairly);
   - expected values are not all the same; test labels are unique;
   - solution A passes every test, and so does independent solution B;
   - A and B give the same answer on every probe (this catches gaps in the prompt and edge cases the tests missed);
   - the same result on a second run (no randomness or time);
   - the starter code does not already pass.
3. If a check fails, the model is told exactly which one and tries again, up to 3 attempts. The last attempt is stored with its results. A task that never passes is saved as `failed-verification` and can never be approved.
4. A task that passes waits as `pending-review`. The admin reads the prompt, tests and reference solution, then calls approve (copies it into the challenge bank, marked `generated`, difficulty starts at the usual value for its level until calibrated) or reject with a note. Both are written to the audit log.
5. The reference solutions are returned to admins only. A learner route never returns them.

Result on the first live run: of three tasks the model wrote, two failed verification because the model's own tests contradicted its own solutions (for example "5 of 6 tests pass" for both solutions). Those would have failed honest learners. The third passed and could be approved.

What this cannot catch: a task whose prompt and tests agree with each other but are badly worded or too easy or too hard for the stated level. The human review step and the usual calibration from learner results cover that. Two solutions written by the same model can share one misunderstanding, so the review is not optional.

Cost: up to 3 model calls and a few sandbox runs per request, once per task, not per learner.

## 6. Limits to know

- A generated rubric can be wrong or too strict. The first generated scenes should be read by a person (admin tooling to review and pin a scene is not built; the cache can be cleared by deleting the document).
- A model reply that is valid but weak (an easy scene) is not detected. The validators check form and topic, not quality.
- Scenes are cached for everyone, so learners on the same topic and variant see the same scene. Three variants and the per-learner start reduce sharing; they do not remove it.
- Only English scenes are generated today.

## 7. Tests

- Unit (`validate.test.ts`): multiple-choice wording is caught, grounding, project replies filtered, learning replies accepted or refused, topic stem match.
- `codeChallenge.test.ts`: a correct task passes; a wrong expected value, two solutions that disagree, a starter that already passes, a missing function name, decimals or multi-key objects, and a too-short test list are each refused.
- `npm run e2e:challenges --workspace server`: live model; checks that learners cannot call the admin routes, that tasks are verified and failed ones cannot be approved, that approval copies into the bank and cannot be repeated, the audit entry, and removes its test task.
- `npm run e2e:learning --workspace server`: runs a generated learning scene through the full flow, creates a project from the sample repository and checks that every question is written by the model, grounded in its own code, not multiple choice, and the same on repeat. The completion path swaps in a written scene so the strong answers are known.
