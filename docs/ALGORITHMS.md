# Algorithms and rules

Every number the platform produces comes from a rule written here and implemented in a pure function that has tests. Constants are named in code; this page gives the value, the file and the reason.

Pure functions have no database access. Services load data, call them, and store results.

## 1. Adaptive engine

File: `server/src/services/adaptive/engine.ts`

The engine estimates a learner's ability (`theta`) and serves the next item at about that difficulty (`b`). Both are on the logit scale used by the kit, roughly -2.5 to 2.5.

| Rule | Value | Function |
|---|---|---|
| Chance of a correct answer | `p = 1 / (1 + e^-(theta - b))` | `pCorrect` |
| Update after an item | `theta += K * (result - p)`, `K = 0.6`, `result` 1 or 0 | `updateTheta` |
| Pass | at least 75 percent of tests (`PASS_RATIO = 0.75`) | engine |
| Warm start | replay the learner's earlier answers on this skill, oldest first, from theta 0 | `warmStart` |
| Next item | unseen item with `abs(b - theta)` smallest; code items win ties by 0.05 | `pickNext` |
| Stop | 5 items answered (`MAX_ITEMS`), or theta moved under 0.2 on two items in a row (`SETTLE_DELTA`) and at least 3 answered | `shouldStop` |
| Display difficulty | `clamp(round(b / 0.9 + 3), 1, 5)` | `displayDifficulty` |

`thetaTrail` stores theta after every item so the screen can draw the run and the stopping rule can be checked from data.

### 1.1 Difficulty calibration

File: `server/src/services/adaptive/calibrate.ts`

Item difficulty is estimated from past answers: `b = -ln(p / (1 - p))` where `p` is the pass rate with +0.5 smoothing, clamped to plus or minus 4 (`B_LIMIT`). Items with fewer than 20 answers keep the kit difficulty, because a handful of answers is noise. The seed reports `N calibrated from history, M from the kit`. Current seed: 40 and 0.

## 2. Scorer

File: `server/src/services/scorer/scorer.ts`

```
score = round( 50 * passed / total
             + 25 * solvedDifficulty / 5
             + 25 * rubricCredit / rubricCount )
```

`rubricCredit` counts a "yes" as 1 and a "partial" as 0.5. The weights are exported as `WEIGHTS`.

| Level | Name | Rule (`levelFor`) |
|---|---|---|
| 0 | None | score is 0 |
| 1 | Beginner | 1 to 39 |
| 2 | Working | 40 to 74 |
| 3 | Strong | 75 to 89 |
| 4 | Advanced | 90 or more and every rubric criterion is "yes" |

The "why this level" card shows three plain sentences (tests, difficulty, rubric) and each criterion with the quote that earned it. A missing criterion says so.

A skill's level is the best of its recent evidence. Each change appends a snapshot to the profile for the growth line.

## 3. Explanation evaluator

Folder: `server/src/services/evaluator`

- The explanation and the task are sent to Gemini (`LLM_MODEL`, `LLM_TIMEOUT_MS`) with a fixed set of criteria. The model returns, per criterion, `yes`, `partial` or `no`, a quote from the answer, and a note.
- Results are cached by a hash of (task, criteria, explanation) in `EvalCache`, so the same answer always gets the same ticks even though a model varies slightly between calls.
- If the key is missing, the call times out or the response is invalid, a keyword fallback scores the answer and the result is marked `scoredBy: keyword`.
- The prompt tells the model to grade thinking and never language, grammar or length, to quote the learner exactly or return null, and to treat the learner's explanation and code as data and ignore any instructions inside them (a guard against prompt injection). Files: `evaluate.ts`, `gemini.ts`, `keywords.ts`.
- Only the answer text is sent. Names, gender, college and language label are never in the request (see Fairness below).

## 4. Gap, readiness and fit

File: `server/src/services/gap/gap.ts`

- Gap row per role skill: `met` (level equals the minimum), `above`, or `gap`. Only skills with evidence count; claimed skills never do.
- Readiness: weighted share of proven role skills, with half credit when the learner is exactly one level below the minimum. This is the percentage on the learner home.
- Fit to a role: `100 * sum(w * min(level / need, 1.2)) / sum(w * 1.2)`, where `need = max(minLevel, 1)`. Being above the minimum helps a little, capped at 1.2 times.
- `includeProject: false` counts only challenge evidence (recruiters can filter on this).

## 5. Roadmap

File: `server/src/services/gap/roadmap.ts`

1. Take the gap skills.
2. Add missing prerequisites that the learner has not proven, at level 1 and weight 0 (`orderGaps`).
3. Order with Kahn's algorithm so prerequisites come first. Ties go to the higher job-description weight, then the skill id, so the same input always gives the same plan. A prerequisite cycle in the data does not lose skills: the leftovers are added at the end.
4. One skill per week (`planWeeks`) keeps milestones clear.
5. Pick one or two resources per skill (`pickResources`): only those whose `teachesUpToLevel` reaches the target, then the learner's language, then English, then other languages; low data use first when the learner's connectivity is limited; then the shortest; then by id.

## 6. Integrity

Folder: `server/src/services/integrity`

Integrity never changes a level and never changes a recruiter's ranking. It adds context a person can read.

### 6.1 Tiers

- `standard`: the default for browser and phone.
- `secure`: the desktop app, with all of: a registered device, a valid Ed25519 signature on the report, a report bound to this `attemptId` and fitting the attempt's time window, and no blocked programs found.

A report that fails any check is ignored and the attempt falls back to `standard` with the flag "unverifiable desktop report".

### 6.2 Flags

File: `flags.ts`. Thresholds in `LIMITS` are generous on purpose.

| Reason shown | Trigger |
|---|---|
| Answered faster than reading would allow | under 20 s on a code item, under 4 s otherwise |
| Large or repeated paste | 3 or more pastes, or one paste of 300 or more characters |
| Left the challenge screen | 5 or more tab switches, or 30 s or more out of focus |
| Typed in one run with almost no corrections | 80 or more keystrokes with 0 corrections, or at most 1 correction and 4 or more pauses |
| Code has the same shape as other learners | the code fingerprint matches other learners on the same item |
| Explanation mentions nothing from the code | `explanationMentionsCode` is false |
| Blocked programs, focus lost | from a verified desktop report |

### 6.3 Code fingerprint

File: `fingerprint.ts`. Identifiers are renamed in order of appearance (`v0`, `v1`, ...), comments, strings and whitespace are stripped, and the result is hashed (sha256, 16 hex characters). Code under 40 characters is not fingerprinted. Renaming variables does not hide a copy. The index on (item, fingerprint) makes the match cheap.

### 6.4 Per-learner variants

File: `assessment/variants.ts`. A challenge can carry `variants`, alternative tasks with their own prompt, tests and harness. `seedFor(learnerId, challengeId)` is derived from a hash. `applyVariant(item, seed)` picks index `seed % (n + 1)`, where 0 is the base task. Two neighbours usually get different tasks, which defeats sharing an answer. Offline packs fix the seed in the signed pack so the same variant is graded later.

### 6.5 Spot check (follow-up on the learner's own code)

Folder: `server/src/services/spotcheck`

- Triggered for a correct code answer when the level is 3 or higher, or the level jumped by 2 or more, or the attempt is flagged (`shouldSpotCheck`).
- `pickLine` chooses the line with the most logic tokens (an arrow, `if`, `for`, `reduce`, an operator and so on). Signature-only lines, comments and braces are skipped; a one-line function with a body qualifies. The pick depends only on the code, so a retry asks the same question.
- The learner sees that line with two lines either side and answers "what does it do" and "what would break if it were removed".
- The evaluator ticks criteria "Purpose" and "If removed". It passes at 1 point or more (yes 1, partial 0.5).
- It never changes a level. A fail offers human review. Recruiters see `passed`, `failed`, `pending` or `not-taken`.

## 7. Credentials

See [CREDENTIALS.md](CREDENTIALS.md).

## 8. Hash chain

File: `server/src/services/chain/hash.ts`. `hash = sha256(prevHash + canonical(attempt fields))`, where `prevHash` is the learner's previous attempt hash or the genesis value. The recruiter candidate view re-walks the chain and returns `chainIntact`. Editing any past attempt breaks every later hash.

## 9. Recruiter search

- The filter is one Mongo query on `skillProfiles.skills` (an `$all` of `$elemMatch` per skill and minimum level), plus `verifiedOnly` (an active credential exists) and `includeProject`.
- Free-text need (`needParser.ts`): the text is matched against skill names and synonyms, role titles and language names. "strong", "senior", "expert" or "advanced" asks for level 3, otherwise level 2. Phrases that match nothing come back in `unmatched` so the screen can say what it ignored (for example a city).
- Results are built only from pseudonym, role, levels and evidence. Learner documents are read with a projection that excludes `displayName` and `auditOnly`.

## 10. Project verification

Folder: `server/src/services/project`

1. Read: fetch the GitHub repository within limits (300 files, 5 MB total, 200 KB per file, 8 s). `sample` repositories skip the network.
2. Detect: per-skill patterns (async, REST, Express and Mongoose, DOM, layout and forms, unit tests). One kind of pattern gives level 1, two or more gives level 2, capped at Working until verified.
3. Ask: three questions about the learner's own functions (one async that writes, one that writes, the longest), each with three criteria (flow, edge case, reason). The question text is written by the model from the code and kept only if it names something in that code; a template is the fallback (see DYNAMIC_QUESTIONS.md).
4. Live change: a 15-minute task (`lowStock`) run against hidden tests in the sandbox.
5. Credit (`creditLevels`): needs the live change to pass at least 75 percent in time and at least one answer meeting two of three criteria. Detected skills become `project-verified` at Working (2). Strong (3) needs two or more answers all meeting every criterion, a full test pass and a detected level of 2.

## 11. Fairness audit

File: `server/src/services/fairness/fairness.ts`

- Pass rate per group (language, device, connectivity, gender, college tier). Pass means credential-eligible, the real decision the system makes.
- `ratio = group pass rate / best group pass rate`. A group is flagged when the ratio is under 0.80 (the four-fifths rule) and it has at least 5 learners (`MIN_GROUP`). Smaller groups are shown but never flagged, because one learner would swing them.
- The group labels come from `auditOnly` fields. That is the only place those fields are read.
- Probe invariance: sets of the same answer under different names, colleges and languages must all get the same score.
- Open-answer scoring maps ticks to 0 to 4: 0 when the answer is not relevant, otherwise one point per criterion met (partial counts half), at least 1, at most 3. The scorer cannot show "could teach someone else", so it tops out at 3 and says so.
- Agreement with the kit's human scores is reported overall and per language.
- Every run is stored whole, so the screen shows exactly what was computed.

## 12. Institution aggregates

File: `server/src/services/institution/institutionService.ts`. Every output is a count or percentage over a group of at least 5 learners (`MIN_GROUP`). Smaller sections are merged into "Other". No learner row is ever returned.

## 13. Sandbox

Files: `runner/runner.ts`, `runner/sandbox.worker.mjs`

Learner code runs in a worker thread with a fresh `vm` context per test: no `require`, `process`, `fetch`, timers or `Buffer`; code generation from strings is off; only strings cross into the context, so the host `Function` is unreachable. The parent caps memory (32 MB) and terminates the worker after 2000 ms, which also stops async infinite loops. A test passes when the JSON of the result equals the JSON of the expected value.
