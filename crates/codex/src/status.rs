use serde::Serialize;
use specta::Type;

use crate::Codex;
use crate::exec::command;

/// Whether Codex can write, and what pays for its use.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum CodexStatus {
    /// The `codex` program is not installed, or gitoverlord did not find it.
    Missing,
    /// `codex` is installed, but nobody signed in. The user runs `codex login`.
    SignedOut,
    /// `codex` signed in with ChatGPT. The plan of the user pays.
    Plan,
    /// `codex` signed in with an OpenAI API key. The API bills each request.
    ApiKey,
}

impl Codex {
    /// Reads how `codex` signs in, with `codex login status`. It does not read
    /// the credentials.
    #[must_use]
    pub fn status(&self) -> CodexStatus {
        let Ok(output) = command(&self.program).args(["login", "status"]).output() else {
            return CodexStatus::Missing;
        };
        if !output.status.success() {
            return CodexStatus::SignedOut;
        }
        // Codex writes the status to the standard error.
        let text = [output.stdout, output.stderr].concat();
        from_text(&String::from_utf8_lossy(&text))
    }
}

fn from_text(text: &str) -> CodexStatus {
    if text.contains("API key") {
        CodexStatus::ApiKey
    } else {
        CodexStatus::Plan
    }
}

#[cfg(test)]
mod tests {
    use super::{CodexStatus, from_text};

    #[test]
    fn reads_a_sign_in_with_chatgpt() {
        assert_eq!(from_text("Logged in using ChatGPT\n"), CodexStatus::Plan);
    }

    #[test]
    fn reads_a_sign_in_with_an_api_key() {
        let text = "API key configured - sk-test1***56789\n";
        assert_eq!(from_text(text), CodexStatus::ApiKey);
    }
}
