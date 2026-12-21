/// Changes as text, for a writer such as Codex. It does not go to the user interface.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ChangeText {
    /// The messages of the commits, the oldest first. The staged changes have none.
    pub commits: Vec<String>,
    /// The changed files with their line counts, as `git diff --stat` shows them.
    pub stat: String,
    /// The patch. It stops near `PATCH_LIMIT` bytes.
    pub patch: String,
    /// `true` when the patch stopped before its end, or the list of commits did.
    pub truncated: bool,
}

/// The size of the patch in `ChangeText`, in bytes.
pub const PATCH_LIMIT: usize = 60_000;
/// The number of commits in `ChangeText`.
pub const COMMIT_LIMIT: usize = 100;
