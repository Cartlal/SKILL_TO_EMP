//! Prints a signed sample report as JSON. Used to check that the server accepts what the app signs.
use integrity_core::{keys::DeviceKey, report::*, scan::scan_names};

fn main() {
    let path = std::env::temp_dir().join("ste-emit-key");
    let _ = std::fs::remove_file(&path);
    let key = DeviceKey::load_or_create(&path).unwrap();
    let _ = std::fs::remove_file(&path);
    let scans = [scan_names(["explorer.exe"]), scan_names(["Zoom.exe"])];
    let r = build_report(
        &key,
        ReportInput {
            attempt_id: "64b0c0ffee64b0c0ffee0001",
            started_at: 1_766_000_000_000,
            ended_at: 1_766_000_600_000,
            scans: &scans,
            focus_lost_count: 2,
            focus_lost_ms: 4200,
        },
    );
    let signed = sign_report(&key, r);
    println!(
        "{}",
        serde_json::json!({ "publicKey": key.public_key(), "signed": signed })
    );
}
