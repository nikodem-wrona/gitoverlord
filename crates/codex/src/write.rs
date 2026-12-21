//! The texts that Codex writes.

use std::path::Path;

use git_core::{ChangeText, GitError};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use specta::Type;

use crate::{Codex, exec, prompt};

/// A commit message: the subject line and the body.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CommitMessage {
    pub summary: String,
    /// Empty when the summary says enough.
    pub description: String,
}

/// The title and the Markdown description of a pull request.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct PullDraft {
    pub title: String,
    pub body: String,
}

impl Codex {
    /// Writes a commit message for the staged changes of the repository at `dir`.
    /// `recent` are the subjects of the last commits, so the message has their style.
    ///
    /// # Errors
    ///
    /// Returns `GitError::Service` when Codex fails or does not answer.
    pub fn commit_message(
        &self,
        dir: &Path,
        changes: &ChangeText,
        recent: &[String],
    ) -> Result<CommitMessage, GitError> {
        let prompt = prompt::commit(changes, recent);
        self.ask(dir, &prompt, &["summary", "description"])
    }

    /// Writes the title and the description of a pull request for the commits of a branch.
    ///
    /// # Errors
    ///
    /// Returns `GitError::Service` when Codex fails or does not answer.
    pub fn pull_request(&self, dir: &Path, changes: &ChangeText) -> Result<PullDraft, GitError> {
        self.ask(dir, &prompt::pull(changes), &["title", "body"])
    }

    fn ask<T: DeserializeOwned>(
        &self,
        dir: &Path,
        prompt: &str,
        fields: &[&str],
    ) -> Result<T, GitError> {
        let answer = exec::run(&self.program, dir, prompt, &schema(fields))?;
        serde_json::from_str(&answer).map_err(|error| {
            GitError::Service(format!("Codex gave an answer of the wrong form: {error}"))
        })
    }
}

/// An object with one text for each field. Structured outputs need each field
/// in `required` and no other fields.
fn schema(fields: &[&str]) -> Value {
    let properties: serde_json::Map<String, Value> = fields
        .iter()
        .map(|field| ((*field).to_owned(), json!({ "type": "string" })))
        .collect();
    json!({
        "type": "object",
        "properties": properties,
        "required": fields,
        "additionalProperties": false,
    })
}

#[cfg(test)]
#[cfg(unix)]
mod tests {
    use std::fs;
    use std::os::unix::fs::PermissionsExt;
    use std::path::PathBuf;

    use git_core::{ChangeText, GitError};
    use tempfile::TempDir;

    use crate::{Codex, CommitMessage, PullDraft};

    /// A fake `codex` that saves its prompt and arguments, then runs `body`.
    fn fake_codex(body: &str) -> (TempDir, Codex) {
        let root = tempfile::tempdir().unwrap();
        let program = root.path().join("codex");
        let script = format!(
            "#!/bin/sh\ndir=$(dirname \"$0\")\ncat > \"$dir/prompt.txt\"\necho \"$@\" > \"$dir/args.txt\"\n\
             while [ $# -gt 0 ]; do [ \"$1\" = --output-last-message ] && out=$2; shift; done\n{body}\n"
        );
        fs::write(&program, script).unwrap();
        fs::set_permissions(&program, fs::Permissions::from_mode(0o755)).unwrap();
        (root, Codex::at(program))
    }

    fn changes() -> ChangeText {
        ChangeText {
            commits: vec!["add two".into()],
            stat: " a.txt | 1 +\n".into(),
            patch: "+two\n".into(),
            truncated: false,
        }
    }

    fn read(root: &TempDir, file: &str) -> String {
        fs::read_to_string(root.path().join(file)).unwrap()
    }

    #[test]
    fn writes_a_commit_message_in_a_read_only_sandbox() {
        let answer = r#"printf '{"summary":"Add two","description":"Why."}' > "$out""#;
        let (root, codex) = fake_codex(answer);

        let message = codex.commit_message(root.path(), &changes(), &[]).unwrap();

        let expected = CommitMessage {
            summary: "Add two".into(),
            description: "Why.".into(),
        };
        assert_eq!(message, expected);
        assert!(read(&root, "prompt.txt").contains("+two"));
        let args = read(&root, "args.txt");
        assert!(args.starts_with("exec --sandbox read-only --ephemeral"));
        assert!(args.trim_end().ends_with(" -"));
    }

    #[test]
    fn writes_a_pull_request() {
        let answer = r#"printf '{"title":"Add two","body":"Adds *two*."}' > "$out""#;
        let (root, codex) = fake_codex(answer);

        let draft = codex.pull_request(root.path(), &changes()).unwrap();

        assert_eq!(
            draft,
            PullDraft {
                title: "Add two".into(),
                body: "Adds *two*.".into()
            }
        );
        assert!(read(&root, "prompt.txt").contains("<commits>\nadd two\n</commits>"));
    }

    #[test]
    fn reports_the_error_of_codex() {
        let (root, codex) = fake_codex("echo 'ERROR: usage limit reached' >&2\nexit 1");

        let error = codex
            .commit_message(root.path(), &changes(), &[])
            .unwrap_err();

        assert_eq!(
            error,
            GitError::Service("Codex failed: usage limit reached".into())
        );
    }

    #[test]
    fn rejects_an_answer_of_the_wrong_form() {
        let (root, codex) = fake_codex(r#"printf 'not json' > "$out""#);

        let error = codex.pull_request(root.path(), &changes()).unwrap_err();

        assert!(matches!(error, GitError::Service(text) if text.contains("wrong form")));
    }

    #[test]
    fn reports_a_program_that_does_not_start() {
        let codex = Codex::at(PathBuf::from("/no/such/codex"));

        let error = codex
            .commit_message(&PathBuf::from("."), &changes(), &[])
            .unwrap_err();

        assert!(
            matches!(error, GitError::Service(text) if text.starts_with("Codex did not start"))
        );
    }
}
