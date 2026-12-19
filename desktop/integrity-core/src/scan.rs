//! Looks for blocked programs. The result keeps only what the student needs to close them.

use crate::blocklist::{classify, normalise, Category};
use serde::Serialize;
use std::collections::BTreeSet;
use sysinfo::System;

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize)]
pub struct Blocked {
    pub category: &'static str,
    /// Normalised process name, shown to the student so they know what to close.
    pub name: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanResult {
    pub blocked: Vec<Blocked>,
}

impl ScanResult {
    pub fn is_clean(&self) -> bool {
        self.blocked.is_empty()
    }

    /// Distinct category names, sorted. This is what goes into the signed report.
    pub fn categories(&self) -> Vec<String> {
        let set: BTreeSet<&str> = self.blocked.iter().map(|b| b.category).collect();
        set.into_iter().map(String::from).collect()
    }
}

/// Pure part of the scan: classify a list of process names. Duplicates collapse.
pub fn scan_names<I, S>(names: I) -> ScanResult
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    let found: BTreeSet<(Category, String)> = names
        .into_iter()
        .filter_map(|n| classify(n.as_ref()).map(|c| (c, normalise(n.as_ref()))))
        .collect();
    let mut blocked: Vec<Blocked> = found
        .into_iter()
        .map(|(c, name)| Blocked {
            category: c.as_str(),
            name,
        })
        .collect();
    blocked.sort();
    ScanResult { blocked }
}

/// Reads the running process names from the operating system and scans them.
pub fn scan_system() -> ScanResult {
    let mut sys = System::new();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);
    scan_names(
        sys.processes()
            .values()
            .map(|p| p.name().to_string_lossy().into_owned()),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_clean_machine_has_no_blocked_programs() {
        assert!(scan_names(["explorer.exe", "code.exe", "chrome.exe"]).is_clean());
    }

    #[test]
    fn duplicates_collapse_and_categories_are_distinct_and_sorted() {
        let r = scan_names(["Zoom.exe", "zoom.exe", "TeamViewer.exe", "Discord.exe"]);
        assert_eq!(r.blocked.len(), 3);
        assert_eq!(r.categories(), vec!["remote-desktop", "screen-share"]);
    }

    #[test]
    fn only_listed_names_are_kept() {
        let r = scan_names(["notepad.exe", "anydesk.exe", "my-private-game.exe"]);
        assert_eq!(r.blocked.len(), 1);
        assert_eq!(r.blocked[0].name, "anydesk");
    }
}
