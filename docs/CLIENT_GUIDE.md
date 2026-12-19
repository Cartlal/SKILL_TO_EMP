# Client guide

The client is a React 18 single-page app built with Vite, written in TypeScript, installable as a PWA. It is the same build in the browser, on a phone, and inside the desktop exam app.

## 1. Folder map

```
client/src/
  main.tsx, App.tsx          entry, providers, routes
  styles.css                 the whole visual system (CSS variables, components)
  components/
    Shell.tsx                page frame: sidebar (desktop), tab bar (mobile), top bar
    ui.tsx                   shared building blocks (panel, badge, bar, tables, states)
    charts.tsx               small SVG charts (growth line, bars)
    ExamModeUI.tsx           exam banner and lock notices
  lib/
    api.ts                   api(), get/post/patch/del, useApi(), ApiError
    auth.tsx                 AuthProvider, useAuth, home path per role
    learnerApi.ts            typed calls for learner screens
    desktop.ts, useDesktopExam.ts   bridge to the Rust shell (no-op in a browser)
    useAttemptSignals.ts     paste, focus and typing counters, draft save, fullscreen helpers
    offlineQueue.ts, useOfflineQueue.ts   IndexedDB pack and queued answers, sync
    useVoiceInput.ts, languages.ts        speech to text and language list
    verify.ts                browser-side credential check
  i18n/                      en.json, kn.json, hi.json and setup
  pages/                     learner, recruiter, institution, admin, verify, Login
```

## 2. Routes

| Path | Role | Screen |
|---|---|---|
| `/login` | public | Sign in (role tabs, language switch, verify link) |
| `/verify`, `/verify/:id` | public | Credential check |
| `/learner` | learner | Home: readiness, skills, next step |
| `/learner/onboarding` | learner | Pick language, role, hours, access options |
| `/learner/challenge` | learner | Adaptive challenge with code editor and explanation |
| `/learner/result`, `/learner/result/:id` | learner | Score, level and why |
| `/learner/spot-check/:id` | learner | Follow-up question on the learner's own code |
| `/learner/roadmap` | learner | Week-by-week plan |
| `/learner/project` | learner | Prove your project |
| `/learner/credential` | learner | Issue, share, QR, PDF |
| `/recruiter`, `/recruiter/shortlist`, `/recruiter/candidates/:pseudonym` | recruiter | Blind search, shortlist, evidence |
| `/institution` | institution | Cohort aggregates |
| `/admin`, `/admin/items`, `/admin/reviews`, `/admin/audit-log` | admin | Fairness, item bank, reviews, audit log |

`page(role, element)` in `App.tsx` redirects a signed-out visitor to `/login` and a wrong-role visitor to their own home.

## 3. Talking to the API

`api(method, path, body)` calls `/api/...` with `credentials: 'include'`, parses the envelope, returns `data`, and throws `ApiError(status, code, message, details)` on failure. `useApi(path)` wraps a GET for a screen and returns `{ data, error, loading, reload }`. Screens show loading, error and empty states from `ui.tsx` rather than a blank page.

Types come from the `shared` workspace, so a changed field is a compile error in both client and server.

## 4. Languages

- Interface languages: English, Kannada, Hindi (`i18n/*.json`, i18next). The language is stored on the learner and can be switched on the login screen.
- Voice input accepts more speech locales than the interface supports (Marathi, Tamil, Telugu); the interface for them is out of scope.
- Text is never cut to fit: containers wrap (`overflow-wrap`), because Kannada and Hindi are longer than English.

## 5. The challenge screen and integrity signals

`useAttemptSignals` records, for the current attempt: paste count and largest paste, tab switches and time out of focus, keystrokes, corrections, longest pause and pause count, and total time. They are sent with the submit as `signals`. The hook also keeps an unsent draft in storage so a refresh does not lose work, and provides fullscreen and context-menu helpers used in exam mode.

In the desktop app, `useDesktopExam` calls `startExam(attemptId)` when an item opens and `endExam()` on submit to get the signed report, which goes in `deviceReport`. In a browser these calls do nothing and the attempt stays at the standard tier. The first time a learner opens the desktop app, `registerDesktopDeviceOnce` registers the device key.

## 6. Offline

- `downloadAndSaveOfflinePack()` stores up to three items and the signed pack token in IndexedDB.
- Answers made offline are queued (`waiting`) with a `clientAttemptId` (a UUID).
- When the connection returns, `syncWaitingSubmissions()` posts them. Each becomes `synced` or `rejected` (with the reason), and a repeat is reported as a duplicate, never counted twice.
- The service worker (`vite-plugin-pwa`, auto update) precaches the app shell. API calls are never cached.

## 7. Accessibility and responsiveness

- Touch targets are at least 44 px. Focus is always visible. Reduced-motion users get no transitions.
- Per-learner options (untimed, voice input, large text) are honoured on the challenge screen.
- Layout: sidebar on wide screens, bottom tab bar on small ones.
- Colour is never the only signal; states have text.

## 8. Visual rules

The Figma file "SKILL_TO_EMP - Screens" is the visual authority: mostly white with black as emphasis, flat panels, square corners, Barlow Condensed for headings, Barlow for text, IBM Plex Mono for labels. No glassmorphism, gradients or decorative motion. Planned fixes are tracked as F-07 to F-10 (light login panel, bundled fonts, SVG icons, optional dark theme).

## 9. Adding a screen

1. Add the route to `App.tsx` with `page('<role>', ...)`.
2. Add any new request or response schema to `shared/src` and the route to `server/src/contract/routes.ts`.
3. Call it through `api` or `useApi`. Handle loading, error and empty.
4. Put every user-facing string in all three `i18n/*.json` files.
5. Run `npm run typecheck --workspace client` and `npm run build --workspace client`.
