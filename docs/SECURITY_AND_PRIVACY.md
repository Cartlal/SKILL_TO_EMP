# Security and privacy

What is protected, how, and where to look in the code. The rule of thumb: a request must not be able to reach data it has no business with, and a mistake in one layer should be caught by the next.

## 1. Secrets

- No secret is in the repository. `server/.env`, `server/keys/*.pem` and `desktop/target/` are git-ignored. `server/.env.example` lists names with empty or placeholder values.
- `JWT_SECRET` must be at least 32 characters; the server refuses to start with a weak one (`server/src/config/env.ts`).
- Secrets pasted in chat or a ticket are compromised. Rotate the Atlas password and the Gemini key if they were ever shared outside `server/.env`.
- `DEMO_PASSWORD` is shared by seeded demo accounts only. It is never a real password.

## 2. Authentication and sessions

- Sign-in checks a bcrypt hash. The hash column is `select: false`, so it is absent from every query unless a caller asks for it.
- The session is a JWT (HS256) in an `httpOnly`, `sameSite=lax` cookie named `ste_session`, `secure` in production. JavaScript cannot read it.
- `requireAuth` verifies the cookie; `requireRole(...)` checks the role claim. Learner routes also confirm the object belongs to the learner (assessment, attempt, credential, spot check).
- `POST /auth/login` is limited to 10 failed attempts per 15 minutes; successful sign-ins do not count. All routes: 300 requests per minute.

## 3. Transport and headers

- `helmet` sets standard security headers. `x-powered-by` is off.
- CORS accepts only origins in `CLIENT_ORIGIN` (comma separated) and sends credentials. There is no wildcard.
- JSON bodies are capped at 200 kB.

## 4. Input handling

- Every body, query and parameter goes through a shared Zod schema before a controller sees it. Unknown shapes return 422.
- Database access is through Mongoose with typed queries. Search terms used in regular expressions are escaped (`needParser.ts`).
- Learner code never runs in the API process. It runs in a worker with a fresh `vm` context, no host objects, a memory cap and a hard time limit (see ALGORITHMS section 13).
- The project route fetches only GitHub repositories, within file, size and time limits.

## 5. Privacy by construction

| Data | Where it can be read | Where it cannot |
|---|---|---|
| Real name (`displayName`) | the learner's own profile | recruiter, institution, credential, verify page |
| College, gender, marks (`auditOnly`) | the fairness audit only | scoring, search, credentials, any learner or recruiter response |
| Email | sign-in | recruiter, institution, credential |
| Hidden tests and answer keys | the sandbox and scorer | every response |
| Per-learner rows | the learner | institution (counts over 5 or more learners only) |

Recruiter reads use a projection (`pseudonym`, `targetRoleId`, `workLanguages`) so a name cannot reach a recruiter by mistake, and the response types have no field for one.

Audit log entries use pseudonyms or role names as `actor`. They never hold a real name.

## 6. Anti-cheating and its honest limits

- The platform reduces and flags; it does not prevent.
- Layers: per-learner task variants, a follow-up question on the learner's own code, similarity matching, behaviour signals (paste, focus, typing), and an optional desktop app that checks for screen-sharing, remote-control, AI-assistant, messaging and virtual-machine programs by process name.
- A second device (a phone beside the screen) cannot be detected. The follow-up question is the answer to that, because it asks the learner to explain their own code.
- Flags never change a level, never reject an attempt and never change a recruiter's ranking. Thresholds are generous, and reasons are written in plain language so a person can judge.
- No webcam proctoring.

## 7. The desktop app's privacy contract

- Reads process names only; it does not read window contents, files, keystrokes, screens or network traffic.
- Only category names and counts leave the app, inside a signed report.
- It never closes or alters other programs.
- Rescans every 15 seconds only while an exam is running, and stops when it ends.
- The device key is a 32-byte seed stored in the app's data folder. The device id is derived from the public key, so a second learner cannot claim someone else's id.

## 8. Fairness controls

- Four-fifths rule on pass rates across language, device, connectivity, gender and college tier (see ALGORITHMS section 11).
- Probe sets check that a name, gender, college or language label does not change a score.
- Groups under 5 learners are never flagged or shown alone.
- Open-answer scoring tops out at level 3 and says so on screen.

## 9. Known gaps

- The issuer key is a demo key held on disk.
- Sessions are not revocable before expiry other than by clearing the cookie.
- `npm audit` reports seven moderate findings whose fixes need major upgrades.
- Rate limits are per process; a multi-instance deployment needs a shared store.
