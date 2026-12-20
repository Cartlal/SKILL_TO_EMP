# SKILL_TO_EMP

Verified skills to employment. A learner solves an adaptive challenge and explains it in their own words. The platform scores it against a visible rubric, signs the result as a credential that anyone can verify without signing in, shows a week-by-week roadmap to the job they want, and lets recruiters search by proven skill with the name and college hidden.

Built for CodeBharat 2026, Problem Context 3. All people and data are mock data from the organisers' kit.

Stack: TypeScript everywhere. React 18 and Vite (PWA), Node 20 and Express, MongoDB with Mongoose, Zod schemas shared between client and server, Ed25519 credentials, Gemini for explanation scoring (with a keyword fallback), and an optional Rust (Tauri 2) exam app.

## What it does

| For | What they get |
|---|---|
| Learners | A 381-topic learning library where a topic counts as completed only after a timed, written, two-stage check (no multiple choice), adaptive challenges in English, Kannada, Hindi and Marathi, a "why this level" explanation, a roadmap, a signed credential, offline answers that sync later, optional voice input |
| Recruiters | Blind search by skill, level and language or by free text, evidence with a hash-chain check, shortlist, integrity context that never changes rank |
| Institutions | Cohort numbers over groups of 5 or more, never a student row |
| Admins | Fairness audit (four-fifths rule and probe checks), item statistics, human review requests, audit log |
| Anyone | A verify page that checks a credential's signature in the browser and shows revoked or edited ones |

## Quick start

Needs Node 20 or newer and a MongoDB (Atlas URI, local `mongod`, or Docker).

```powershell
npm install
copy server\.env.example server\.env
```

Edit `server\.env` (at least `MONGODB_URI` and a `JWT_SECRET` of 32 or more characters; see [docs/OPERATIONS.md](docs/OPERATIONS.md)), then:

```powershell
npm run seed --workspace server     # loads the mock kit. Wipes existing data
npm run dev:server                  # API on http://localhost:5000
npm run dev:client                  # client on http://localhost:5173
```

On Windows, `start-all.bat` does the same and opens the browser.

Sign in as a learner with `l004@demo.test`, or `recruiter@demo.test`, `institution@demo.test`, `admin@demo.test`. The password is `DEMO_PASSWORD` in `server\.env`.

## Configuration

| Variable | Required | Purpose |
|---|---|---|
| `MONGODB_URI` | yes | Database connection |
| `JWT_SECRET` | yes | 32 or more characters; signs sessions and offline packs |
| `CLIENT_ORIGIN` | no | Allowed browser origins, comma separated (default `http://localhost:5173`) |
| `PORT` | no | API port (default 5000) |
| `GEMINI_API_KEY`, `LLM_MODEL`, `LLM_TIMEOUT_MS` | no | Model scoring; without a key a keyword fallback is used |
| `DEMO_PASSWORD` | no | Password for seeded demo accounts |
| `ISSUER_PRIVATE_KEY_PATH` | no | Ed25519 key for credentials, created on first start |
| `GITHUB_TOKEN` | no | Higher GitHub rate limit for the project route |
| `HOST`, `TRUST_PROXY`, `PUBLIC_ORIGIN` | no | Deployment behind nginx; see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| `GENERATE_QUESTIONS` | no | `true` (default) lets the model write project and learning questions; `false` uses only written ones |

Secrets live only in `server/.env`, which is git-ignored. Full table and troubleshooting: [docs/OPERATIONS.md](docs/OPERATIONS.md).

## Usage in one minute

1. Sign in as a learner, pick a target role, start a challenge.
2. Write code, press run to see test counts, then submit with an explanation.
3. Open the result to see the score, level and the reason in three plain sentences.
4. For a high or sudden level, a short follow-up question about your own code appears.
5. When ready, issue a credential, copy the share link, and open it in a private window to see it verify.
6. Sign in as the recruiter and search for the same skill: the learner shows as a pseudonym only.

## Tests

```powershell
npm run typecheck --workspace server
npm run typecheck --workspace client
npm run test --workspace server        # 75 unit tests, no database needed
npm run smoke --workspace server       # every route, needs the API running
npm run e2e --workspace server         # integrity and offline flows, needs the API running
npm run e2e:learning --workspace server # learning checks, needs the API running
npm run e2e:reviews --workspace server    # human review flow, needs the API running
npm run e2e:challenges --workspace server # model-written code tasks, verification and review, needs the API running
```

Desktop: `cargo test -p integrity-core` inside `desktop/`.

## Repository layout

```
client/    React + Vite PWA
server/    Express API, Mongoose models, services, seed, contract tools
shared/    Zod schemas and types used by both sides
desktop/   Rust workspace: integrity-core crate and the Tauri exam shell
docs/      Documentation (start at docs/README.md)
```

## Documentation

| Document | Read it for |
|---|---|
| [docs/README.md](docs/README.md) | Index of everything |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Layers, request flow, decisions |
| [docs/ALGORITHMS.md](docs/ALGORITHMS.md) | Every scoring, adaptive, fairness and integrity rule with its constants |
| [docs/DATA_MODEL.md](docs/DATA_MODEL.md) | Collections, fields, indexes, seed counts |
| [docs/CREDENTIALS.md](docs/CREDENTIALS.md) | What is signed, how to verify, revocation |
| [docs/SECURITY_AND_PRIVACY.md](docs/SECURITY_AND_PRIVACY.md) | Threats, controls, honest limits |
| [docs/DESKTOP_AND_INTEGRITY.md](docs/DESKTOP_AND_INTEGRITY.md) | Exam app and anti-cheating design |
| [docs/LEARNING.md](docs/LEARNING.md) | Learning library and the written pressure checks that mark a topic completed |
| [docs/DYNAMIC_QUESTIONS.md](docs/DYNAMIC_QUESTIONS.md) | Questions written by the model from the learner's code or topic, and how they are kept honest |
| [docs/CLIENT_GUIDE.md](docs/CLIENT_GUIDE.md) | Client structure, routes, offline, languages |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Setup, scripts, tests, troubleshooting |
| [docs/API.md](docs/API.md), [docs/openapi.json](docs/openapi.json) | The 67 routes (generated) |
| [docs/STATUS.md](docs/STATUS.md) | What is built and verified, what is not |
| [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md) | Scope, out of scope, standards |

## Standards

- TypeScript strict. No emojis in code, docs, commits or config.
- API envelope `{ success, data }` or `{ success: false, error: { message, code, details? } }`.
- Router, controller, service, model. Zod validation on every input.
- No secrets in the repository. CORS allow-list. Mock data only.
- Integrity signals are context for a person; they never change a level or a rank.
