//! Git access for gitoverlord.
//!
//! This crate does not depend on Tauri. The Tauri shell calls it and sends
//! the results to the user interface.

mod backend;
mod cli;
mod clone;
mod error;
#[cfg(test)]
mod fixture;
mod libgit;
mod markers;
mod model;
#[cfg(test)]
mod perf_tests;
mod recent;
mod version;
mod watch;

pub use backend::{GitBackend, open_repo, open_repo_with_token};
pub use clone::{clone_repo, clone_target};
pub use error::GitError;
pub use model::{
    Branch, COMMIT_LIMIT, ChangeKind, ChangeText, Commit, CommitDetail, ConflictBlock,
    ConflictChoice, ConflictFile, ConflictSide, DiffHunk, DiffLine, DiffTarget, FileDelta,
    FileDiff, Head, HostToken, HunkTarget, LineKind, LogPage, Operation, OperationKind,
    OperationResult, PATCH_LIMIT, Progress, Remote, RepoSummary, ResetMode, ResetReceipt,
    Resolution, StashEntry, WorkingTree,
};
pub use recent::{RecentRepo, RecentStore};
pub use version::GitVersion;
pub use watch::{RepoChange, RepoWatcher};
