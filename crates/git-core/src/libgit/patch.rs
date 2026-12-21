//! The changes as text, for a writer such as Codex.

use git2::{Diff, DiffFormat, DiffStatsFormat, Oid, Repository, Sort};

use super::lossy;
use crate::GitError;
use crate::model::{COMMIT_LIMIT, ChangeText, PATCH_LIMIT};

/// The width of the lines of the stat.
const STAT_WIDTH: usize = 80;

/// Reads the staged changes: the index compared with `HEAD`.
pub(super) fn staged(repo: &Repository) -> Result<ChangeText, GitError> {
    let head = match repo.head() {
        Ok(head) => Some(head.peel_to_tree()?),
        // A repository without commits compares the index with an empty tree.
        Err(_) => None,
    };
    let mut diff = repo.diff_tree_to_index(head.as_ref(), None, None)?;
    if diff.deltas().len() == 0 {
        return Err(GitError::Rejected("Stage a change first.".into()));
    }
    diff.find_similar(None)?;
    to_text(&diff, Vec::new(), false)
}

/// Reads the commits of `HEAD` that `base` does not have, and their changes.
pub(super) fn branch(repo: &Repository, base: &str) -> Result<ChangeText, GitError> {
    let head = repo.head()?.peel_to_commit()?;
    let base = repo.revparse_single(base)?.peel_to_commit()?;
    let fork = repo.merge_base(base.id(), head.id())?;
    let (commits, cut) = messages(repo, head.id(), fork)?;
    if commits.is_empty() {
        return Err(GitError::Rejected(
            "The branch has no commits that the base does not have.".into(),
        ));
    }
    let old = repo.find_commit(fork)?.tree()?;
    let mut diff = repo.diff_tree_to_tree(Some(&old), Some(&head.tree()?), None)?;
    diff.find_similar(None)?;
    to_text(&diff, commits, cut)
}

/// Reads the messages from `head` back to `fork`, the oldest first, and at most
/// `COMMIT_LIMIT`. `true` tells that the list stopped early.
///
/// This walk does not use `history_walk`: it starts at one commit and stops at
/// the fork, so it reads only the commits of the branch.
fn messages(repo: &Repository, head: Oid, fork: Oid) -> Result<(Vec<String>, bool), GitError> {
    let mut walk = repo.revwalk()?;
    walk.set_sorting(Sort::NONE)?;
    walk.push(head)?;
    walk.hide(fork)?;
    let mut commits = Vec::new();
    for oid in walk.take(COMMIT_LIMIT + 1) {
        let message = repo.find_commit(oid?)?.message_bytes().to_vec();
        commits.push(lossy(&message).trim().to_owned());
    }
    let cut = commits.len() > COMMIT_LIMIT;
    commits.truncate(COMMIT_LIMIT);
    commits.reverse();
    Ok((commits, cut))
}

fn to_text(diff: &Diff<'_>, commits: Vec<String>, cut: bool) -> Result<ChangeText, GitError> {
    let stat = diff.stats()?.to_buf(DiffStatsFormat::FULL, STAT_WIDTH)?;
    let (patch, truncated) = patch_text(diff)?;
    Ok(ChangeText {
        commits,
        stat: lossy(&stat),
        patch,
        truncated: truncated || cut,
    })
}

/// Prints the patch until it has `PATCH_LIMIT` bytes. `true` tells that it stopped early.
fn patch_text(diff: &Diff<'_>) -> Result<(String, bool), GitError> {
    let mut text = Vec::new();
    let mut full = false;
    let printed = diff.print(DiffFormat::Patch, |_, _, line| {
        if text.len() >= PATCH_LIMIT {
            full = true;
            return false;
        }
        // The lines of a hunk have their sign in `origin`, not in the content.
        if matches!(line.origin(), '+' | '-' | ' ') {
            text.push(line.origin() as u8);
        }
        text.extend_from_slice(line.content());
        true
    });
    // A callback that returns `false` stops the print with an error.
    if !full {
        printed?;
    }
    Ok((lossy(&text), full))
}

#[cfg(test)]
mod tests {
    use crate::GitError;
    use crate::fixture::RepoFixture;
    use crate::model::PATCH_LIMIT;

    #[test]
    fn reads_the_staged_changes() {
        let fixture = RepoFixture::new()
            .write("a.txt", "one\n")
            .commit("first")
            .write("a.txt", "one\ntwo\n")
            .stage("a.txt")
            .write("b.txt", "not staged\n");

        let text = fixture.backend().staged_changes().unwrap();

        assert!(text.commits.is_empty());
        assert!(text.stat.contains("a.txt"));
        assert!(text.patch.contains("+two\n"));
        assert!(!text.patch.contains("not staged"));
        assert!(!text.truncated);
    }

    #[test]
    fn reads_the_staged_changes_before_the_first_commit() {
        let fixture = RepoFixture::new().write("a.txt", "new\n").stage("a.txt");

        let text = fixture.backend().staged_changes().unwrap();

        assert!(text.patch.contains("+new\n"));
    }

    #[test]
    fn refuses_when_nothing_is_staged() {
        let fixture = RepoFixture::new().write("a.txt", "one\n").commit("first");

        let error = fixture.backend().staged_changes().unwrap_err();

        assert_eq!(error, GitError::Rejected("Stage a change first.".into()));
    }

    #[test]
    fn cuts_a_long_patch() {
        let long = "line of text\n".repeat(PATCH_LIMIT / 4);
        let fixture = RepoFixture::new().write("big.txt", &long).stage("big.txt");

        let text = fixture.backend().staged_changes().unwrap();

        assert!(text.truncated);
        assert!(text.patch.len() < PATCH_LIMIT + 200);
    }

    #[test]
    fn reads_the_commits_of_a_branch() {
        let fixture = RepoFixture::new()
            .write("a.txt", "one\n")
            .commit("first")
            .branch("feature")
            .write("a.txt", "one\ntwo\n")
            .save("add two")
            .write("b.txt", "b\n")
            .save("add b");

        let text = fixture.backend().branch_changes("main").unwrap();

        assert_eq!(text.commits, ["add two", "add b"]);
        assert!(text.patch.contains("+two\n"));
        assert!(text.patch.contains("+b\n"));
        assert!(!text.patch.contains("+one\n"));
        assert!(!text.truncated);
    }

    #[test]
    fn refuses_a_branch_without_new_commits() {
        let fixture = RepoFixture::new().write("a.txt", "one\n").commit("first");

        let error = fixture.backend().branch_changes("main").unwrap_err();

        assert!(matches!(error, GitError::Rejected(_)));
    }
}
