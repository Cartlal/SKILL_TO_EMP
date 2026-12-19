# SKILL_TO_EMP: Project Plan

Status: draft v1. This document consolidates `PLAN.md` (the original build plan), the "Prove your project" addition, and the feature tables, and adds the engineering standards the code must follow. Where this file and `PLAN.md` disagree, this file wins.

## 1. Purpose

A learner proves a skill by solving an adaptive challenge, or by submitting a project they already built. The platform scores the evidence with a visible rubric, issues a signed credential that anyone can verify without logging in, builds a week-by-week roadmap toward a chosen job, and lets recruiters search by proven skill with the college name hidden.

Target slice: one learner (Asha, final-year student in Karnataka, patchy 4G, thinks best in Kannada), one role (Junior Web / Backend Developer, JavaScript), one hiring manager (Mr Rao), one placement officer (Dr Menon), and one self-taught learner (Imran) who has no college.

## 2. Tech stack

The stack is decided. The table below is the single reference.

| Layer | Choice | Reason |
|---|---|---|
| Client | React 18 + Vite | Small bundle, fast dev loop |
| Client styling | Tailwind CSS | Small CSS output for low-end phones |
| Client charts | Recharts | Radar, line and heat-map views |
| Client i18n | react-i18next (EN, KN; HI optional) | Kannada is a Must |
| Client offline | Service worker (vite-plugin-pwa) + IndexedDB | Offline answer queue |
| Client editor | CodeMirror 6 | Light enough for phones |
| Client speech | Web Speech API (kn-IN, en-IN) | Transcript only is sent, no audio upload |
| Client verify | tweetnacl | Signature check runs in the browser |
| Phone app | PWA first; Capacitor APK later | APK is a Could |
| Server | Node.js 20 + Express | Matches team skills |
| Server validation | Zod | One schema per route; shared error format |
| Server auth | JWT with roles, httpOnly cookie | See section 7 |
| Database | MongoDB with Mongoose | Document model fits evidence records |
| Code runner | isolated-vm (fallback: worker_threads + vm) | 2 s CPU and 32 MB limits |
| Credentials | Node `crypto`, Ed25519 over SHA-256 of canonical JSON | No extra dependency |
| AI | Gemini API (`gemini-3.5-flash-lite`) via `@google/genai` | Rubric ticks, project questions, translation for the fairness check, recruiter need parsing; JSON output validated with Zod |
| Project analysis | GitHub REST API + a static parser | Reads submitted repositories |
| Hosting (demo) | Local, or one cloud VM with Atlas or local mongod | Demo only |
| Data | Mock data only | No real personal data anywhere |

Language: TypeScript (strict mode) on both client and server. The server runs with `tsx` in development and compiles with `tsc` for production. Request and response types are inferred from the Zod schemas and shared between client and server through a `shared/` workspace.

## 3. Scope

### 3.1 Musts (maximum five, each with a proof a judge can run)

| ID | Feature | Proof |
|---|---|---|
| F1 | Adaptive code and explain challenge, EN and KN, voice or text | Switch to Kannada, solve 3 items; difficulty rises after a pass and falls after a fail in the attempt log |
| F2 | Explainable score: hidden tests, difficulty and rubric with quoted evidence | "Why this level" card lists tests passed, difficulty and rubric ticks with quotes |
| F3 | Gap map against a chosen job and a week-by-week free-resource roadmap | Radar chart and 6-week plan in prerequisite order, all links free |
| F4 | Signed credential and public verify page with QR | Incognito open shows Valid in under 10 s; editing one field shows Tampered |
| F5 | Recruiter search by proven skill (blind mode), growth timeline, fairness check | Filter "Async JS at least Working" gives a ranked pseudonymous list; fairness page shows EN vs KN ratio |

### 3.2 Second route in: "Prove your project" (P1)

Ability must be creditable from work already done, not only from our test (handbook part 10.1). A learner submits a GitHub link or zip. The platform:

1. Reads the project and maps detected skills (Express routes, MongoDB queries, async code, DOM) onto the same skill graph.
2. Asks 2 or 3 questions about real functions in that project, answered by voice or text in Kannada or English, scored with the same rubric.
3. Sets one short live change (15 minutes) in the in-app editor, for example "add a low-stock warning". Copied projects usually fail this step.
4. Credits skills with source label `project-verified`, shown beside `challenge-verified` on the credential.

Priority: Should. Proposed as a sixth item only if the Musts are green by hour 7; otherwise it is the first item cut after F8. It does not count toward the five Musts.

### 3.3 Should

| ID | Feature |
|---|---|
| F6 | Offline queue: answer offline, sync and grade on reconnect |
| F7 | Institution cohort dashboard (skill heat-map, top gaps, credentials issued) |
| P1 | Prove your project (section 3.2) |

### 3.4 Could

| ID | Feature |
|---|---|
| F8 | Hindi UI and printable PDF credential card |
| C1 | Capacitor APK wrapper |
| C2 | Push reminders ("Week 3 milestone is ready") |

### 3.5 Out of scope

These are deliberately not built in this phase. They must not appear in demo claims.

Product scope:
- Salary, pricing or payment features.
- Interview scheduling.
- Non-tech roles (data analyst, support, testing, non-IT). One role only.
- Live video or webcam proctoring.
- Hiring outside the Junior Web / Backend Developer role.
- Employer job postings with automatic matching.
- WhatsApp or SMS bot for learners without smartphones.
- Colleges and companies as co-signers; DigiLocker-style integration.

Platform scope:
- Native Android app (Kotlin or React Native) and iOS app. The desktop exam app is in scope; mobile stays a PWA.
- Indian languages beyond Kannada, plus Hindi if time allows (Tamil, Telugu, Marathi and others are later).
- Case questions, simulations and mentor-reviewed mini-projects.
- A real bias audit on real, consented users. Phase 2 audits mock data only.
- Production hosting, autoscaling, monitoring and backup.
- Real personal data of any kind.

Claims we will not make:
- That the platform measures ability perfectly.
- That it removes bias. It reduces specific proxies (college name, marks, English fluency) and says what it cannot do.

## 4. Architecture

```
client/  React PWA  ->  HTTPS JSON  ->  server/  Express API  ->  MongoDB
                                                   |-> Gemini API (rubric, project questions)
                                                   |-> GitHub API (project reader)
```

Server layers, one direction only (router to controller to service to model):

| Layer | Responsibility | Must not |
|---|---|---|
| Router | Define endpoints, attach auth and validation middleware | Hold logic |
| Controller | Parse validated input, call one service, shape the response | Touch the database |
| Service | Business rules, database access through models, external calls | Know about HTTP |
| Model | Mongoose schema and indexes | Hold business rules |
| Middleware | Logging, rate limiting, auth, error handling | Hold domain logic |

Service modules (under `server/src/services/`): `adaptive`, `runner`, `evaluator`, `scorer`, `gap`, `credential`, `fairness`, plus `project` (reader, question generator, live-change task) and `search` (recruiter ranking).

Dependency inversion: services receive collaborators (LLM client, clock, key store, code runner) as constructor or function arguments, so each can be replaced by a fake in tests and by a fallback at runtime (for example the keyword rubric scorer when the LLM is down).

Collections: `users`, `learners`, `skills`, `roles`, `challenges`, `attempts` (hash-chained), `skillProfiles`, `roadmaps`, `resources`, `credentials`, `auditLogs`. Detail is in `PLAN.md` section 4. Addition for P1: each evidence item in `skillProfiles` carries `source: "challenge-verified" | "project-verified"`, and a new `projectSubmissions` collection stores repo URL, detected skills, generated questions and live-change result.

## 5. Skill scoring (unchanged from PLAN.md)

Hidden tests 50 percent, difficulty reached 25 percent, rubric 25 percent. Levels: 0-39 Beginner, 40-74 Working, 75 and above Strong. Each level carries a written "why this level" card. The LLM only ticks rubric boxes and must quote the learner's words for each tick; it is told to ignore grammar, accent and language choice.

## 6. API conventions

Applies to every route under `/api`.

Response envelope:

```json
{ "success": true, "data": {} }
{ "success": false, "error": { "message": "Short title", "details": "Explanation or field map", "code": "ERROR_CODE" } }
```

Status codes: 200, 201, 400, 401, 403, 404, 422, 429, 500, used by their standard meaning. Validation failures return 422 with `details` as a list of `{ "field", "message" }`.

Rules:
- Routes are grouped by resource: `/api/auth`, `/api/learners`, `/api/challenges`, `/api/attempts`, `/api/skills`, `/api/roadmaps`, `/api/credentials`, `/api/verify`, `/api/recruiter`, `/api/institution`, `/api/admin`, `/api/projects`.
- Every body, query and path parameter is validated with a Zod schema before the controller runs.
- A single error-handling middleware converts thrown application errors into the envelope. Unknown errors return 500 with a generic message and are logged server-side only.
- Zod schemas live in `shared/` and give both sides the same types. An OpenAPI document is generated from them and exported to `docs/openapi.json`.
- `GET /api/verify/:id` and `/.well-known/issuer.json` are the only public routes besides login and sign-up.

## 7. Security requirements

| Area | Requirement |
|---|---|
| Secrets | No secret in the repository. All come from environment variables; `.env` and `server/keys/*` are git-ignored; `.env.example` lists names only |
| Issuer key | Ed25519 private key lives outside source control; only the public key is published. Rotation is by `issuerKeyId` |
| Passwords | Hashed with bcrypt or argon2; never logged or returned |
| Sessions | JWT in an httpOnly, Secure, SameSite=Lax cookie; short expiry; role checked on every protected route |
| Input | Validate and normalise every input; Mongoose queries use typed filters and reject operator injection (`$`-keys) in user input |
| Output | The client never renders learner text as HTML; explanations are escaped |
| CORS | Allow-list of known origins from configuration; never `*` in production |
| Transport | HTTPS only in any deployed environment; security headers via helmet |
| Rate limiting | Per-IP and per-account limits on login, attempt submission, verify and any LLM-backed route |
| Code runner | Learner code runs only inside the isolate with 2 s and 32 MB limits, no network, no filesystem, no process access; hidden tests are never sent to the client |
| Project reader | Only fetch public GitHub URLs on an allow-listed host; cap repository size and file count; never execute submitted code outside the runner; reject zip path traversal and zip bombs |
| LLM | Learner text and repository code are untrusted data inside the prompt; output is schema-validated; each tick must contain a quote that actually appears in the input, otherwise it is discarded |
| Privacy | Mock data only. College and marks are never in the credential and are hidden by default in recruiter search |
| Audit | Recruiter profile views and credential issue or revoke are written to `auditLogs` |
| Dependencies | Lock files committed; `npm audit` run before the demo |

## 8. Coding standards

- Single responsibility per module; functions kept short (aim for under 30 lines); no duplicated logic, shared helpers go in a common module.
- Names describe intent. Comments explain why, not what. No emojis in code, comments, configuration, commit messages or documentation.
- TypeScript strict mode, no `any` without a comment explaining why. Public functions, services and endpoints have explicit types and a short doc comment describing purpose and edge cases.
- Defensive input handling: null, empty, oversized and malformed values are handled at the boundary; errors carry clear messages.
- Open for extension: new challenge types, languages and skill sources are added by registering a handler, not by editing existing branches.
- Tests: unit tests for adaptive, scorer, gap, credential and fairness services; one end-to-end test for the learner journey; a tamper test for the credential.
- `README.md` at the root keeps installation, configuration and environment variables, usage and test instructions current.

## 9. Fairness and access requirements

- Rubric grades logic, approach and edge cases, not fluency.
- Kannada and English prompts for every Must feature; untimed mode, large text, screen-reader labels.
- Initial JavaScript under 250 KB; challenges pre-cached; answers queued offline.
- Four-fifths rule check on pass rates by language and device; counterfactual test (same explanation in EN and KN).
- No webcam proctoring. Integrity signals are shown to recruiters as context and never auto-reject. A Rust desktop exam app (Tauri) earns an optional `secure` tier; see `docs/DESKTOP_AND_INTEGRITY.md`.
- "Request human review" on any skill level.

## 10. Milestones

| Hours | Goal |
|---|---|
| 0-1 | Freeze the Commitment Table (Scope Lock) |
| 1-2.5 | Scaffold, models, auth, seed data, runner, item bank, PWA shell, i18n |
| 2.5-4.5 | Gap and roadmap, adaptive engine, evaluator, explain step and voice, recruiter search |
| 4.5-6.5 | Credential service, scorer, result and roadmap pages, candidate detail |
| 6.5-7 | Checkpoint: one learner goes end to end |
| 7-8.5 | Mock learners, fairness audit, offline queue, institution dashboard |
| 8.5-10 | Integration and low-end phone testing; P1 only if the checkpoint passed |
| 10-12 | Test each Must against its proof line, rehearse, write the delivery report and record the demo |

Cut order if time runs short: F8, then P1, then F7, then F6, then Hindi, then voice (fall back to typed Kannada).

## 11. Risks and fallbacks

| Risk | Fallback |
|---|---|
| LLM slow or down | Keyword and concept rubric scorer in EN and KN, results cached |
| No Kannada speech support on the demo device | Typed Kannada input; voice drops to Should |
| isolated-vm fails to build on Windows | `worker_threads` + `vm` with timeout, or Docker on Linux |
| Atlas unreachable | Local mongod seeded with `npm run seed` |
| GitHub rate limit during project verification | Accept a zip upload; use a pre-fetched sample repository for the demo |
| Integration slips | The hour 7 checkpoint blocks Should features until the end-to-end path works |

## 12. Open questions

1. Team size and owner per area (the original plan assumes four people, A to D).
2. Whether P1 is promoted to a Must in place of F5's growth timeline, since judges may favour the project route; needs a decision at Scope Lock.
3. Which public skill framework is the source of the 25-node graph (NASSCOM FutureSkills, ESCO or O*NET); the choice must be recorded in `docs/skills-sources.md`.
4. Hosting target for the demo (local laptop or a cloud VM).
