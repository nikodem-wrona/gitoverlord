//! The instructions for Codex.

use std::fmt::Write;

use git_core::ChangeText;

const COMMIT_RULES: &str = "\
Write a git commit message for the staged changes below.
- `summary`: the subject line. Use the imperative mood, at most 72 characters, and no period at the end.
- `description`: the body. Say why the change is necessary and what it changes, in plain sentences, \
with lines of at most 72 characters. Use an empty string when the summary says enough.
- When the recent subjects use a convention, for example `feat(scope): text`, use it too.";

const PULL_RULES: &str = "\
Write the title and the description of a GitHub pull request for the commits and the changes below.
- `title`: at most 72 characters. When the commit subjects use a convention, use it too.
- `body`: GitHub Markdown. Start with one or two sentences that say what the pull request does and why. \
Then list the main changes. Do not invent tests, screenshots, or issue numbers.";

const LIMITS: &str = "\
Answer only from the text here. Do not run commands and do not change files.";

/// The prompt of a commit message. `recent` are the subjects of the last commits.
pub(crate) fn commit(changes: &ChangeText, recent: &[String]) -> String {
    let mut text = format!("{COMMIT_RULES}\n{LIMITS}\n");
    section(&mut text, "recent-subjects", &recent.join("\n"));
    changes_text(&mut text, changes);
    text
}

/// The prompt of a pull request.
pub(crate) fn pull(changes: &ChangeText) -> String {
    let mut text = format!("{PULL_RULES}\n{LIMITS}\n");
    let commits = changes.commits.join("\n---\n");
    section(&mut text, "commits", &commits);
    changes_text(&mut text, changes);
    text
}

fn changes_text(text: &mut String, changes: &ChangeText) {
    section(text, "stat", &changes.stat);
    section(text, "patch", &changes.patch);
    if changes.truncated {
        text.push_str("\nThe list is cut: the changes are larger than this text. Describe them from the stat.\n");
    }
}

/// Adds a tagged block. Tags, not code fences, because a patch can have fences.
fn section(text: &mut String, tag: &str, body: &str) {
    if body.trim().is_empty() {
        return;
    }
    let _ = write!(text, "\n<{tag}>\n{}\n</{tag}>\n", body.trim_end());
}

#[cfg(test)]
mod tests {
    use git_core::ChangeText;

    use super::{commit, pull};

    fn changes(truncated: bool) -> ChangeText {
        ChangeText {
            commits: vec!["feat: add a".into(), "fix: b".into()],
            stat: " a.txt | 1 +\n".into(),
            patch: "+a\n".into(),
            truncated,
        }
    }

    #[test]
    fn puts_the_recent_subjects_and_the_patch_in_the_commit_prompt() {
        let text = commit(&changes(false), &["feat(x): y".into()]);

        assert!(text.contains("<recent-subjects>\nfeat(x): y\n</recent-subjects>"));
        assert!(text.contains("<patch>\n+a\n</patch>"));
        assert!(!text.contains("The list is cut"));
    }

    #[test]
    fn puts_the_commits_in_the_pull_prompt_and_tells_about_a_cut() {
        let text = pull(&changes(true));

        assert!(text.contains("<commits>\nfeat: add a\n---\nfix: b\n</commits>"));
        assert!(text.contains("The list is cut"));
    }
}
