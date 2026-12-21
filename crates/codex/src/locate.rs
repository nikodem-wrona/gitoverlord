//! Finds the `codex` program.
//!
//! An application that starts from the Finder on macOS gets a short `PATH`
//! without the folders of Homebrew or npm. Thus the search also looks in the
//! usual install folders, and `codex` gets them in its `PATH` too, so that its
//! script finds `node`.

use std::env;
use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};

#[cfg(windows)]
const NAMES: [&str; 2] = ["codex.exe", "codex.cmd"];
#[cfg(not(windows))]
const NAMES: [&str; 1] = ["codex"];

/// Finds `codex` in the folders of `search_path`.
pub(crate) fn find() -> Option<PathBuf> {
    find_in(&search_path())
}

fn find_in(folders: &[PathBuf]) -> Option<PathBuf> {
    folders
        .iter()
        .flat_map(|folder| NAMES.iter().map(move |name| folder.join(name)))
        .find(|path| path.is_file())
}

/// The `PATH` of a `codex` process: the folder of `program`, then `search_path`.
pub(crate) fn child_path(program: &Path) -> Option<OsString> {
    let folder = program.parent().map(Path::to_path_buf);
    env::join_paths(folder.into_iter().chain(search_path())).ok()
}

/// The `PATH` of the application, then the usual install folders.
fn search_path() -> Vec<PathBuf> {
    let path = env::var_os("PATH").unwrap_or_default();
    let mut folders: Vec<PathBuf> = env::split_paths(&path).collect();
    folders.extend(install_folders());
    folders
}

fn install_folders() -> Vec<PathBuf> {
    let mut folders = Vec::new();
    if let Some(home) = home() {
        for folder in [".local/bin", ".npm-global/bin", ".bun/bin", ".volta/bin"] {
            folders.push(home.join(folder));
        }
        folders.extend(node_versions(&home.join(".nvm/versions/node")));
    }
    if let Some(app_data) = env::var_os("APPDATA") {
        folders.push(PathBuf::from(app_data).join("npm"));
    }
    folders.push(PathBuf::from("/opt/homebrew/bin"));
    folders.push(PathBuf::from("/usr/local/bin"));
    folders
}

fn home() -> Option<PathBuf> {
    env::var_os("HOME")
        .or_else(|| env::var_os("USERPROFILE"))
        .map(PathBuf::from)
}

/// The `bin` folders of the Node versions of nvm. The newest version is first.
fn node_versions(root: &Path) -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(root) else {
        return Vec::new();
    };
    let mut versions: Vec<PathBuf> = entries.flatten().map(|entry| entry.path()).collect();
    versions.sort_by_key(|path| std::cmp::Reverse(version_key(path)));
    versions.into_iter().map(|path| path.join("bin")).collect()
}

/// Reads `v22.4.1` as `[22, 4, 1]`.
fn version_key(path: &Path) -> Vec<u32> {
    let name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("");
    name.trim_start_matches('v')
        .split('.')
        .map(|part| part.parse().unwrap_or(0))
        .collect()
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::{NAMES, find_in, node_versions};

    #[test]
    fn finds_the_program_in_the_first_folder_that_has_it() {
        let root = tempfile::tempdir().unwrap();
        let (empty, first, second) = (
            root.path().join("a"),
            root.path().join("b"),
            root.path().join("c"),
        );
        for folder in [&empty, &first, &second] {
            fs::create_dir(folder).unwrap();
        }
        fs::write(first.join(NAMES[0]), "").unwrap();
        fs::write(second.join(NAMES[0]), "").unwrap();

        let found = find_in(&[empty, first.clone(), second]);

        assert_eq!(found, Some(first.join(NAMES[0])));
    }

    #[test]
    fn finds_nothing_when_no_folder_has_the_program() {
        let root = tempfile::tempdir().unwrap();

        assert_eq!(find_in(&[root.path().to_path_buf()]), None);
    }

    #[test]
    fn puts_the_newest_node_version_first() {
        let root = tempfile::tempdir().unwrap();
        for version in ["v9.0.0", "v22.4.1", "v20.11.0"] {
            fs::create_dir(root.path().join(version)).unwrap();
        }

        let folders = node_versions(root.path());

        assert_eq!(folders[0], root.path().join("v22.4.1/bin"));
        assert_eq!(folders[2], root.path().join("v9.0.0/bin"));
    }
}
