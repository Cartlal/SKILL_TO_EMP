//! The signed exam report. The server rebuilds the same canonical JSON and checks the signature.

use crate::keys::DeviceKey;
use crate::scan::ScanResult;
use serde::Serialize;
use serde_json::{to_string, to_value, Value};

/// Version of the report layout. The server rejects versions it does not know.
pub const REPORT_VERSION: u32 = 1;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    pub v: u32,
    pub device_id: String,
    pub attempt_id: String,
    /// Epoch milliseconds when exam mode started and ended.
    pub started_at: u64,
    pub ended_at: u64,
    /// Distinct blocked categories seen at any scan during the attempt.
    pub blocked_categories: Vec<String>,
    pub blocked_scans: u32,
    pub focus_lost_count: u32,
    pub focus_lost_ms: u64,
}

pub struct ReportInput<'a> {
    pub attempt_id: &'a str,
    pub started_at: u64,
    pub ended_at: u64,
    pub scans: &'a [ScanResult],
    pub focus_lost_count: u32,
    pub focus_lost_ms: u64,
}

pub fn build_report(key: &DeviceKey, input: ReportInput) -> Report {
    let mut cats: Vec<String> = input.scans.iter().flat_map(|s| s.categories()).collect();
    cats.sort();
    cats.dedup();
    Report {
        v: REPORT_VERSION,
        device_id: key.device_id(),
        attempt_id: input.attempt_id.to_string(),
        started_at: input.started_at,
        ended_at: input.ended_at,
        blocked_categories: cats,
        blocked_scans: input.scans.iter().filter(|s| !s.is_clean()).count() as u32,
        focus_lost_count: input.focus_lost_count,
        focus_lost_ms: input.focus_lost_ms,
    }
}

/// Sorted keys, no whitespace: the same bytes as `canonical()` in the server for this flat shape.
/// `serde_json::Value` keeps object keys in sorted order, which gives that form for free.
pub fn canonical_json(report: &Report) -> String {
    let value: Value = to_value(report).expect("report is always serialisable");
    to_string(&value).expect("value is always serialisable")
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SignedReport {
    pub report: Report,
    pub signature: String,
}

pub fn sign_report(key: &DeviceKey, report: Report) -> SignedReport {
    let signature = key.sign(canonical_json(&report).as_bytes());
    SignedReport { report, signature }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::scan::scan_names;
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
    use ed25519_dalek::{Signature, Verifier, VerifyingKey};

    fn key() -> DeviceKey {
        let p = std::env::temp_dir().join(format!("ste-report-test-{}", std::process::id()));
        let _ = std::fs::remove_file(&p);
        let k = DeviceKey::load_or_create(&p).unwrap();
        let _ = std::fs::remove_file(&p);
        k
    }

    fn sample(k: &DeviceKey) -> Report {
        let scans = [
            scan_names(["zoom.exe"]),
            scan_names(["explorer.exe"]),
            scan_names(["Discord.exe", "obs64.exe"]),
        ];
        build_report(
            k,
            ReportInput {
                attempt_id: "abc",
                started_at: 1000,
                ended_at: 2000,
                scans: &scans,
                focus_lost_count: 2,
                focus_lost_ms: 3500,
            },
        )
    }

    #[test]
    fn categories_are_distinct_and_blocked_scans_are_counted() {
        let r = sample(&key());
        assert_eq!(r.blocked_categories, vec!["screen-share"]);
        assert_eq!(r.blocked_scans, 2);
    }

    #[test]
    fn canonical_json_has_sorted_keys_and_camel_case() {
        let json = canonical_json(&sample(&key()));
        assert!(json.starts_with(
            "{\"attemptId\":\"abc\",\"blockedCategories\":[\"screen-share\"],\"blockedScans\":2,"
        ));
        assert!(!json.contains(' '));
    }

    #[test]
    fn the_signature_verifies_and_breaks_when_the_report_changes() {
        let k = key();
        let signed = sign_report(&k, sample(&k));
        let pk: [u8; 32] = URL_SAFE_NO_PAD
            .decode(k.public_key())
            .unwrap()
            .try_into()
            .unwrap();
        let vk = VerifyingKey::from_bytes(&pk).unwrap();
        let sig_bytes: [u8; 64] = URL_SAFE_NO_PAD
            .decode(&signed.signature)
            .unwrap()
            .try_into()
            .unwrap();
        let sig = Signature::from_bytes(&sig_bytes);
        assert!(vk
            .verify(canonical_json(&signed.report).as_bytes(), &sig)
            .is_ok());
        let mut edited = signed.report.clone();
        edited.focus_lost_count = 0;
        assert!(vk.verify(canonical_json(&edited).as_bytes(), &sig).is_err());
    }
}
