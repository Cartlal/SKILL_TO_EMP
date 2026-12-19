//! Tauri shell for the exam app. All decisions about what is blocked and how reports are signed
//! live in `integrity-core`; this file only connects them to the window and to the web client.

mod exam;

use exam::ExamState;
use integrity_core::keys::DeviceKey;
use serde::Serialize;
use std::sync::Mutex;
use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.set_focus();
            }
        }))
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            let key = DeviceKey::load_or_create(&dir.join("device.key"))?;
            app.manage(key);
            app.manage(Mutex::new(ExamState::default()));
            Ok(())
        })
        .on_window_event(exam::on_window_event)
        .invoke_handler(tauri::generate_handler![
            device_info,
            scan_environment,
            exam::start_exam,
            exam::end_exam
        ])
        .run(tauri::generate_context!())
        .expect("error while running the exam app");
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DeviceInfo {
    device_id: String,
    public_key: String,
    app_version: &'static str,
}

/// Identity of this install, for registering it with the server. Contains no personal data.
#[tauri::command]
fn device_info(key: tauri::State<'_, DeviceKey>) -> DeviceInfo {
    DeviceInfo {
        device_id: key.device_id(),
        public_key: key.public_key(),
        app_version: env!("CARGO_PKG_VERSION"),
    }
}

/// One-off scan for the pre-exam checklist. Returns only blocked program names and categories.
#[tauri::command]
fn scan_environment() -> integrity_core::scan::ScanResult {
    integrity_core::scan::scan_system()
}
