# Backend status

Last updated: 20 Dec 2026. Owner: backend (Karthik branch). Plan: `docs/BACKEND_PLAN.md`. Routes: `docs/API.md`.

Legend: [x] done and checked, [~] stub or partial, [ ] not started.

## Phases

| Phase | Work | Status | Check |
|---|---|---|---|
| Setup | Repo cloned, `Karthik` branch, dependencies, client :5173, API :5000 | [x] | Both servers run; proxy works |
| Setup | `start-all.bat`: Docker Mongo (if running), API and client windows, opens browser | [x] | Double-click in repo root |
| Setup | MongoDB: Atlas connected, Docker `skill-mongo` as fallback | [x] | `/api/health` reports `db: connected` |
| Setup | LLM switched to Gemini 3.5 Flash Lite (`@google/genai`, env vars) | [x] | Docs and `.env.example` updated; no live call yet |
| Seed | Mock kit loaded as is (32 skills, 8 roles, 120 learners, 1,680 attempts, 40 items, 60 resources, 22 answers, 20 probes, 6 queries) | [x] | Counts checked against the kit on every seed |
| Seed | Attempts hash-chained per learner | [x] | seq 1 links to genesis, seq 2 to seq 1 |
| Seed | 123 demo users (120 learners, recruiter, institution, admin) | [x] | Each role signs in |
| Seed | Rasch calibration of item difficulty (`calibrate.ts`) | [x] | Seeded on Atlas: 40 calibrated from history, 0 from the kit |
| Seed | Kannada and Hindi skill names | [ ] | Names are English only |
| Seed | 7 of our own code challenges (S02 x5, S08, S29), difficulty 1 to 5 | [x] | Each passes with a reference solution |
| B0 | Env check, db timeout, helmet, CORS, rate limits, request log, error envelope, 422 validation | [x] | 22 API checks passed |
| B1 | Zod contract in `shared/` for all endpoints | [x] | Type check passes |
| B1 | Route registry, stub routes, fixtures checked against schemas | [x] | `npm run smoke`: 52 of 52 (52 live, 2 stub) |
| B1 | Generated `docs/API.md` and `docs/openapi.json` | [x] | `npm run contract` |
| B2 | Users, bcrypt, JWT httpOnly cookie, role guard, login/logout/me | [x] | Wrong password, wrong tab, forged cookie all rejected |
| B2 | Roles and onboarding (`/roles`, `/learners/me`) | [x] | Audit-only fields never returned |
| B3 | Sandboxed runner (worker + vm, 2 s, 32 MB, no require/process/fetch/eval) | [x] | 11 safety tests pass |
| B3 | Adaptive engine (Rasch/Elo, warm start from kit history, stop rule) | [x] | Theta moves per answer; stops at 5 items |
| B3 | Live routes: start, next, practice run, submit; hash-chained attempts | [x] | Full 5-item run; resubmit 409; chain intact |
| B3 | Offline pack and sync | [x] | `npm run e2e`: accepted, repeat reported as duplicate, forged token and wrong seed rejected, result opens |
| B4 | Scorer: 50/25/25, kit 0-4 levels, plain sentences | [x] | Real M3 card: 46/100 Working |
| B4 | Evaluator: Gemini (`gemini-3.5-flash-lite`, temp 0), keyword fallback EN/KN/HI, quote check, retry on 503, result cache | [x] | Injection and invented quotes rejected; KN scored like EN |
| B4 | Skill profile with growth snapshots; live result, why and reviews routes | [x] | Smoke 52/52 (16 live) |
| B5 | Readiness, dashboard, roadmap, milestones | [x] | Live; week state computed from levels |
| B6 | Ed25519 keys, sign, verify, issuer.json, revoke, QR, PDF | [x] | Live; tampered copy fails signature check |
| B7 | Recruiter search and fit, candidate detail, audit log, shortlist, CSV, institution aggregates | [x] | Live; no name, gender or college in responses |
| B8 | Fairness run, probe invariance, counterfactual, scorer agreement, item stats | [~] | Live; outcome and 0-4 scale changed last, not re-run |
| B9 | Prove your project (repo reader, questions, live change) | [x] | Live; sample repo bundled for no network |
| B10 | Unit and API tests, tamper test, `npm audit` fixes, README | [~] | 48 unit tests pass, `npm run smoke` 57 of 57, `npm run e2e` passes on Atlas (`npm test`: calibrate, engine, token, hash chain, signature tamper). No API tests yet. 7 audit warnings open: the fixes are major upgrades (zod 4, react-router 7, mongoose) |
| B11 | Desktop exam app (Rust, Tauri) and integrity tiers | [x] | `npm run e2e` on Atlas: verified device report gives secure tier, tampered report falls back with a flag, flags for speed, paste, screen leaving and typing, follow-up question asked, answered and scored (Gemini), recruiter sees tier and flags. Desktop window launches and renders the client; exam mode itself (lock, rescans, focus) is not yet exercised by hand. Client tasks D-03 to D-06 pending |
| B14 | Human review with evidence: detail view, second model opinion, confirm, change or decline with a written reason shown to the learner; back button on every page | [x] | `npm run e2e:reviews` on Atlas: all pass (evidence, recheck changes nothing, validation, decisions, audit, learner sees outcome, level restored). Admin screen and learner page checked in the browser (evidence and second-opinion buttons); decision save checked by the e2e only |
| B13 | Verified code-challenge generation (model writes task, tests and two solutions; server runs them; admin approves) | [x] | `npm run e2e:challenges`: live run of 3 tasks, 2 rejected by the checks, 1 passed and was approved and removed; 75 unit tests; smoke 69 of 69. No admin screen yet (task for the client) |
| B12 | Learning library, timed written pressure checks, model-written project and learning questions | [x] | `npm run e2e:learning` on Atlas: 381 topics, study gate, two-stage check, injection answer scores 0, cooldown, retry scene, completion, late answer fails, project questions written from the sample repo code and grounded. Not tried with real learners; pass line 60 and times are starting values. Client screens are task F-11 |

## Endpoints by screen

| Screen | Endpoints | Status |
|---|---|---|
| W0 Sign in | login, logout, me, forgot-password | [x] live |
| M1 Onboarding | roles, learners/me (get, patch) | [x] live |
| M6, W1 Learner home | learners/me/dashboard, skills/me | [x] live |
| M2 Challenge runner | assessments, next, run, submit | [x] live |
| M2 Challenge runner | offline-pack, sync | [~] live in code, not run against a database |
| M3 Result | attempts/:id/result, skills/me/:id/why, reviews | [x] live |
| M4 Roadmap | roadmaps/me, rebuild, milestone | [x] live |
| M5 Credential | credentials, credentials/me | [x] live |
| M5 Credential | qr.png, card.pdf | [~] implemented in credentialService; not run against a database |
| W2 Prove project | projects, rescan, answers, live-change | [x] live |
| W3, W4 Recruiter | roles, search, candidate, shortlist, export | [x] live |
| W5 Institution | overview, heatmap, gaps, timeline, report.csv | [x] live |
| W6 Verify | verify/:id, issuer.json, revoke | [x] live |
| W7 Admin | fairness, item stats, reviews, audit log | [x] live |

## Open items

- [x] `calibrate.ts` written and seeded: 40 calibrated.
- [x] `GEMINI_API_KEY` set; model id `gemini-3.5-flash-lite` answers.
- [ ] Commit and push B4.
- [x] Frontend screens W0-W7 and M1-M6 built against the API (live and stub routes); responsive with phone tabs.
- [ ] Team decision: show levels 0 (None) and 4 (Advanced) in the UI.
- [ ] Figma screens for the admin review queue and revoke credential.
- [ ] Rotate the Atlas password after the hackathon.
- [x] B0 to B2 pushed to `Karthik` (9bfdb96).
- [x] B3 pushed to `Karthik` (82fe53e).
- [ ] Re-run smoke and a fairness run after the last scorer and fairness changes.
- [ ] Run `npm run seed` before a demo (smoke issues a new credential for L004).
- [ ] Client Verify page: check the Ed25519 signature with issuer.json; decode the fragment as UTF-8.
- See `docs/CONTEXT_B5_B10.md` for what B5 to B9 do and what is not verified.
- [x] Pop-up questions inside lesson videos (student player, admin editor, 5 questions per video from captions). See `docs/VIDEO_QUESTIONS.md`.
- [ ] Run `npm run videos:generate` to pre-generate for the rest of the library.
- [x] Recruiter jobs, ranked matches, skill-gap view, hiring pipeline and consent-based invites (`docs/HIRING.md`). Checked against the API; screens not yet viewed in a browser.
