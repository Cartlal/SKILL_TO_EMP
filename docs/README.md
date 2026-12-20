# Documentation index

Start with the project README at the repository root, then pick what you need.

## Understand the system

| Document | Contents |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | What the system does, repository layout, runtime view, server layers, API contract, request lifecycle, design decisions, known limits |
| [ALGORITHMS.md](ALGORITHMS.md) | Adaptive engine, calibration, scorer and levels, evaluator, gap and readiness, roadmap, integrity flags, variants, spot check, hash chain, search, project verification, fairness audit, sandbox |
| [DATA_MODEL.md](DATA_MODEL.md) | Every collection, key fields, indexes, invariants, seed counts |
| [CREDENTIALS.md](CREDENTIALS.md) | Signed payload, canonical JSON and Ed25519, share link, tamper diff, revocation |
| [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md) | Secrets, sessions, headers, input handling, privacy by construction, anti-cheating limits, fairness controls |
| [DESKTOP_AND_INTEGRITY.md](DESKTOP_AND_INTEGRITY.md) | Desktop exam app, tiers, phone and browser checks, device trust |
| [LEARNING.md](LEARNING.md) | Learning library, study gate, timed two-stage pressure checks, rules, routes, tests |
| [USER_FLOW.md](USER_FLOW.md) | Learner journey: sign up, profile steps, resume scan, GitHub import, first challenge |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Server layout, production settings, nginx rules, update steps, desktop release |
| [DYNAMIC_QUESTIONS.md](DYNAMIC_QUESTIONS.md) | Which questions the model writes on demand (project code, learning checks), validation, cache, fallbacks, switch |
| [CLIENT_GUIDE.md](CLIENT_GUIDE.md) | Client folders, routes, API helper, languages, signals, offline, accessibility, adding a screen |

## Run and test

| Document | Contents |
|---|---|
| [OPERATIONS.md](OPERATIONS.md) | Requirements, first run, environment variables, scripts, test layers, production build, troubleshooting |
| [../desktop/README.md](../desktop/README.md) | Building and testing the Rust app |
| [STATUS.md](STATUS.md) | Task-by-task state with what was verified |

## Reference

| Document | Contents |
|---|---|
| [API.md](API.md) | Route table, generated from `server/src/contract/routes.ts` |
| [openapi.json](openapi.json) | OpenAPI file, generated |
| `diagrams/` | Architecture and flow diagrams |

## Plans and history

| Document | Contents |
|---|---|
| [PROJECT_PLAN.md](PROJECT_PLAN.md) | Current plan: scope, out of scope, stack, standards |
| [BACKEND_PLAN.md](BACKEND_PLAN.md) | Backend design and build order (some details have moved on; the code and ALGORITHMS.md win) |
| [PLAN.md](PLAN.md) | Original build plan |
| [CONTEXT_B5_B10.md](CONTEXT_B5_B10.md) | Working notes for backend tasks B5 to B10 |

## Keeping the docs right

- API.md and openapi.json are generated. Run `npm run contract --workspace server` after a route or schema change.
- When a rule or constant changes in code, change it in ALGORITHMS.md in the same commit.
- Do not use emojis. Say "reduces and flags", not "prevents", about cheating.
