//! Codex for gitoverlord: commit messages and pull request descriptions.
//!
//! gitoverlord does not sign in to OpenAI. It runs the `codex` program that the
//! user installed and signed in to, so the usage goes to the plan of the user.
//! The crate never reads the credentials of Codex. Each failure is a `GitError`,
//! so that the user interface has one error type.

mod exec;
mod locate;
mod prompt;
mod status;
mod write;

use std::path::PathBuf;

pub use status::CodexStatus;
pub use write::{CommitMessage, PullDraft};

/// The `codex` program of the user.
#[derive(Debug, Clone)]
pub struct Codex {
    program: PathBuf,
}

impl Codex {
    /// Finds `codex` on the `PATH` and in the usual install folders.
    #[must_use]
    pub fn find() -> Option<Self> {
        locate::find().map(Self::at)
    }

    /// Uses the program at `program`.
    #[must_use]
    pub fn at(program: PathBuf) -> Self {
        Self { program }
    }
}

/// Stops the `codex` run of `Codex::commit_message` or `Codex::pull_request`
/// that runs now. That run then gives `GitError::Service("Codex stopped.")`.
pub fn cancel() {
    exec::cancel();
}

/// Finds `codex` and reads how it signs in.
#[must_use]
pub fn status() -> CodexStatus {
    Codex::find().map_or(CodexStatus::Missing, |codex| codex.status())
}
