//! Programs that should not be running during a graded challenge, grouped by category.

use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Category {
    ScreenShare,
    RemoteDesktop,
    AiAssistant,
    Messaging,
    VirtualMachine,
    LocalModel,
}

impl Category {
    pub fn as_str(self) -> &'static str {
        match self {
            Category::ScreenShare => "screen-share",
            Category::RemoteDesktop => "remote-desktop",
            Category::AiAssistant => "ai-assistant",
            Category::Messaging => "messaging",
            Category::VirtualMachine => "virtual-machine",
            Category::LocalModel => "local-model",
        }
    }
}

/// Lower-case process names without extension. Matching is exact, not by substring, so an
/// unrelated program that happens to contain one of these words is never flagged.
const RULES: &[(Category, &[&str])] = &[
    (
        Category::ScreenShare,
        &[
            "obs64",
            "obs32",
            "obs",
            "zoom",
            "teams",
            "ms-teams",
            "discord",
            "slack",
            "skype",
            "anydesk-share",
            "bandicam",
            "camtasia",
            "sharex",
            "loom",
        ],
    ),
    (
        Category::RemoteDesktop,
        &[
            "teamviewer",
            "anydesk",
            "rustdesk",
            "chrome_remote_desktop_host",
            "remoting_host",
            "mstsc",
            "vncviewer",
            "tvnserver",
            "parsec",
            "parsecd",
        ],
    ),
    (
        Category::AiAssistant,
        &[
            "chatgpt",
            "claude",
            "copilot",
            "cursor",
            "windsurf",
            "antigravity",
            "perplexity",
        ],
    ),
    (
        Category::LocalModel,
        &[
            "ollama",
            "ollama app",
            "ollama_llama_server",
            "lm studio",
            "lmstudio",
            "jan",
            "gpt4all",
            "koboldcpp",
            "llama-server",
            "llama-cli",
            "llama-run",
            "llamafile",
            "localai",
            "text-generation-webui",
            "mlc_llm",
            "vllm",
        ],
    ),
    (
        Category::Messaging,
        &["whatsapp", "telegram", "signal", "wechat", "line", "viber"],
    ),
    (
        Category::VirtualMachine,
        &[
            "vmware",
            "vmware-vmx",
            "virtualbox",
            "vboxheadless",
            "vboxsvc",
            "qemu-system-x86_64",
            "vmmem",
            "parallels",
        ],
    ),
];

/// Normalises a process name: lower case, no directory, no `.exe`.
pub fn normalise(name: &str) -> String {
    let base = name.rsplit(['\\', '/']).next().unwrap_or(name);
    let lower = base.trim().to_lowercase();
    lower.strip_suffix(".exe").unwrap_or(&lower).to_string()
}

/// The category of a blocked program, or `None` when the name is not on the list.
pub fn classify(process_name: &str) -> Option<Category> {
    let n = normalise(process_name);
    RULES
        .iter()
        .find(|(_, names)| names.contains(&n.as_str()))
        .map(|(c, _)| *c)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_with_case_path_and_extension() {
        assert_eq!(classify("TeamViewer.exe"), Some(Category::RemoteDesktop));
        assert_eq!(
            classify("C:\\Tools\\OBS64.EXE"),
            Some(Category::ScreenShare)
        );
        assert_eq!(classify("/usr/bin/telegram"), Some(Category::Messaging));
    }

    #[test]
    fn local_model_runtimes_are_their_own_category() {
        assert_eq!(classify("ollama.exe"), Some(Category::LocalModel));
        assert_eq!(classify("llama-server.exe"), Some(Category::LocalModel));
        assert_eq!(classify("claude.exe"), Some(Category::AiAssistant));
    }

    #[test]
    fn ignores_names_that_only_contain_a_listed_word() {
        assert_eq!(classify("zoomit"), None);
        assert_eq!(classify("explorer.exe"), None);
        assert_eq!(classify("code.exe"), None);
        assert_eq!(classify(""), None);
    }
}
