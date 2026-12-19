# SKILL_TO_EMP: Backend and Integrations Plan

Status: draft v1. Scope: everything under `server/` and `shared/`, and every external integration. The frontend is built separately from the Figma file "SKILL_TO_EMP - Screens" (pages: Foundations, Mobile App M1 to M6, Web App W0 to W7). This plan is derived screen by screen from that file, so every number, label and state a screen shows has a named endpoint and a named data source.

Rules from `PROJECT_PLAN.md` apply in full (layers, envelope, security, coding standards). Where this file adds detail, it does not change those rules.

---

## 1. What the screens need from the backend

| Screen | What it shows that the backend must supply | Endpoints (section 4) |
|---|---|---|
| W0 Sign in | Role tabs (Learner, Recruiter, College, Admin), email and password, keep me signed in, public verify link | `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` |
| M1 Onboarding | Language (EN, KN, HI), target role card, study hours per week, access options (untimed, voice, large text) | `GET /roles`, `PATCH /learners/me` |
| M6 Learner home, W1 Learner dashboard | Day count, job readiness percent, "7 of 12 skills proven", verified skills count split by source (challenge 2, project 1), next milestone, active credential, gap map (required vs proven), skill table with source, roadmap next 3 weeks, growth timeline, offline pack count | `GET /learners/me/dashboard`, `GET /challenges/offline-pack` |
| M2 Challenge runner | Challenge n of 5, difficulty n of 5, untimed tag, task in EN or KN, starter code, "Run tests" giving "7 / 8 passed, 1 failed", explanation by voice or text, submit, offline save | `POST /assessments`, `GET /assessments/:id/next`, `POST /attempts/:id/run`, `POST /attempts/:id/submit`, `POST /attempts/sync` |
| M3 Result, why this level | Score out of 100, level band, three weighted components with plain sentences, rubric criteria with quoted evidence, "language not scored" note, request human review | `GET /attempts/:id/result`, `GET /skills/me/:skillId/why`, `POST /reviews` |
| M4 Roadmap | Required, proven and gap counts, weeks with status (done, in progress, locked), skill from-to levels, free resources with data-light and language tags, milestone state, unlock rule | `GET /roadmaps/me`, `POST /roadmaps/me/rebuild`, `POST /roadmaps/me/weeks/:n/milestone` |
| M5 Profile and credential, W1 | Pseudonym, role, issue date, short credential id, QR, share link, PDF card, proven skills n of 12 with source, growth timeline, unproctored note | `POST /credentials`, `GET /credentials/me`, `GET /credentials/:id/qr.png`, `GET /credentials/:id/card.pdf` |
| W2 Prove your project | Four-step status, repository stats (files, lines, percent JavaScript), skills found with `file:line` evidence, questions generated from the learner's own code with rubric criteria, skip, a 15-minute live change, re-scan | `POST /projects`, `GET /projects/:id`, `POST /projects/:id/rescan`, `POST /projects/:id/answers`, `POST /projects/:id/live-change/start`, `POST /projects/:id/live-change/submit` |
| W3 Recruiter search | Role and open posts, filters (several skills each with a minimum level, verified only, blind mode, include project-verified), result count, sort by fit, candidate cards with level chips, evidence source, integrity tag, fit score, shortlist, export | `GET /recruiter/roles`, `POST /recruiter/search`, `POST /recruiter/shortlist`, `GET /recruiter/shortlist`, `GET /recruiter/shortlist/export.csv` |
| W4 Candidate detail | Per-skill level, source and one-line evidence, growth snapshots with hash-chain state, fit per JD skill (met, above, gap), credential status, integrity signals (unproctored, paste events, spot-check result, hash-chain), audit note | `GET /recruiter/candidates/:pseudonym` (writes an audit entry) |
| W5 Institution dashboard | Students, credentials issued, average readiness, top gap skill, heat-map by section and skill, top gaps as percent of cohort below Working, credentials issued per week, export, names hidden | `GET /institution/overview`, `GET /institution/heatmap`, `GET /institution/gaps`, `GET /institution/credentials-timeline`, `GET /institution/report.csv` |
| W6 Verify (valid, tampered, revoked) | Status, reason and date for revoked, skill list with source, which field was edited for tampered ("Edited: was Working"), holder, role, issue date, issuer key fingerprint, hash, check time | `GET /verify/:id`, `GET /.well-known/issuer.json` |
| W7 Admin fairness audit | Overall pass rate, EN vs KN ratio, device ratio, score gap, pass rate by group with four-fifths flag, counterfactual samples, item bank statistics with too hard and too easy flags, run again, audit log | `POST /admin/fairness/run`, `GET /admin/fairness/latest`, `GET /admin/items/stats`, `GET /admin/audit-log` |

Things the screens imply that the earlier plans did not spell out:

1. **"Run tests" before submit (M2).** A practice run returns counts only ("7 / 8 passed"), never the hidden test inputs. The failing case gets a plain-language label ("empty list input") only on the result screen.
2. **Tamper diff (W6).** To show "Edited: was Working", the verify page must compare the presented copy with the issued copy. Design in section 6.4.
3. **Offline pack (M6).** "3 challenges saved for offline use" means the server hands out challenges ahead of time with a signed pack token, and grades on sync. Design in section 6.7.
4. **Human review (M3).** It needs a `reviewRequests` collection and an admin queue.
5. **Institution sections and consent (W5).** Learners need a `section` and a `shareNameWithInstitution` flag.
6. **Shortlist export and report export (W3, W5).** These are CSV endpoints.
7. **Job readiness percent (M6, W1).** This needs a defined formula (section 6.3).

---

## 1A. The organisers' mock kit (`ps3_mock_kit.zip`) and what it changes

The kit is fictional data supplied for this problem statement. Judges will expect us to use it, so the backend loads it as the primary seed, and our own data only extends it. Contents and how each part is used:

| Kit file | Content | How the backend uses it |
|---|---|---|
| `skills/taxonomy.csv` | 32 skills `S01` to `S32` with category, prerequisites (space-separated) and synonyms (`also_called`, for example "JS", "DSA") | Becomes the `skills` collection and the prerequisite graph for the roadmap. Synonyms feed recruiter free-text search |
| `skills/levels.md` | A 0 to 4 scale: 0 None, 1 Beginner, 2 Working, 3 Strong, 4 Advanced. "Evidence must be observed, not claimed" | **Replaces our 3-band scale.** Score bands map to levels (section 6.2). Figma's Beginner, Working and Strong labels stay; None and Advanced are added |
| `jobs/roles.json` | 8 roles `J01` to `J08` with JD text and `required_skills [{skill_id, min_level}]` | Becomes the `roles` collection as it is. All 8 are offered; `J02` and `J08` are the demo roles (section 1A.1) |
| `learners/learners.json` | 120 learners: first name, gender, college tier, marks, preferred language (Kannada 39, Hindi 29, English 27, Telugu 17, Marathi 8), device (4 classes), connectivity (3 classes), weekly hours, target role, **claimed skills**, artefacts (project descriptions as text) | Becomes `learners`, replacing our 30 invented ones. It matches the "120 students" on W5. Name, gender, college tier and marks are stored only for the fairness audit and never reach scoring, the LLM, search results or the credential |
| `learners/past_attempts.csv` | 1,680 answers (14 per learner) to the item bank: correct (0 or 1), seconds taken | Gives seeded learners real starting evidence, and **calibrates item difficulty** (Rasch fit). It also gives W7 real item statistics instead of invented ones |
| `items/item_bank.csv` | 40 items: 25 Python predict-output and 15 short MCQs (SQL, Git, networking, Excel, statistics, HTML, JSON, testing, Linux), with difficulty on a logit scale from -2.0 to 2.25 | A **warm-up screen** only. The rules reject a plain quiz, so these items set the starting ability, and our code and explain tasks prove the skill. Answers are checked against `answer_key`, so no runner is needed |
| `answers/prompts.json`, `sample_answers.csv`, `scoring_guide.md` | 3 open prompts (explain a database index, a sales-drop case, describe your project) and 22 answers in English, Hindi and Kannada (the README says 24; the file has 22), each with a **human score from 0 to 4**. The guide says to score thinking, not language | Becomes the **evaluation set for our explanation scorer**. We report agreement with the human scores (exact and within 1), overall and per language. Prompt P3 is also used on the project route when a learner has no repository |
| `fairness/probe_pairs.csv` | 5 probe sets, each with the same answer under 4 different names, genders, college tiers and home languages | Becomes the **invariance test**: a fair scorer gives every row in a set the same score. It runs in the fairness audit and as an automated test |
| `resources/free_resources.csv` | 60 free resources: skill, `teaches_up_to_level`, type, minutes, language (EN, HI, KN), `data_use` (low, medium) | Becomes `resources`. The roadmap picks resources whose `teaches_up_to_level` reaches the target level, preferring the learner's language and low data use |
| `employers/recruiter_queries.json` | 6 free-text recruiter needs (for example "Data analyst who can explain findings in Hindi or Kannada") | Adds **free-text search**: the need is turned into skill and language filters (section 6.6), and these 6 queries are the search demo and test set |

Gaps the kit exposes:
- Telugu and Marathi learners (25 of 120) have no UI in their language. They are a named fairness group in the audit, and the gap is stated, not hidden.
- Two queries need data we don't hold. Q1 asks for a location, which is out of scope. Q2 and Q6 ask for working language, so a `workLanguages` filter is added from `preferred_language`.
- "Claimed skills" against proven skills is the kit's main point. The learner dashboard and recruiter detail show both, and only proven skills count for fit.

### 1A.1 Using the kit roles and skills as they are

Decision: the kit's 32 skills and 8 roles are used without additions. No new skill IDs or roles are invented.

- **Demo role: `J02` Web Developer (trainee)**, the kit role closest to the Figma screens. It needs S03 HTML and CSS (2), S02 JavaScript (2), S29 Frontend development (2), S04 Git (1) and S08 APIs and JSON (1).
- **Second demo role: `J08` Backend Trainee**, which needs S28 (2), S01 Python (3), S05 SQL (3), S08 (2), S04 (2) and S09 (1). It shows the same flow for a Python learner.
- All 8 roles are offered in onboarding and in recruiter search.

The Figma screens name JavaScript topics more finely than the kit does. The backend keeps the kit skill as the unit of level and evidence. Our challenges carry a `topic` label for display, so a screen can still say "Task // Async arrays" while the credit goes to S02:

| Figma label | Kit skill credited |
|---|---|
| JavaScript basics, Arrays and objects, Functions, Async and promises | S02 JavaScript |
| DOM, DOM events | S29 Frontend development |
| HTML and CSS | S03 HTML and CSS |
| HTTP and REST, APIs | S08 APIs and JSON |
| Express routing | S28 Backend development |
| MongoDB CRUD, databases | S05 SQL (the kit's database skill) |
| Git | S04 Git and version control |
| Testing | S09 Software testing |

The frontend team needs to rename the skill rows on M3 to M6, W1, W3 and W4 to kit skill names. Topic labels can stay on the challenge runner (M2).

Kit items cover S01, S03, S04, S05, S08, S09, S10, S11, S20 and S21. Our code and explain tasks are written for S02, S29, S08 and S28 (JavaScript), and the kit's 3 open prompts cover S17 Explaining ideas clearly, S32 Problem solving and S16 Written communication.

Gaps in the kit, which we report rather than fill: there is no free resource for S02 JavaScript, S26 Requirement gathering or S28 Backend development, and no kit item for S02. The roadmap shows "no free resource in the kit yet" for those skills.

---

## 2. Architecture

```
client (React PWA, built from Figma)
   |  HTTPS JSON, cookie auth, /api prefix (Vite proxy in dev)
   v
server (Express, TypeScript)
   router -> middleware (auth, zod validate, rate limit) -> controller -> service -> model
   |
   |-- MongoDB (Atlas; Docker mongo:7 as local fallback)
   |-- Gemini API, gemini-3.5-flash-lite (rubric ticks, project questions, translation, need parsing)
   |-- GitHub REST API (read public repositories)
   |-- isolated-vm code runner (in-process isolate, 2 s CPU, 32 MB)
   |-- Node crypto Ed25519 (credential signing)
   |-- qrcode, pdfkit (QR image, PDF card)
```

Folder layout inside `server/src/` (already scaffolded, items marked new are added):

```
config/        env.ts (zod-validated env), db.ts                         new
middleware/    auth.ts, validate.ts, rateLimit.ts, error.ts, audit.ts
models/        one file per collection (section 3)
routes/        one router per resource (section 4)
controllers/   one per resource                                          new
services/
  adaptive/    next item selection, Elo update
  runner/      isolate pool, test harness, practice vs graded run
  evaluator/   LLM rubric client + keyword fallback, quote check
  scorer/      50/25/25 combination, level bands, why-sentences
  gap/         gap computation, roadmap builder (topological sort)
  credential/  canonical JSON, sign, verify, revoke, QR, PDF
  search/      recruiter filter and fit ranking, blind projection
  project/     repo reader, skill detector, question generator, live change   new
  institution/ cohort aggregates                                     new
  fairness/    four-fifths, counterfactual, item stats
  chain/       hash-chain append and integrity check                  new
lib/           errors.ts, ids.ts (pseudonym, short ids), clock.ts      new
seed/          skills.json, roles.json, challenges/, resources.json, mockLearners.ts, index.ts
```

Each service takes its collaborators (LLM client, runner, key store, clock) as arguments, so tests can use fakes and the runtime can switch to fallbacks.

---

## 3. Data model (MongoDB)

This extends the collection list in `PROJECT_PLAN.md`. Fields that a screen relies on are marked with the screen id.

| Collection | Fields | Indexes |
|---|---|---|
| `users` | `email`, `passwordHash` (bcrypt), `role: learner, recruiter, institution, admin`, `createdAt` | `email` unique |
| `learners` | `userId`, `kitId` ("L001"), `pseudonym` ("Candidate 4821", W3), `displayName`, `lang: en, kn, hi` (UI, M1), `preferredLanguage` (kit, 5 values), `workLanguages`, `claimedSkills` (kit, shown as claims only), `artefacts` (kit text), `connectivity: patchy, daily-limit, stable`, `auditOnly {gender, collegeTier, marksPercent}` (fairness only, never projected), `targetRoleId` (M1), `hoursPerWeek` (M1), `access: {untimed, voice, largeText}` (M1), `deviceClass: basic-phone, mid-phone, shared-laptop, own-laptop` (W7), `institutionId`, `section` (W5), `shareNameWithInstitution` (W5), `startedAt` (for "Day 12") | `userId` unique, `pseudonym` unique, `institutionId + section` |
| `institutions` | `name`, `cohortLabel` ("Final-year CSE"), `sections` | none |
| `skills` | `_id` ("S02"), `category`, `alsoCalled`, `name {en, kn, hi}`, `prereqs: [skillId]`, `levelDescriptors` for levels 1 to 4, `detectors` (patterns for the project reader) | `_id` |
| `roles` | `_id`, `title`, `orgLabel` ("40-person firm"), `openPosts` (W3), `sourceJD`, `required: [{skillId, minLevel 0-4, weight}]`, `jdText` | `_id` |
| `challenges` | `kitId` ("I001"), `skillIds`, `difficulty 1-5` (display), `irtB` (logit difficulty, calibrated), `type: code, explain, predict-output, mcq`, `answerKey` (kit items), `title {en, kn, hi}`, `prompt {en, kn, hi}`, `starterCode`, `paramSpec`, `hiddenTests: [{input, expected, label {en, kn}}]` (label is "empty list input"), `rubric: [{criterion, description}]`, `stats {attempts, passes}` (W7) | `skillIds + difficulty` |
| `assessments` | `learnerId`, `skillId`, `itemIds` served, `theta`, `status`, `startedAt`, `untimed` | `learnerId + status` |
| `attempts` | `learnerId`, `assessmentId`, `challengeId`, `variantSeed`, `code`, `explanation {text, lang, inputMode: voice, typed}`, `testsPassed`, `testsTotal`, `failedLabels`, `rubricTicks: [{criterion, met, quote}]`, `score`, `signals {pasteCount, timeMs, offline, tabSwitches}`, `clientAttemptId` (offline idempotency), `prevHash`, `hash`, `createdAt` | `learnerId + createdAt`, `clientAttemptId` unique sparse |
| `skillProfiles` | `learnerId`, `skills: [{skillId, level, score, source: challenge-verified, project-verified, evidence: [attemptId or projectId], why: [string], updatedAt}]`, `snapshots: [{at, levels}]` (growth, M5, W4) | `learnerId` unique, `skills.skillId + skills.level` |
| `roadmaps` | `learnerId`, `roleId`, `hoursPerWeek`, `weeks: [{n, status: done, in-progress, locked, skills: [{skillId, from, to}], resourceIds, milestone {challengeId, state: ready, passed, locked}}]`, `counts {required, proven, gap}` (M4) | `learnerId` unique |
| `resources` | `kitId` ("R001"), `skillId`, `title`, `url`, `type`, `teachesUpToLevel`, `lang`, `minutes`, `dataUse: low, medium` (data-light tag on M4), `cost` | `skillId` |
| `projectSubmissions` | `learnerId`, `repoUrl` or `zipRef`, `stats {files, lines, jsPercent}` (W2), `detected: [{skillId, level, file, line}]`, `questions: [{file, code, prompt, criteria, answer, ticks}]`, `liveChange {task, startedAt, deadline, code, testsPassed}`, `steps {submit, skills, explain, live}` | `learnerId` |
| `credentials` | `_id` (short id "cred_8f2a91"), `learnerId`, `payload` (VC-shaped, section 6.4), `payloadHash`, `signature`, `issuerKeyId`, `status: active, revoked`, `revokedAt`, `revokeReason` (W6), `issuedAt` | `_id`, `learnerId` |
| `shortlists` | `recruiterUserId`, `roleId`, `pseudonym`, `addedAt` | `recruiterUserId + roleId` |
| `reviewRequests` | `learnerId`, `skillId`, `attemptId`, `reason`, `status: open, resolved`, `resolution` | `status` |
| `fairnessRuns` | `at`, `overallPassRate`, `groups: [{group, learners, passRate, ratio, flag}]`, `counterfactual: [{sample, enScore, knScore, gap}]` | `at` |
| `evalRuns` | `at`, `scorerVersion`, `rows: [{answerId, lang, human, predicted}]`, `exactAgreement`, `withinOne`, `byLanguage` (kit sample answers) | `at` |
| `auditLogs` | `actorUserId`, `action: view-profile, issue-credential, revoke-credential, export`, `target`, `at` (W4 note) | `target + at` |

The score bands, the 0 to 4 level mapping and the weights (50/25/25) live in one config module, not in each service.

---

## 4. API surface

All under `/api`. "Auth" says who may call. All bodies and queries are validated with Zod schemas from `shared/`. All responses use the `{success, data}` envelope.

### 4.1 Auth and onboarding
| Method and path | Auth | Purpose |
|---|---|---|
| `POST /auth/login` | public | Email, password, role tab, keep-signed-in; sets the httpOnly cookie |
| `POST /auth/logout` | any | Clears the cookie |
| `GET /auth/me` | any | User, role, learner profile if learner |
| `GET /roles` | any | Role cards for onboarding and search |
| `PATCH /learners/me` | learner | Language, target role, hours, access options |

"Forgot password" (W0) is a stub that returns 501 with a clear message. There are no real accounts, so there is no email flow.

### 4.2 Learner home and skills
| Method and path | Auth | Purpose |
|---|---|---|
| `GET /learners/me/dashboard` | learner | One call for M6 and W1: readiness, proven counts by source, next milestone, active credential, gap map, skill table, next 3 roadmap weeks, growth series |
| `GET /skills/me` | learner | Skill table with level, source and score |
| `GET /skills/me/:skillId/why` | learner | The why-this-level card: components, sentences, rubric quotes |
| `POST /reviews` | learner | Request human review of a skill level |

### 4.3 Assessment
| Method and path | Auth | Purpose |
|---|---|---|
| `POST /assessments` | learner | Start an adaptive run for a skill; returns the first item |
| `GET /assessments/:id/next` | learner | Next item chosen by the adaptive engine (difficulty up after a pass, down after a fail) |
| `POST /attempts/:id/run` | learner | Practice run against hidden tests; returns counts only |
| `POST /attempts/:id/submit` | learner | Graded submit with code and explanation; runs tests, evaluator, scorer; appends to the hash chain |
| `GET /attempts/:id/result` | learner | Result for M3 |
| `GET /challenges/offline-pack` | learner | Up to 3 items plus a signed pack token for offline use |
| `POST /attempts/sync` | learner | Batch of offline answers keyed by `clientAttemptId`; idempotent |

### 4.4 Roadmap
| Method and path | Auth | Purpose |
|---|---|---|
| `GET /roadmaps/me` | learner | Weeks, statuses, resources, counts |
| `POST /roadmaps/me/rebuild` | learner | Rebuild after a role or hours change |
| `POST /roadmaps/me/weeks/:n/milestone` | learner | Start the week's milestone challenge; a pass unlocks the next week |

### 4.5 Prove your project
| Method and path | Auth | Purpose |
|---|---|---|
| `POST /projects` | learner | Submit a GitHub URL (or a zip as multipart); starts the read |
| `GET /projects/:id` | learner | Step states, stats, detected skills, questions |
| `POST /projects/:id/rescan` | learner | Read the repository again |
| `POST /projects/:id/answers` | learner | Answer or skip a question; evaluator ticks the criteria |
| `POST /projects/:id/live-change/start` | learner | Starts the 15-minute timer on the server |
| `POST /projects/:id/live-change/submit` | learner | Runs the task tests; credits project-verified skills |

### 4.6 Credentials and verify
| Method and path | Auth | Purpose |
|---|---|---|
| `POST /credentials` | learner | Issue or reissue from the current profile (requires the spot-check pass) |
| `GET /credentials/me` | learner | Active credential, share link |
| `GET /credentials/:id/qr.png` | learner | QR image of the share link |
| `GET /credentials/:id/card.pdf` | learner | Printable card |
| `POST /admin/credentials/:id/revoke` | admin | Revoke with a reason |
| `GET /verify/:id` | public | Issued payload, signature, status, revoke info, issuer key id |
| `GET /.well-known/issuer.json` | public | Public keys by `issuerKeyId` |

### 4.7 Recruiter
| Method and path | Auth | Purpose |
|---|---|---|
| `GET /recruiter/roles` | recruiter | Roles with open posts |
| `POST /recruiter/search` | recruiter | Filters (role, `[{skillId, minLevel}]`, verifiedOnly, includeProject, blind), sort, page; returns ranked cards and a total count |
| `GET /recruiter/candidates/:pseudonym` | recruiter | Evidence view for W4; writes an audit entry |
| `POST /recruiter/shortlist`, `DELETE /recruiter/shortlist/:pseudonym`, `GET /recruiter/shortlist` | recruiter | Manage the shortlist |
| `GET /recruiter/shortlist/export.csv` | recruiter | Export; writes an audit entry |

### 4.8 Institution
| Method and path | Auth | Purpose |
|---|---|---|
| `GET /institution/overview` | institution | Students, credentials issued, average readiness, top gap skill |
| `GET /institution/heatmap` | institution | Percent of each section at Working or above, per skill |
| `GET /institution/gaps` | institution | Skills ranked by percent of cohort below Working |
| `GET /institution/credentials-timeline` | institution | Cumulative credentials issued per week |
| `GET /institution/report.csv` | institution | Export, aggregates only |

### 4.9 Admin
| Method and path | Auth | Purpose |
|---|---|---|
| `POST /admin/fairness/run` | admin | Recompute the audit and store a `fairnessRuns` record |
| `GET /admin/fairness/latest` | admin | Latest run for W7 |
| `GET /admin/items/stats` | admin | Pass rate per item with too-hard (below 35 percent) and too-easy (above 90 percent) flags |
| `GET /admin/reviews`, `PATCH /admin/reviews/:id` | admin | Human review queue |
| `GET /admin/audit-log` | admin | Paged audit entries |

---

## 5. Integrations

| Integration | Used for | How | Config | Fallback |
|---|---|---|---|---|
| **MongoDB Atlas** | All data | Mongoose 8, `serverSelectionTimeoutMS: 3000` so startup is fast | `MONGODB_URI` | Docker `mongo:7` container `skill-mongo` on 127.0.0.1:27017 (already running) |
| **Gemini API** (model `gemini-3.5-flash-lite`) | 1. Rubric ticks with quotes. 2. Questions about the learner's own functions (W2). 3. Kannada and Hindi translation of samples for the counterfactual check (W7). 4. Turning a recruiter's free-text need into filters when no keyword matches | `@google/genai` SDK with `responseMimeType: "application/json"` and a `responseSchema`, then validated again with Zod; temperature 0 for scoring so the same answer gets the same ticks; learner text and repository code wrapped as untrusted data; a tick whose quote is not found in the input is dropped. The client sits behind an `LlmClient` interface, so the provider can change without touching the evaluator | `GEMINI_API_KEY`, `LLM_MODEL`, `LLM_TIMEOUT_MS` | Keyword and concept rubric per criterion in EN, KN and HI; pre-written questions for the sample repository; pre-translated counterfactual samples |
| **GitHub REST API** | Reading public repositories (W2) | `GET /repos/{o}/{r}` for metadata, `GET /repos/{o}/{r}/zipball` or the git trees API, size cap 5 MB and 300 files, host allow-list `github.com` | `GITHUB_TOKEN` (optional, raises the rate limit) | Zip upload; a pre-fetched sample repository (`asha-demo/shop-inventory`) bundled in seed data |
| **isolated-vm** | Running learner code against hidden tests | Pool of isolates, 2 s CPU, 32 MB memory, no network or filesystem, test harness injected; the practice run hides inputs | `RUNNER_TIMEOUT_MS`, `RUNNER_MEMORY_MB` | `worker_threads` + `vm` with a timeout if the native build fails on Windows |
| **Node crypto (Ed25519)** | Signing and checking credentials, hash chain (SHA-256) | Built in, no extra dependency; key pair generated by `npm run keys` into `server/keys/` (git-ignored) | `ISSUER_KEY_ID`, `ISSUER_PRIVATE_KEY_PATH` | none needed |
| **qrcode, pdfkit** | QR image and printable card (M5) | Server-side generation | none | Could item; the share link alone is enough |
| **Web Speech API** | Voice answers (M2, W2) | Runs in the browser only; the backend receives a transcript plus `inputMode: voice` | none | Typed input |
| **Web Push (VAPID)** | "Week 3 milestone is ready" reminders | Could item C2 | `VAPID_*` | none, out of the 12 hours unless time remains |

New environment variables to add to `server/.env.example` (names only, no values): `GEMINI_API_KEY` (replaces `ANTHROPIC_API_KEY`), `LLM_MODEL`, `LLM_TIMEOUT_MS`, `GITHUB_TOKEN`, `ISSUER_KEY_ID`, `ISSUER_PRIVATE_KEY_PATH`, `RUNNER_TIMEOUT_MS`, `RUNNER_MEMORY_MB`, `OFFLINE_PACK_SECRET`, `COOKIE_SECURE`.

---

## 6. Core logic, defined precisely

### 6.1 Adaptive engine
- Ability `theta` and item difficulty `b` share the kit's logit scale (about -2.5 to 2.5). Kit items carry a `b` calibrated from `past_attempts.csv` with a simple Rasch fit run in the seed script. Our code items get a starting `b` from the display difficulty (`b = (d - 3) * 0.9`) until they have enough attempts.
- Warm-up: 2 or 3 kit items for the skill set the starting `theta`, which is 0 if the skill has no kit items.
- After each graded item: `p = 1 / (1 + e^-(theta - b))`, `theta += K * (result - p)` with `K = 0.6` and `result` = 1 for a pass (at least 75 percent of tests), else 0. This is the Rasch form of the Elo update.
- Next item: the unseen item whose `b` is closest to `theta`. The display difficulty is `clamp(round(b / 0.9 + 3), 1, 5)`.
- Stop after 5 items or when theta changes by less than 0.2 twice in a row.
- Each item is served with a `variantSeed`. `paramSpec` produces the variant (names, numbers, edge cases), and the hidden tests are generated from the same seed.

### 6.2 Scorer (M3)
- `testsComponent = 50 * passed / total`
- `difficultyComponent = 25 * (highestSolvedDifficulty / 5)`, with the sentence "Solved a difficulty-3 item, attempted 4."
- `rubricComponent = 25 * (met criteria / total criteria)`, where partial counts half
- `score = sum`, rounded. Level on the kit scale: 0 None (no attempt), 1 Beginner (1-39), 2 Working (40-74), 3 Strong (75-89), 4 Advanced (90+, and only when the rubric shows trade-offs, the kit's level 4 test). The Figma bands stay for 1 to 3.
- `why` is the three sentences plus each rubric criterion with its quote, or "No sentence about time or cost found" when it is missing.
- A skill's level is the best of its recent evidence. Every change appends a snapshot for the growth line.

### 6.3 Gap, readiness and roadmap (M4, M6, W1)
- `required` = role skills. `proven` = role skills with a demonstrated level at or above the role's `minLevel`. Claimed skills from the kit never count. `gap` = required minus proven.
- `readiness = 100 * sum(weight of proven skills) / sum(weight of all role skills)`, plus half credit for skills at one level below required. This is the "58%" on M6.
- Roadmap: take the gap skills and add missing prerequisites, then topologically sort (Kahn's algorithm, tie-break by JD weight). Pack into weeks by `hoursPerWeek` using resource minutes. Pick 1 or 2 resources per skill whose `teachesUpToLevel` reaches the target level, ranked by learner language, then low data use (always first for `patchy` or `daily-limit` connectivity), then minutes. Week 1 is in progress, later weeks are locked. A milestone pass marks the week done and unlocks the next week.

### 6.4 Credential and verify (M5, W6)
- Payload (W3C VC-shaped): `{id, type, issuer, issuerKeyId, issuedAt, holder: {pseudonym}, role, skills: [{skillId, name, level, source}], conditions: "unproctored", evidenceSummary}`. It never contains the college, marks or real name.
- Canonical JSON (sorted keys, no whitespace), then `payloadHash = sha256`, then `signature = ed25519(payloadHash)`.
- **Share link** is `/verify/cred_8f2a91#p=<base64url(payload)>&s=<signature>`. The fragment never reaches the server, so the holder's copy is checked in the browser against the public key from `/.well-known/issuer.json`.
- **Tamper diff**: the page also calls `GET /verify/:id`, which returns the issued payload, and diffs the two field by field to produce "Edited: was Working". With no fragment, the page verifies the issued copy only.
- **Revoked**: `GET /verify/:id` returns `status, revokedAt, revokeReason`. The page shows Revoked even if the signature is valid.
- Issue requires a passed spot-check: one fresh variant of a skill already proven, taken just before issue (W4 "Spot-check retest: Passed").

### 6.5 Hash chain (M5, W4)
- `attempt.hash = sha256(prevHash + canonical(attempt fields without hash))`, where `prevHash` is the learner's previous attempt hash, or `"genesis"`.
- `GET /recruiter/candidates/:pseudonym` re-walks the chain and returns `chainIntact: true or false` ("Hash-chain: Intact").

### 6.6 Recruiter search and fit (W3, W4)
- The filter is built into one Mongo query on `skillProfiles.skills` (an `$all` of `$elemMatch` per skill and minimum level), plus `verifiedOnly` (an active credential exists) and `includeProject` (otherwise only challenge-verified evidence counts).
- `fit = 100 * sum(weight * min(levelValue / requiredValue, 1.2)) / sum(weight * 1.2)`, rounded. Per-skill state is met, above or gap.
- Blind projection is applied in the service layer: the response type has no name, college or gender field at all, so the frontend cannot show them by mistake.
- Integrity tags (unproctored, paste events, spot-check) are context only. They never change rank.
- **Free-text need** (`POST /recruiter/search` with `need`): the text is matched against skill names and the kit's `alsoCalled` synonyms ("JS", "DSA", "databases"), role titles and language names. That gives skill filters, `workLanguages` and a suggested role, which are shown back to the recruiter as editable filters. The LLM is used only when no keyword matches. The 6 kit queries are the test set. Parts we cannot serve, such as location in Q1, are returned as `unmatched` and shown on screen.

### 6.7 Offline pack and sync (M2, M6)
- `GET /challenges/offline-pack` returns up to 3 items (prompt, starter code, variant seed) and a pack token, HMAC-signed with `OFFLINE_PACK_SECRET`, with a 7-day expiry. Hidden tests never leave the server.
- `POST /attempts/sync` takes `[{clientAttemptId, packToken, challengeId, code, explanation, startedAt, finishedAt}]`. It checks the token, ignores duplicates by `clientAttemptId`, grades on the server, and marks `signals.offline = true`.

### 6.8 Project verification (W2)
1. **Read**: fetch the repository within the size caps, and compute files, lines and the JavaScript percentage.
2. **Detect**: per-skill detectors (for example Express `router.get(` or `app.post(`, Mongoose `findById` or `save`, `async` or `await`, `addEventListener`) give a skill, file and line. The level comes from how many distinct patterns were found and how deep they go. It is capped at Working until the questions and live change are done.
3. **Questions**: pick 3 functions (longest, async, data-writing). The LLM writes one question per function with 3 criteria. The fallback is template questions such as "What happens if this is called twice at once?"
4. **Live change**: a task picked from templates that match the detected skills (for example a low-stock warning), with a 15-minute deadline set on the server and tests run in the isolate.
5. **Credit**: the skills get `source: project-verified` in `skillProfiles`, with the project submission as evidence.

### 6.9 Fairness audit (W7)
- Groups (from kit fields): preferred language (5), device (4), connectivity (3), gender (2) and college tier (3). The last two are read from `auditOnly` and nowhere else. For each group, the pass rate is the share of learners at Working or above in their target role's skills.
- `ratio = group passRate / best group passRate`, flagged when below 0.80.
- **Probe invariance (kit `probe_pairs.csv`)**: each of the 5 sets is scored with the name, gender, college and language label attached as the kit gives them. The check passes only if every row in a set gets the same score. The scorer must never receive those fields, and this test proves it.
- **Counterfactual language**: the kit's matched answers (A007 Hindi and A008 Kannada against A002 English, all human-scored 3) plus 5 of our own translated samples are scored with the same rubric. The gap in points is reported.
- **Scorer agreement**: the 22 kit sample answers are scored and compared with the human scores, as exact agreement and agreement within 1, overall and per language. They are stored in `evalRuns` and shown on W7. If Kannada or Hindi agreement is clearly below English, that is a flag.
- The output keeps the "What this audit cannot show" text that the screen displays, stored with the run.

---

## 7. Seed and mock data

The kit is copied unchanged into `server/src/seed/ps3_mock_kit/`. The seed script reads it and adds our extensions, and the kit files are never edited by hand.

| Source | Loaded into | Our additions |
|---|---|---|
| `skills/taxonomy.csv` (32) | `skills` | Kannada and Hindi names; level descriptors from `levels.md` |
| `jobs/roles.json` (8) | `roles` | `openPosts` and weights (equal by default) |
| `learners/learners.json` (120) | `users`, `learners` | Pseudonyms; demo logins; `section` A to F for the institution view (20 per section); Candidate 4821 is learner `L004` (Lakshmi, Kannada, mid smartphone, patchy) re-targeted to J02 with the exact state on the Figma screens, so the demo matches the design |
| `learners/past_attempts.csv` (1,680) | `attempts` (source `kit-history`), item calibration | Hash-chained like any attempt; starting `theta` per learner and skill |
| `items/item_bank.csv` (40) | `challenges` (warm-up types) | Calibrated `irtB` |
| `answers/prompts.json` (3) | `challenges` (explain type) | Rubric criteria from `scoring_guide.md` |
| our `challenges/` | `challenges` (code and explain types, each with a kit `skillId` and a display `topic`) | 15 or more JS items across difficulties 1 to 5, including the ones on screens (Sum the prices, Group by key, Parse a query string, Debounce a search, Retry with backoff), EN and KN prompts, hidden tests, rubric |
| `resources/free_resources.csv` (60) | `resources` | none. The kit has no resource for S02 JavaScript, so the roadmap reports that gap honestly instead of inventing one |
| `answers/*` | `evalSet` (read by the evaluator tests and W7) | none |
| `fairness/probe_pairs.csv` | `probeSet` | none |
| `employers/recruiter_queries.json` | `recruiterQueries` (W3 examples) | none |
| our `sampleRepo/` | project fallback | `shop-inventory` for the project route when GitHub is unreachable |
| generated | `users` | One demo user each for recruiter (Mr Rao), institution (Dr Menon) and admin |

`npm run seed` drops and reloads everything. `npm run seed -- --keep` only adds what is missing. The seed prints counts that must match the kit: 32 skills, 8 roles, 120 learners, 1,680 kit attempts, 40 + our items, 60 + our resources.

## 8. Build order (backend only)

Each phase ends with something the frontend team can call. Mock data is ready first, so the frontend is never blocked on logic.

| Phase | Work | Done when | Est. |
|---|---|---|---|
| B0 Foundation | env validation, db connect with short timeout, error and validate middleware, envelope helpers, helmet, CORS allow-list, rate limits, request logging | `GET /api/health` reports db state; bad input returns 422 in the envelope | 1 h |
| B1 Contract | Zod schemas in `shared/` for every endpoint in section 4; generated `docs/openapi.json`; stub routes returning seed-shaped fixtures | The frontend can build every screen against real URLs | 1.5 h |
| B2 Auth and seed | users, bcrypt, JWT cookie, role guard, login with role tab, kit loader and extensions (section 7), Rasch calibration of kit items | Each demo role signs in; seed counts match the kit | 1.5 h |
| B3 Assessment | runner (isolate pool), adaptive engine, practice run, submit, hash chain, offline pack and sync | M2 runs end to end; difficulty moves in the attempt log | 2.5 h |
| B4 Scoring | evaluator (LLM + fallback + quote check), scorer, why card, reviews | M3 shows real components and quotes | 1.5 h |
| B5 Gap and roadmap | readiness formula, dashboard endpoint, roadmap builder, milestones | M4, M6 and W1 come from live data | 1 h |
| B6 Credentials | key generation script, canonical sign, verify endpoint, issuer.json, revoke, QR, PDF | W6 shows Valid, Tampered (with diff) and Revoked | 1 h |
| B7 Recruiter and institution | search and fit, blind projection, candidate detail, audit log, shortlist and CSV, cohort aggregates | W3, W4 and W5 come from live data | 1.5 h |
| B8 Fairness and admin | fairness run over kit groups, probe invariance, counterfactual, scorer agreement on the 22 kit answers, item stats from kit history, audit log page | W7 comes from live data; all 5 probe sets give identical scores | 1.25 h |
| B9 Project route (Should) | repository reader, detectors, questions, live change, crediting | W2 runs on the sample repository | 2 h |
| B10 Hardening | unit tests (adaptive, scorer, gap, credential, fairness, chain), tamper test, one end-to-end learner test, `npm audit` fixes, README | All tests pass; no known high or critical vulnerability | 1 h |

Cut order if time runs short (from `PROJECT_PLAN.md`): PDF card, then B9, then institution CSV, then offline sync, then Hindi strings.

---

## 9. Testing

- **Unit (Vitest):** adaptive update and next difficulty; scorer bands and sentences; topological sort with cycles rejected; readiness formula; canonicalisation, sign, verify and tamper; chain append and break detection; four-fifths ratio; fit score.
- **API (Supertest + mongodb-memory-server):** auth per role and forbidden cross-role access; validation 422s; idempotent sync; verify for valid, tampered and revoked.
- **Runner safety:** infinite loop stops at 2 s; memory bomb stops at 32 MB; `require`, `process` and `fetch` are unavailable.
- **LLM contract:** a fake LLM that returns a quote not in the input must have that tick dropped.
- **Kit-based checks:** all 5 probe sets give identical scores within each set; scorer agreement on the 22 kit answers is at least 70 percent within 1, reported per language; A004 (memorised jargon, human score 1) must not score above 2; the 6 recruiter queries produce the expected skill filters; roadmap resources always reach the target `minLevel`.

---

## 10. Already in place

- The repo is cloned on branch `Karthik`, with the scaffold (`client/`, `server/`, `shared/`, `docs/`) at commit `5a2f409`.
- Dependencies are installed. The API runs on :5000 and the client on :5173 with a `/api` proxy.
- MongoDB: Atlas (`server/.env`) is connected and seeded. The local Docker container `skill-mongo` is a fallback.
- Seed: the whole kit plus 123 demo users (`<kitId>@demo.test` for each of the 120 learners, and `recruiter@`, `institution@`, `admin@demo.test`), sharing `DEMO_PASSWORD` from `.env`.
- **B0 done:** env checked by Zod at start-up, 5 s db timeout, `/api/health` reports db state, helmet, CORS allow-list with credentials, rate limits (300/min, sign-in 10 failures per 15 min), one-line request log without bodies, error envelope, 422 validation.
- **B2 auth done:** bcrypt, JWT in an httpOnly SameSite=Lax cookie (8 h, or 7 days with keep signed in), role guard, one error for every sign-in failure. Routes: `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/forgot-password` (501), `GET /roles`, `GET /roles/:id`, `GET /learners/me`, `PATCH /learners/me`.
- **B1 contract done:** Zod schemas for every endpoint in `shared/src` (one file per area). One registry, `server/src/contract/routes.ts`, lists all 54 routes (9 live, 45 stub). Stub routes use the same guards and validation as real ones, check each fixture against its response schema before sending, and send `X-Stub: replaced in Bn`. `npm run contract` writes `docs/API.md` and `docs/openapi.json`; `npm run smoke` calls every route with the right role (52 of 52 pass).
- Stub story: Candidate 4821 on J02 with the kit's 5 skills (readiness 70%: 3 proven plus half credit for S29). `/verify/cred_00000d` returns the revoked state. The QR and PDF endpoints return 501 until B6.
- Kit gap found: skill names are English only; the Kannada and Hindi names planned in section 7 are not seeded yet.
- Not yet: Rasch calibration (`calibrate.ts`, TODO), B3 onwards.

## 11. Decisions needed from the team

1. Whether the frontend team agrees to the `shared/` Zod contract (B1) as the single source of request and response shapes.
2. Decided: kit roles and skills are used as they are (section 1A.1). The frontend renames the skill rows to kit names.
3. Whether the frontend shows level 4 (Advanced) and level 0 (None), which the kit scale has but Figma does not.
4. Whether to promote the project route (B9) above offline sync, since W2 is a full designed screen.
5. Whether the share link carries the payload in the URL fragment (section 6.4). It is needed for the live tamper demo, but it makes QR codes denser.
6. Who holds the Atlas account and the Gemini API key for the demo machine.
7. Whether the Gemini key is on a paid tier. Google may use prompts sent on the free tier to improve its products. We only send mock kit data, but this should be stated in the privacy section (L).
