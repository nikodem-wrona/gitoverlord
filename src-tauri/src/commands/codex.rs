//! Commands that run Codex: commit messages and pull request descriptions.
//!
//! gitoverlord runs the `codex` program that the user signed in to, so the
//! ChatGPT plan of the user pays. The diff goes to OpenAI only when the user
//! starts one of these commands.

use std::path::Path;

use codex::{Codex, CodexStatus, CommitMessage, PullDraft};
use git_core::{ChangeText, GitBackend, GitError, open_repo};

use crate::blocking::run_blocking;
use crate::commands::github::hub_remote;

/// The number of recent subjects that show Codex the style of the commit messages.
const RECENT_SUBJECTS: u32 = 10;

/// Whether `codex` is installed, and how it signs in.
#[tauri::command]
#[specta::specta]
pub async fn codex_status() -> Result<CodexStatus, GitError> {
    Ok(run_blocking(codex::status).await)
}

/// Writes a commit message for the staged changes.
#[tauri::command]
#[specta::specta]
pub async fn codex_commit_message(path: String) -> Result<CommitMessage, GitError> {
    run_blocking(move || {
        let codex = find_codex()?;
        let repo = open_repo(Path::new(&path))?;
        let changes = repo.staged_changes()?;
        let recent: Vec<String> = repo
            .log(0, RECENT_SUBJECTS)
            .map(|page| {
                page.commits
                    .into_iter()
                    .map(|commit| commit.subject)
                    .collect()
            })
            .unwrap_or_default();
        codex.commit_message(&changes, &recent)
    })
    .await
}

/// Stops the Codex run of `codex_commit_message` or `codex_pull_request`.
/// That command then fails with "Codex stopped."
#[tauri::command]
#[specta::specta]
pub fn codex_cancel() {
    codex::cancel();
}

/// Writes the title and the description of a pull request from the current
/// branch into `base`.
#[tauri::command]
#[specta::specta]
pub async fn codex_pull_request(path: String, base: String) -> Result<PullDraft, GitError> {
    run_blocking(move || {
        let codex = find_codex()?;
        let repo = open_repo(Path::new(&path))?;
        let changes = branch_changes(repo.as_ref(), &base)?;
        codex.pull_request(&changes)
    })
    .await
}

/// Compares the branch with `base` on the GitHub remote, or with the local `base`.
fn branch_changes(repo: &dyn GitBackend, base: &str) -> Result<ChangeText, GitError> {
    if let Some((remote, _)) = hub_remote(repo)? {
        match repo.branch_changes(&format!("refs/remotes/{remote}/{base}")) {
            // The remote branch is not there. The local branch can be.
            Err(GitError::ReadFailed(_)) => {}
            other => return other,
        }
    }
    repo.branch_changes(base)
}

fn find_codex() -> Result<Codex, GitError> {
    Codex::find().ok_or_else(|| {
        GitError::Rejected("Codex is not installed. Install it, then run `codex login`.".into())
    })
}
