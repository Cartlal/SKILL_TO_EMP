# Desktop exam app

Rust and Tauri 2 app that wraps the web client for graded challenges. Design and limits: [docs/DESKTOP_AND_INTEGRITY.md](../docs/DESKTOP_AND_INTEGRITY.md).

## Layout

| Path | What |
|---|---|
| `integrity-core/` | Blocklist, process scan, device key, signed report. No window needed; fully unit tested. |
| `src-tauri/` | Tauri shell: window lock, rescans, focus tracking, commands for the web client. |

## Commands the web client can call

Through `@tauri-apps/api` (`invoke`), only inside the desktop app:

| Command | Returns |
|---|---|
| `device_info` | `{ deviceId, publicKey, appVersion }`, for `POST /api/integrity/devices` |
| `scan_environment` | `{ blocked: [{ category, name }] }` for the pre-exam checklist |
| `start_exam(attemptId)` | First scan result; locks the window and starts 15 second rescans |
| `end_exam` | `{ report, signature }`, sent as `deviceReport` in the submit body |

Events the client can listen for while an exam runs: `exam://scan`, `exam://focus`, `exam://close-attempt`.

## Build and test

Requires Rust (stable) and, on Windows, the WebView2 runtime.

```powershell
cd desktop
cargo test -p integrity-core
cargo run -p skill-to-emp-exam            # dev window, loads http://localhost:5173
cargo build -p skill-to-emp-exam --release
```

Build the client first (`npm run build -w client`) for release builds: the app bundles `client/dist`.

## Privacy

The app reads process names only, and sends only blocked category names, counts and focus-loss totals. The program itself does not read window titles, files, the clipboard, the screen, the camera or the microphone, and it never ends other programs. During a Challenges exam the web page asks the learner for camera permission and runs face detection on the device (MediaPipe, loaded from the site's own files). No video or image leaves the device: only counters (camera on, face missing, more than one face, looking away) are sent, and they are context for a reviewer, never an automatic decision.
