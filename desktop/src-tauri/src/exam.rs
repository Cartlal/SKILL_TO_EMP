//! Exam mode: fullscreen lock, periodic rescans, focus tracking and the signed report.

use integrity_core::keys::DeviceKey;
use integrity_core::report::{build_report, sign_report, ReportInput, SignedReport};
use integrity_core::scan::{scan_system, ScanResult};
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State, Window, WindowEvent};

const RESCAN_EVERY: Duration = Duration::from_secs(5);

#[derive(Default)]
pub struct ExamState {
    active: bool,
    /// True when the window was locked (full screen, always on top, copy lock). The standard tier only watches.
    locked: bool,
    /// Bumped on every start and end, so a stale scan thread knows to stop.
    generation: u64,
    attempt_id: String,
    started_at: u64,
    scans: Vec<ScanResult>,
    focus_lost_count: u32,
    focus_lost_ms: u64,
    blurred_since: Option<Instant>,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

type Shared<'a> = State<'a, Mutex<ExamState>>;

/// Starts exam mode for one attempt and begins rescanning. With `lock` the window is also locked down;
/// without it the attempt is only watched, so a learner who continues despite a blocked program is still recorded.
#[tauri::command]
pub fn start_exam(
    app: AppHandle,
    window: Window,
    state: Shared<'_>,
    attempt_id: String,
    lock: Option<bool>,
) -> Result<ScanResult, String> {
    let lock = lock.unwrap_or(true);
    let first = scan_system();
    let generation = {
        let mut s = state.lock().map_err(|_| "state unavailable")?;
        if s.active {
            return Err("An exam is already in progress".into());
        }
        *s = ExamState {
            active: true,
            locked: lock,
            generation: s.generation + 1,
            attempt_id,
            started_at: now_ms(),
            scans: vec![first.clone()],
            ..ExamState::default()
        };
        s.generation
    };
    if lock {
        let _ = window.set_fullscreen(true);
        let _ = window.set_always_on_top(true);
        clear_clipboard();
        set_copy_lock(&window, true);
    }
    spawn_rescans(app, generation);
    Ok(first)
}

/// Ends exam mode, unlocks the window and returns the signed report for the client to attach.
#[tauri::command]
pub fn end_exam(
    window: Window,
    state: Shared<'_>,
    key: State<'_, DeviceKey>,
) -> Result<SignedReport, String> {
    let (report, was_locked) = {
        let mut s = state.lock().map_err(|_| "state unavailable")?;
        if !s.active {
            return Err("No exam in progress".into());
        }
        close_open_blur(&mut s);
        let was_locked = s.locked;
        s.active = false;
        s.generation += 1;
        let report = build_report(
            &key,
            ReportInput {
                attempt_id: &s.attempt_id,
                started_at: s.started_at,
                ended_at: now_ms(),
                scans: &s.scans,
                focus_lost_count: s.focus_lost_count,
                focus_lost_ms: s.focus_lost_ms,
            },
        );
        (report, was_locked)
    };
    if was_locked {
        set_copy_lock(&window, false);
        clear_clipboard();
        let _ = window.set_always_on_top(false);
        let _ = window.set_fullscreen(false);
    }
    Ok(sign_report(&key, report))
}

/// Script injected into every page the window loads (see `lib.rs`). It blocks copy, cut, paste,
/// drag and drop, the context menu and the clipboard shortcuts while the exam flag is set. The flag
/// lives in sessionStorage so a page reload during the exam keeps the lock.
pub const COPY_LOCK_SCRIPT: &str = r#"
(function () {
  if (window.__examLockInstalled) return;
  window.__examLockInstalled = true;
  var on = function () { try { return sessionStorage.getItem('__examLock') === '1'; } catch (e) { return false; } };
  var stop = function (e) { if (on()) { e.preventDefault(); e.stopImmediatePropagation(); } };
  ['copy', 'cut', 'paste', 'contextmenu', 'dragstart', 'drop', 'dragover'].forEach(function (t) {
    document.addEventListener(t, stop, true);
  });
  document.addEventListener('keydown', function (e) {
    if (!on()) return;
    var k = (e.key || '').toLowerCase();
    var combo = (e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 'a', 'insert'].indexOf(k) !== -1;
    var shiftIns = e.shiftKey && k === 'insert';
    var shiftDel = e.shiftKey && k === 'delete';
    if (combo || shiftIns || shiftDel || k === 'f12' || ((e.ctrlKey || e.metaKey) && e.shiftKey && (k === 'i' || k === 'j' || k === 'c'))) {
      e.preventDefault(); e.stopImmediatePropagation();
    }
  }, true);
})();
"#;

/// Turns the copy lock on or off in the page that is currently loaded.
fn set_copy_lock(window: &Window, on: bool) {
    let flag = if on { "1" } else { "0" };
    if let Some(w) = window.app_handle().get_webview_window(window.label()) {
        let _ = w.eval(format!("try{{sessionStorage.setItem('__examLock','{flag}');}}catch(e){{}}"));
    }
}

/// Empties the Windows clipboard so nothing copied earlier is available during the exam.
fn clear_clipboard() {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let _ = std::process::Command::new("cmd")
            .args(["/C", "echo off | clip"])
            .creation_flags(0x0800_0000)
            .status();
    }
}

fn spawn_rescans(app: AppHandle, generation: u64) {
    std::thread::spawn(move || loop {
        std::thread::sleep(RESCAN_EVERY);
        let state = app.state::<Mutex<ExamState>>();
        let still_running = state
            .lock()
            .map(|s| s.active && s.generation == generation)
            .unwrap_or(false);
        if !still_running {
            return;
        }
        let result = scan_system();
        if let Ok(mut s) = state.lock() {
            if s.active && s.generation == generation {
                s.scans.push(result.clone());
            }
        }
        let _ = app.emit("exam://scan", result);
    });
}

fn close_open_blur(s: &mut ExamState) {
    if let Some(since) = s.blurred_since.take() {
        s.focus_lost_ms += since.elapsed().as_millis() as u64;
    }
}

/// Counts focus loss during an exam and refuses to close the window while one is running.
pub fn on_window_event(window: &Window, event: &WindowEvent) {
    let state = window.state::<Mutex<ExamState>>();
    let Ok(mut s) = state.lock() else { return };
    if !s.active {
        return;
    }
    match event {
        WindowEvent::Focused(false) if s.blurred_since.is_none() => {
            s.focus_lost_count += 1;
            s.blurred_since = Some(Instant::now());
            let _ = window.emit("exam://focus", false);
        }
        WindowEvent::Focused(true) => {
            close_open_blur(&mut s);
            let _ = window.emit("exam://focus", true);
        }
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            let _ = window.emit("exam://close-attempt", ());
        }
        _ => {}
    }
}
