# Desktop exam app and anti-cheating design

Status: decided 20 Dec 2026. Owners: Claude (Rust app, server, shared schemas), Antigravity (client changes). Task lists are in `.agent-comms/`.

## 1. What we can and cannot promise

No software can fully stop cheating on a device the student controls. A second phone on the desk, a person in the room, or a modified operating system cannot be seen by any app we ship. This design raises the cost of cheating, makes it visible, and says honestly how much assurance each result carries. Demo claims must use these words: "reduces and flags", never "prevents".

## 2. Two assurance tiers

Every graded attempt records a tier. The tier is context for recruiters and never changes a score or rank automatically (this keeps the rule in `PROJECT_PLAN.md` section 9).

| Tier | Where it runs | What backs it |
|---|---|---|
| `standard` | Browser, PWA on a phone | Client signals plus server checks (section 4) |
| `secure` | Desktop app | Everything in `standard`, plus a signed report from the desktop app that the environment was clean (section 3) |

The desktop app is optional. Many learners only have a phone, and requiring a laptop would exclude them. A learner may retake any skill in the desktop app to earn the `secure` mark on a credential.

## 3. Desktop app (Rust, Tauri 2)

Location: `desktop/`. A Rust workspace with two crates:
- `desktop/integrity-core`: plain Rust library with all logic that can be tested without a window: blocklist, process scan, report building and signing, device key. Covered by `cargo test`.
- `desktop/src-tauri`: the Tauri shell. Loads the built client (`client/dist`) in a webview and exposes a few commands to it.

Exam mode (started by the client when a graded challenge begins, ended on submit or leave):
1. Scan running processes against a blocklist of categories: screen sharing and recording, remote desktop, AI assistants, local model servers, web browsers, chat and messaging, virtual machines, and similar. The student sees the names of the blocked programs found and is asked to close them. The app never kills another program by itself, so no unsaved work is lost.
2. Fullscreen window, always on top, no developer tools or context menu in release builds, single instance, exit asks for confirmation.
3. Rescan every 5 seconds. A new blocked program, or focus loss, is counted and shown as a warning, not an instant failure.
4. At submit, the app builds a report, signs it with the install's Ed25519 key, and the client attaches it to the submission.

Privacy limits (the app must keep to these):
- It reads only the process name. No window titles, screenshots, keystrokes, files, clipboard, camera or microphone.
- It sends only: blocked category names, counts, focus-loss count and duration. Never the full process list and never the names of programs outside the blocklist.
- Scanning runs only while exam mode is on, and the student is told before it starts.

Device trust: on first run the app creates an Ed25519 key pair in the user's data folder. The public key is registered with the server for the signed-in learner. The server accepts a `secure` tier only for a report whose signature verifies against a registered key and is bound to that attempt id and time window. A plain browser cannot claim `secure`. A determined attacker who extracts the key still can; this is a deterrent, not a lock.

## 4. Standard tier: phone and browser

A phone cannot be locked down from a web app, and nothing can see a second phone on the desk. So the layers are checks on behaviour and, above all, checks on understanding: a person who copies an answer usually cannot handle a small change to it.

Checks on understanding (the strongest):
- Follow-up on your own code (spot check). After a correct code answer that reached level 3 or higher, jumped two levels or more, or carries a flag, the learner gets one short question about a line of their own code: what it does and what would go wrong if it were removed. It is scored with the same rubric scorer. The result is context for recruiters. It never lowers a level by itself, and a failed check offers a human review. Endpoints: `GET /api/spot-checks/pending`, `GET /api/spot-checks/:id`, `POST /api/spot-checks/:id/answer`.
- Per-learner task variants. Some code items have alternative tasks (for example sum of even numbers, odd numbers, multiples of three). The variant is picked from a seed fixed per learner and item, so a neighbour's correct answer usually solves a different function. Skill, difficulty and rubric stay the same. Offline packs use the same rule through `variantSeed`.

Checks on behaviour (weaker, shown as flags only):
- Typing pattern: keystrokes, corrections, longest pause and number of long pauses. A long answer typed in one run with almost no corrections is flagged.
- Timing: an answer faster than a plausible floor for the item type.
- Focus and paste: paste count and size, tab switches, time hidden.
- Similarity: the code's shape (names, spacing and comments removed) matches other learners' answers to the same item.
- Explanation check: an English explanation that mentions nothing from the code.

Flags are stored with the attempt as plain-language reasons, shown to recruiters as context, and open to the learner's "request human review". Thresholds are in `server/src/services/integrity/flags.ts`.

Not done: native phone lock (Android screen pinning) needs the Capacitor APK (C1), which stays a Could. Item pools with more variants per item are content work that can continue after the demo.

## 5. Contract changes

New in `shared/` (Claude): `integritySignalsSchema` (now with typing counters), `deviceReportSchema`, `deviceReport` on the submit body, `spotCheckId` on the submit result, and the spot check schemas. New endpoints: `POST /api/integrity/devices`, `GET /api/integrity/devices/me` and the three spot check endpoints. The recruiter candidate view gains `tier`, `flags` and a `pending` spot check state. `docs/API.md` is regenerated from the registry as usual.

## 6. Out of scope

- Webcam, microphone, screen recording or screenshots.
- Killing or hiding other programs.
- Kernel drivers, rootkit-style hooks, or anything needing administrator rights.
- Detecting a second device.
- Auto-rejecting or auto-downgrading a learner because of a flag.
