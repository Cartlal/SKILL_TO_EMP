# Setup, operation and testing

## 1. Requirements

| Need | Version | Used for |
|---|---|---|
| Node.js | 20 or newer | API, client, tooling |
| npm | 10 or newer | workspaces |
| MongoDB | Atlas URI, or local `mongod`, or Docker | data |
| Rust | 1.96 or newer (optional) | the desktop exam app |
| WebView2 | present on Windows 10 and 11 | the desktop app |
| Gemini API key | optional | explanation scoring (a keyword fallback works without it) |

## 2. First run

```powershell
npm install
copy server\.env.example server\.env
# edit server\.env (section 3)
npm run seed --workspace server
npm run dev:server     # http://localhost:5000/api/health
npm run dev:client     # http://localhost:5173
```

On Windows, `start-all.bat` does the install check, starts a Docker MongoDB if Docker is running, then opens the API and client in two windows. It stops if `server\.env` is missing.

The client dev server proxies `/api` to the API, so the browser uses one origin and the cookie works without extra CORS setup.

Sign in at `http://localhost:5173/login`:

| Tab | Email | Password |
|---|---|---|
| Learner | `l004@demo.test` (any `lNNN@demo.test`) | `DEMO_PASSWORD` from `server\.env` |
| Recruiter | `recruiter@demo.test` | same |
| Institution | `institution@demo.test` | same |
| Admin | `admin@demo.test` | same |

## 3. Configuration

All server settings are read once at start by `server/src/config/env.ts`. A bad value stops the server and lists every problem.

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `MONGODB_URI` | yes | none | Connection string. Treat as a secret |
| `JWT_SECRET` | yes | none | At least 32 characters. Signs sessions and offline packs. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `PORT` | no | 5000 | API port |
| `CLIENT_ORIGIN` | no | `http://localhost:5173` | Allowed browser origins, comma separated |
| `NODE_ENV` | no | development | `production` makes cookies `secure` |
| `GEMINI_API_KEY` | no | none | Enables model scoring. Without it the keyword fallback is used |
| `LLM_MODEL` | no | `gemini-3.5-flash-lite` | Model name |
| `LLM_TIMEOUT_MS` | no | 15000 | Per-call limit before falling back |
| `DEMO_PASSWORD` | no | none | 8 or more characters; the password for seeded accounts |
| `ISSUER_PRIVATE_KEY_PATH` | no | `keys/issuer_ed25519.pem` | Ed25519 key for credentials; made by `npm run keys` or on first start |
| `GITHUB_TOKEN` | no | none | Raises the GitHub rate limit for the project route |
| `HOST` | no | all addresses | Set `127.0.0.1` behind nginx. See DEPLOYMENT.md |
| `TRUST_PROXY` | no | `0` | `1` behind nginx |
| `PUBLIC_ORIGIN` | no | first `CLIENT_ORIGIN` | Public site address used in verify links and QR codes |
| `GENERATE_QUESTIONS` | no | `true` | `false` turns off model-written project and learning questions |

Never commit `server/.env` or the key file. Both are git-ignored.

## 4. Scripts

Root (`package.json`): `dev`, `dev:server`, `dev:client`, `build` (client).

Server (`npm run <name> --workspace server`):

| Script | What it does |
|---|---|
| `dev` | API with reload (`tsx watch`) |
| `build`, `start` | Compile to `dist/` and run it |
| `typecheck` | `tsc --noEmit` |
| `test` | Unit tests (`node --test` through `tsx`), 75 tests |
| `seed` | Wipe and reload the kit data. Destructive |
| `contract` | Regenerate `docs/API.md` and `docs/openapi.json` from the route table |
| `smoke` | Calls every route against the running API and checks the response shape |
| `e2e` | Real flows against the running API and database (section 6) |
| `seed:learning` | Load the 381 learning topics only. Safe on a database with progress |
| `e2e:reviews` | Live: review evidence, second opinion, decisions, audit entry and learner view; restores learner L004's level |
| `e2e:challenges` | Live: asks the model for code tasks, checks the server verification, walks review and approval, then removes its test task |
| `e2e:learning` | Learning flow end to end (section 5 of LEARNING.md). Resets learner L006's learning progress |
| `keys` | Create the issuer key if missing |

Client: `dev`, `build` (typecheck then Vite build), `preview`, `typecheck`.

Desktop: see [../desktop/README.md](../desktop/README.md).

## 5. Test layers

| Layer | Command | What it proves | Needs |
|---|---|---|---|
| Types | `npm run typecheck --workspace server` and `--workspace client` | The contract is consistent on both sides | nothing |
| Unit | `npm run test --workspace server` | Algorithms: engine, calibration, scorer, tokens, hash chain, signing, integrity flags, fingerprint, spot-check question, every task variant against reference solutions | nothing |
| Smoke | `npm run smoke --workspace server` | All 65 callable routes answer with the right shape and access rules | API and database running |
| End to end | `npm run e2e --workspace server` | The integrity and offline flows through the real API | API and database running |
| Generated code tasks | `npm run e2e:challenges --workspace server` | Model writes tasks, server verifies, admin approves; test task removed after | API, database and model key running |
| Learning end to end | `npm run e2e:learning --workspace server` | Study gate, timed check, injection resistance, completion, lateness | API and database running |
| Rust | `cargo test -p integrity-core` in `desktop/` | Blocklist, scan, key, signed report (10 tests) | Rust |

Variant tests run each alternative task through the real sandbox with a reference solution (`server/src/seed/referenceSolutions.ts`). Reference solutions are test data and are never served.

## 6. What the end-to-end run checks

1. A learner registers a desktop device; repeating is accepted; a second learner cannot take the same id with another key.
2. A practice run returns counts only.
3. A live attempt with a signed desktop report is `secure`. A tampered report falls back to `standard` with a flag.
4. Fast answers, large pastes, leaving the screen and one-run typing each produce their flag.
5. The code fingerprint and variant index are stored.
6. A follow-up question is created, listed as pending, shows a real line, accepts one answer, is scored, and cannot be answered twice or by another learner.
7. The offline pack has no tests or keys. A synced answer is accepted; a re-sync is a duplicate; a forged token and a wrong seed are rejected; the result screen opens.
8. The recruiter sees tier and flags and no name, email or college.

Last full result on the shared Atlas database: all checks passed, with Gemini scoring the live attempts.

## 7. Regenerating the API list

After changing `server/src/contract/routes.ts` or a shared schema:

```powershell
npm run contract --workspace server
```

Commit the updated `docs/API.md` and `docs/openapi.json` with the change. Do not edit them by hand.

## 8. Building for production

```powershell
npm run build                         # client bundle in client/dist
npm run build --workspace server      # server/dist
```

Set `NODE_ENV=production` (secure cookies), a real `CLIENT_ORIGIN`, and serve the client over HTTPS. The desktop app embeds `client/dist` (see its README).

## 9. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Server exits with "Invalid environment" | A value in `server/.env` is missing or too short; the message lists each one |
| `ECONNREFUSED` or timeout to MongoDB | Wrong `MONGODB_URI`, Atlas IP allow-list, or Docker not running |
| 401 on every call from the browser | Cookie not sent: use the Vite proxy (`localhost:5173`), and check `CLIENT_ORIGIN` matches the page origin |
| 429 on sign-in | More than 10 failed sign-ins in 15 minutes; wait, or restart the dev API |
| Scores look "keyword" scored | `GEMINI_API_KEY` missing, wrong, or calls timing out; check `scoredBy` on the result |
| Smoke or e2e cannot connect | API not running on port 5000 |
| Seed prints 0 calibrated | History has fewer than 20 answers per item; items keep the kit difficulty |
| Desktop build fails on a fresh clone | Install Rust and the MSVC build tools; run `cargo build` in `desktop/` |
| Fonts differ offline | Fonts load from Google Fonts today; see task F-08 |
