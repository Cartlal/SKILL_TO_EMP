# Architecture

How the system is put together, how a request moves through it, and where each rule lives. Read this before changing code. Algorithms are in [ALGORITHMS.md](ALGORITHMS.md), the data in [DATA_MODEL.md](DATA_MODEL.md), the safeguards in [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md).

## 1. What the system does

SKILL_TO_EMP turns what a learner can do into proof an employer can trust, without showing the employer who the learner is.

1. A learner picks a target job and takes short adaptive challenges in English, Kannada, Hindi or Marathi (the interface languages) and explains the answer in their own words.
2. The server grades the code against hidden tests, scores the explanation against a visible rubric, and gives a level from 0 to 4 with a plain-language reason.
3. Proven levels build a skill profile. The gap to the target job becomes a week-by-week roadmap of free resources.
4. A learner who is ready can issue a signed credential. Anyone can verify it on a public page without signing in.
5. Recruiters search by proven skill. Names, colleges and gender are not in any response they can reach.
6. Institutions see cohort numbers (never individual rows). Admins review fairness runs, flagged items and review requests.

The platform is a hackathon build (CodeBharat 2026, Problem Context 3). All people in it are mock data from the organisers' kit.

## 2. Repository layout

```
SKILL_TO_EMP/
  client/      React 18 + Vite PWA (TypeScript)
  server/      Express API (TypeScript), Mongoose models, services, seed, contract tools
  shared/      Zod schemas and types used by both sides (the API contract)
  desktop/     Rust workspace: integrity-core crate and the Tauri exam shell
  docs/        This documentation, plans, generated API list and OpenAPI file
  start-all.bat  Starts Docker MongoDB (if present), the API and the client
```

npm workspaces tie `client`, `server` and `shared` together. `shared` is imported by name (`import { ... } from 'shared'`), so a schema change is seen by both sides at compile time. `desktop` is a Cargo workspace and is independent of npm.

## 3. Runtime view

```
 Browser / PWA (React)         Desktop exam app (Tauri, optional)
        |                                |
        |  same React client inside a    |  Rust: process scan, focus, signed report
        |  WebView                       |
        +----------------+---------------+
                         | HTTPS, JSON, httpOnly cookie
                         v
                  Express API  (/api/*)
   helmet, CORS allow-list, request log, JSON limit 200 kB, rate limit
        |
   router --> validate (Zod) --> controller --> service --> Mongoose model --> MongoDB
        |                                          |
        |                                          +--> Sandbox worker (vm) for learner code
        |                                          +--> Gemini (rubric ticks), keyword fallback
        |                                          +--> Ed25519 signer (credentials)
        v
   errorHandler: every failure becomes the error envelope
```

The client in the desktop app is the same build as the website. The desktop shell adds a Rust bridge (`window.__TAURI__` commands and events) that the client uses only when present.

## 4. Server layering

Each layer has one job. Dependencies point downwards only.

| Layer | Folder | Responsibility | Must not |
|---|---|---|---|
| Router | `server/src/routes/api.ts` | Maps path and method to a handler, attaches `requireAuth`, `requireRole`, `validate(...)` and limiters | Hold logic |
| Middleware | `server/src/middleware/` | Cross-cutting: auth, role gate, validation, rate limit, request log, error handler | Touch the database |
| Controller | `server/src/controllers/` | Reads the validated request, calls one service function, sends `ok(res, data)` | Contain rules or queries |
| Service | `server/src/services/` | All business rules and queries. Built by factories that take their dependencies (models, clocks, keys), so tests pass fakes | Read `req` or `res` |
| Model | `server/src/models/` | Mongoose schemas, indexes and exported types | Hold rules |
| Contract | `server/src/contract/` | Route table, generated docs, smoke and end-to-end checks | Ship in production paths |

`createApp(services, config)` in `server/src/app.ts` builds the Express app without connecting or listening, so tests can mount it directly. `server/src/services/index.ts` wires every service to its models in one place.

### 4.1 Service map

| Service | Folder | What it owns |
|---|---|---|
| auth | `services/auth` | bcrypt check, session JWT, offline pack token (`token.ts`) |
| learner / home | `services/home` | Learner profile, dashboard, growth points |
| assessment | `services/assessment` | Start, next, run, submit, offline pack and sync, per-learner variants |
| adaptive | `services/adaptive` | Ability update, next-item choice, stopping rule, difficulty calibration |
| runner | `services/runner` | Sandboxed execution of learner code against hidden tests |
| scorer / scoring | `services/scorer`, `services/scoring` | Points, level, "why this level" |
| evaluator | `services/evaluator` | Rubric ticks from Gemini with a cached keyword fallback |
| integrity | `services/integrity` | Tiers, flags, device registration, signed report check, code fingerprint |
| learning | `services/learning` | Topic status, study gate, timed two-stage checks, completion (see LEARNING.md) |
| spotcheck | `services/spotcheck` | Follow-up question on the learner's own code |
| gap / roadmap | `services/gap` | Gap rows, readiness, fit, ordering, weekly plan |
| credential | `services/credential` | Payload, canonical JSON, Ed25519 signature, issue, verify, revoke, QR, PDF |
| chain | `services/chain` | Attempt hash chain |
| recruiter | `services/recruiter` | Blind search, need parser, candidate evidence, shortlist |
| institution | `services/institution` | Cohort aggregates with small-group masking |
| fairness / admin | `services/fairness`, `services/admin` | Audit maths, runs, item stats, reviews, audit log |
| project | `services/project` | Repository reader, skill detection, questions, live change, credit |

## 5. The API contract

- One source of truth: `shared/src/*.ts` holds Zod schemas. The client and the server both import them, so a field cannot differ between them.
- `server/src/contract/routes.ts` is the route table (method, path, access, screen, status, purpose). `npm run contract` generates [API.md](API.md) and [openapi.json](openapi.json) from it. Never edit those by hand.
- Envelope on every response:
  - Success: `{ "success": true, "data": ... }`
  - Failure: `{ "success": false, "error": { "message", "code", "details?" } }`
- Status codes in use: 200, 201, 400 `BAD_REQUEST` or `BAD_JSON`, 401 `UNAUTHORIZED`, 403 `FORBIDDEN`, 404 `NOT_FOUND`, 409 conflicts (for example `NOT_READY`), 422 `VALIDATION`, 429 `RATE_LIMITED`, 501 `NOT_IMPLEMENTED`, 500 `INTERNAL`.
- Validation (`validate(schema, 'body' | 'query' | 'params')`) replaces the request part with the parsed value, so controllers see trimmed, lower-cased, defaulted, correctly typed data. Failures return 422 with `details: [{ path, message }]`.
- Unknown errors are logged on the server and returned as a generic 500. Stack traces and query text never reach a client.

Current state: 74 routes, all live.

## 6. Request lifecycle, step by step

Example: `POST /api/attempts/:id/submit`.

1. `helmet` sets security headers. `cors` allows only configured origins and credentials.
2. `requestLog` records the request line.
3. `express.json` parses the body (limit 200 kB; larger bodies are rejected).
4. `cookieParser` reads the cookie. `apiLimiter` allows 300 requests per minute per client.
5. `requireAuth` verifies the `ste_session` JWT. `requireRole('learner')` checks the role claim.
6. `validate(submitBodySchema)` parses the body (code, explanation, signals, optional device report).
7. The controller calls `assessment.submit(learnerId, attemptId, body)`.
8. The service loads the served item, checks it belongs to this learner and is still open, runs the hidden tests in the sandbox, asks the evaluator for rubric ticks, scores, assesses integrity, appends the attempt to the hash chain, updates the profile and ability, and may create a follow-up question.
9. The controller returns `ok(res, result)`. Any thrown `HttpError` goes to `errorHandler` and becomes the error envelope.

## 7. The client

See [CLIENT_GUIDE.md](CLIENT_GUIDE.md). In short: React Router pages per role, one `api()` helper that unwraps the envelope, i18next for EN, KN and HI, a service worker for the PWA shell, an IndexedDB queue for offline answers, and hooks that gather integrity signals.

## 8. The desktop exam app

See [DESKTOP_AND_INTEGRITY.md](DESKTOP_AND_INTEGRITY.md) and [../desktop/README.md](../desktop/README.md). It is optional. It adds a `secure` integrity tier by checking, on the learner's own machine, for screen sharing, remote control and similar tools, and by signing a short report that the server verifies.

## 9. Design decisions and why

| Decision | Reason |
|---|---|
| Hidden tests and answer keys never leave the server | A learner cannot read the answer from network traffic |
| Credentials carry no name, college or marks | The proof cannot be used to discriminate; a leaked credential reveals nothing private |
| Level never changes because of an integrity flag | Flags are context for a human; a false flag must not cost someone a level |
| Level 4 needs every rubric criterion met | Matches the kit's definition of Advanced |
| Items with fewer than 20 answers keep the kit difficulty | Few answers give a noisy estimate |
| Offline sync is idempotent on `clientAttemptId` | A flaky connection can retry safely |
| Desktop app is optional | Learners with only a phone must not be excluded |
| Say "reduces and flags", never "prevents" | A second device cannot be detected; the documentation must not overclaim |

## 10. Known limits

- Phone use next to the screen cannot be detected. Defences are the follow-up question, per-learner variants and similarity checks.
- Marathi, Tamil and Telugu are out of scope for the interface (see `PROJECT_PLAN.md` section 3.5).
- The desktop icon is a placeholder.
- Seven `npm audit` warnings remain; their fixes need major upgrades (zod 4, react-router 7, mongoose).
