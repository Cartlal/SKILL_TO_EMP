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

/// Local model servers and how to recognise them. A few of these ports are shared with ordinary software (8080 in
/// particular is used by databases, proxies and dev servers), so for those the port only counts when the server also
/// answers a request the way that model server does. Ports that model servers own outright are flagged when open.
struct ModelPort {
    port: u16,
    label: &'static str,
    /// Request path and a text the answer must contain. `None` means the port alone is enough.
    probe: Option<(&'static str, &'static str)>,
}

const MODEL_PORTS: &[ModelPort] = &[
    ModelPort { port: 11434, label: "ollama", probe: None },
    ModelPort { port: 1234, label: "lm studio", probe: None },
    ModelPort { port: 8080, label: "llama.cpp server", probe: Some(("/props", "default_generation_settings")) },
    ModelPort { port: 5001, label: "koboldcpp", probe: Some(("/api/v1/model", "koboldcpp")) },
    ModelPort { port: 1337, label: "jan", probe: None },
];

fn port_open(port: u16) -> bool {
    use std::net::{SocketAddr, TcpStream};
    use std::time::Duration;
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    TcpStream::connect_timeout(&addr, Duration::from_millis(150)).is_ok()
}

/// One plain HTTP GET to this machine, read up to 16 KB. Returns the reply text, or `None` on any error or timeout.
fn local_get(port: u16, path: &str) -> Option<String> {
    use std::io::{Read, Write};
    use std::net::{SocketAddr, TcpStream};
    use std::time::Duration;
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let mut stream = TcpStream::connect_timeout(&addr, Duration::from_millis(300)).ok()?;
    stream.set_read_timeout(Some(Duration::from_millis(400))).ok()?;
    stream.set_write_timeout(Some(Duration::from_millis(300))).ok()?;
    stream
        .write_all(format!("GET {path} HTTP/1.0\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n").as_bytes())
        .ok()?;
    let mut buf = Vec::new();
    stream.take(16 * 1024).read_to_end(&mut buf).ok()?;
    Some(String::from_utf8_lossy(&buf).into_owned())
}

fn model_server_on(m: &ModelPort) -> bool {
    if !port_open(m.port) {
        return false;
    }
    match m.probe {
        None => true,
        Some((path, needle)) => local_get(m.port, path).is_some_and(|reply| reply.contains(needle)),
    }
}

/// Reads the running process names from the operating system and scans them. It also checks the
/// usual local model ports on this machine only; nothing is sent anywhere and no file is read.
pub fn scan_system() -> ScanResult {
    let mut sys = System::new();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);
    let mut result = scan_names(
        sys.processes()
            .values()
            .map(|p| p.name().to_string_lossy().into_owned()),
    );
    for m in MODEL_PORTS {
        if model_server_on(m) && !result.blocked.iter().any(|b| b.category == "local-model" && b.name == m.label) {
            result.blocked.push(Blocked { category: "local-model", name: format!("{} (port {})", m.label, m.port) });
        }
    }
    result.blocked.sort();
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_clean_machine_has_no_blocked_programs() {
        assert!(scan_names(["explorer.exe", "code.exe", "notepad.exe"]).is_clean());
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

    fn serve_once(reply: &'static str) -> u16 {
        use std::io::{Read, Write};
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        std::thread::spawn(move || {
            if let Ok((mut c, _)) = listener.accept() {
                let mut tmp = [0u8; 512];
                let _ = c.read(&mut tmp);
                let _ = c.write_all(reply.as_bytes());
            }
        });
        port
    }

    #[test]
    fn an_unrelated_server_on_a_shared_port_is_not_a_model_server() {
        let port = serve_once("HTTP/1.0 200 OK\r\n\r\n<html>Oracle XDB</html>");
        let reply = local_get(port, "/props").unwrap_or_default();
        assert!(!reply.contains("default_generation_settings"));
    }

    #[test]
    fn a_llama_cpp_style_reply_is_recognised() {
        let port = serve_once("HTTP/1.0 200 OK\r\n\r\n{\"default_generation_settings\":{},\"total_slots\":1}");
        let reply = local_get(port, "/props").unwrap_or_default();
        assert!(reply.contains("default_generation_settings"));
    }

    #[test]
    fn a_closed_port_gives_no_reply() {
        let port = {
            let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
            l.local_addr().unwrap().port()
        };
        assert!(local_get(port, "/").is_none());
    }
}
