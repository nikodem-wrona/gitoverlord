//! Runs `codex exec` once and reads its last message.

use std::fs::{self, File};
use std::io::Write;
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

use git_core::GitError;
use serde_json::Value;

use crate::locate::child_path;

/// The longest wait for an answer. Without a network, `codex` waits for ever.
const TIMEOUT: Duration = Duration::from_secs(180);
const POLL: Duration = Duration::from_millis(100);

/// Makes a `codex` process with the install folders in its `PATH`.
pub(crate) fn command(program: &Path) -> Command {
    let mut command = Command::new(program);
    if let Some(path) = child_path(program) {
        command.env("PATH", path);
    }
    command.stdin(Stdio::null());
    hide_console_window(&mut command);
    command
}

/// Sends `prompt` to `codex exec` in `dir`, and returns the last message, which
/// has the form of `schema`.
///
/// The sandbox is read-only, and Codex keeps no session files.
pub(crate) fn run(
    program: &Path,
    dir: &Path,
    prompt: &str,
    schema: &Value,
) -> Result<String, GitError> {
    let work = tempfile::tempdir().map_err(io_error)?;
    let schema_path = work.path().join("schema.json");
    let answer_path = work.path().join("answer.json");
    let log_path = work.path().join("log.txt");
    fs::write(&schema_path, schema.to_string()).map_err(io_error)?;

    let mut child = command(program)
        .args(["exec", "--sandbox", "read-only", "--ephemeral"])
        .args(["--skip-git-repo-check", "--color", "never"])
        .arg("--output-schema")
        .arg(&schema_path)
        .arg("--output-last-message")
        .arg(&answer_path)
        .arg("--cd")
        .arg(dir)
        .arg("-")
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        // A file, not a pipe: a full pipe would stop `codex` while this waits.
        .stderr(File::create(&log_path).map_err(io_error)?)
        .spawn()
        .map_err(|error| GitError::Service(format!("Codex did not start: {error}")))?;
    // A thread writes the input, so the timeout also covers a `codex` that does
    // not read it. The input closes when it is dropped, and `codex` starts the work.
    let stdin = child.stdin.take();
    let input = prompt.to_owned();
    let writer = thread::spawn(move || stdin.map(|mut stdin| stdin.write_all(input.as_bytes())));
    let success = wait(&mut child)?;
    // A `codex` that stops early closes its input, and the write then fails. Its log tells why.
    let _ = writer.join();

    let answer = fs::read_to_string(&answer_path).unwrap_or_default();
    if !success || answer.trim().is_empty() {
        let log = fs::read_to_string(&log_path).unwrap_or_default();
        return Err(GitError::Service(failure_text(&log)));
    }
    Ok(answer)
}

/// Waits for `child` until `TIMEOUT`. Returns `true` when it exits with success.
fn wait(child: &mut Child) -> Result<bool, GitError> {
    let start = Instant::now();
    loop {
        if let Some(status) = child.try_wait().map_err(io_error)? {
            return Ok(status.success());
        }
        if start.elapsed() > TIMEOUT {
            // The process can exit between the check and the kill.
            let _ = child.kill();
            let _ = child.wait();
            return Err(GitError::Service(
                "Codex did not answer in 3 minutes. Check the network, then try again.".into(),
            ));
        }
        thread::sleep(POLL);
    }
}

/// The last error line of the log of `codex`, or its last line.
fn failure_text(log: &str) -> String {
    let lines: Vec<&str> = log
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect();
    let line = lines
        .iter()
        .rev()
        .find_map(|line| line.strip_prefix("ERROR:"))
        .or_else(|| lines.last().copied())
        .unwrap_or("Codex gave no answer.");
    format!("Codex failed: {}", line.trim())
}

fn io_error(error: std::io::Error) -> GitError {
    GitError::Io(error.to_string())
}

/// Prevents a console window when a GUI application starts `codex` on Windows.
#[cfg(windows)]
fn hide_console_window(command: &mut Command) {
    use std::os::windows::process::CommandExt;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    command.creation_flags(CREATE_NO_WINDOW);
}

#[cfg(not(windows))]
fn hide_console_window(_command: &mut Command) {}

#[cfg(test)]
mod tests {
    use super::failure_text;

    #[test]
    fn reports_the_last_error_line() {
        let log = "OpenAI Codex v1\nERROR: first\nnoise\nERROR: Your plan limit is reached.\n\n";

        assert_eq!(
            failure_text(log),
            "Codex failed: Your plan limit is reached."
        );
    }

    #[test]
    fn reports_the_last_line_without_an_error_line() {
        assert_eq!(failure_text("one\ntwo\n"), "Codex failed: two");
        assert_eq!(failure_text(""), "Codex failed: Codex gave no answer.");
    }
}
