//! Path containment guards.
//!
//! Codescry touches the filesystem in exactly three ways, and each one has a
//! boundary that must hold even when the input is hostile:
//!
//! 1. **Reads of scanned code** must stay inside the folder the user chose as
//!    their projects root. A symlink (or Windows reparse point) planted inside
//!    that root is the escape vector: `Path::is_dir` and `Path::is_file` follow
//!    links, so a naive walker happily descends into `~/.ssh` and feeds it to
//!    the model. Everything here resolves with [`std::fs::canonicalize`] first
//!    and compares the *resolved* location against the *resolved* root.
//! 2. **Writes of results** (the screenshot store) must stay inside the
//!    app-data results dir.
//! 3. **Exports** go wherever the native save dialog points — that destination
//!    is the user's explicit choice and is deliberately outside the containment
//!    model. Only the *suggested filename* is sanitized, because it is derived
//!    from a folder name found on disk.
//!
//! Containment is checked component-wise via [`Path::starts_with`], never by
//! string prefix: `/home/a/bcd` must not count as living under `/home/a/bc`.

use std::path::{Component, Path, PathBuf};

/// Resolve a path to its real location, following symlinks and normalizing
/// `.`/`..`. The path must exist — that is what makes the result trustworthy.
pub fn canonical(path: &Path) -> Result<PathBuf, String> {
    std::fs::canonicalize(path).map_err(|e| format!("{} — {e}", display(path)))
}

/// True when `candidate` is `root` itself or sits somewhere beneath it.
///
/// Both arguments must already be canonical; comparing a canonical path against
/// a raw one is meaningless and this returns a conservative `false` for the
/// mismatch in practice. Comparison is component-wise, so a sibling directory
/// sharing a name prefix (`/a/bc` under `/a/b`) is correctly rejected.
pub fn is_within(root: &Path, candidate: &Path) -> bool {
    candidate.starts_with(root)
}

/// Canonicalize `candidate` and require the result to live under `root`
/// (which must already be canonical). Rejects `..` escapes, absolute paths
/// pointing elsewhere, and symlinks whose target leaves the root.
pub fn resolve_within(root: &Path, candidate: &Path) -> Result<PathBuf, String> {
    let real = canonical(candidate)?;
    if !is_within(root, &real) {
        return Err(format!(
            "{} is outside {}",
            display(&real),
            display(root)
        ));
    }
    Ok(real)
}

/// Resolve a directory entry reached while walking `root`, returning `None`
/// when the entry must not be followed: unresolvable (broken link, denied) or
/// resolving outside `root`.
///
/// This is the single guard every recursive walker uses. `root` must be
/// canonical.
pub fn resolve_child(root: &Path, entry: &Path) -> Option<PathBuf> {
    let real = std::fs::canonicalize(entry).ok()?;
    if is_within(root, &real) {
        Some(real)
    } else {
        None
    }
}

/// True when the raw, unresolved path contains a `..` component or is relative.
///
/// [`resolve_within`] already defeats traversal by resolving first, so this is
/// a cheap up-front rejection for paths arriving over IPC: it lets a bad request
/// fail with a clear message instead of depending on the filesystem to exist.
pub fn is_suspicious(raw: &str) -> bool {
    if raw.trim().is_empty() {
        return true;
    }
    let p = Path::new(raw);
    if !p.is_absolute() {
        return true;
    }
    p.components().any(|c| matches!(c, Component::ParentDir))
}

/// Strip the Windows `\\?\` verbatim prefix that [`std::fs::canonicalize`]
/// prepends, so canonical paths can be shown to the user and stored in the DB
/// in the form they typed. Non-Windows paths pass through untouched.
pub fn display(path: &Path) -> String {
    let s = path.to_string_lossy();
    if let Some(rest) = s.strip_prefix(r"\\?\UNC\") {
        return format!(r"\\{rest}");
    }
    if let Some(rest) = s.strip_prefix(r"\\?\") {
        // Only a drive-qualified path is safe to un-verbatim; anything else
        // (device paths) keeps the prefix so it stays a valid path.
        let bytes = rest.as_bytes();
        if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
            return rest.to_string();
        }
    }
    s.to_string()
}

/// Canonicalize a path and hand back the display form — used when a resolved
/// path is stored or shown rather than compared.
pub fn canonical_display(path: &Path) -> Result<String, String> {
    canonical(path).map(|p| display(&p))
}

const RESERVED: [&str; 22] = [
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// Reduce an untrusted string to a single safe filename component.
///
/// Export filenames are built from project names, which are folder names read
/// off disk — a folder called `../../etc/passwd` must not turn into a path.
/// Strips separators, `..`, control characters and Windows-illegal characters,
/// and refuses to produce a reserved device name or an empty string.
pub fn safe_file_name(name: &str, fallback: &str) -> String {
    let mut out = String::with_capacity(name.len());
    for ch in name.chars() {
        match ch {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => out.push('-'),
            c if c.is_control() => {}
            c => out.push(c),
        }
    }
    // Windows silently drops trailing dots and spaces; do it explicitly so the
    // name we suggest is the name that gets written.
    let trimmed = out.trim().trim_end_matches(['.', ' ']).trim();
    let cleaned: String = trimmed.replace("..", "-");
    let cleaned = cleaned.trim().to_string();
    if cleaned.is_empty() {
        return fallback.to_string();
    }
    let stem = cleaned.split('.').next().unwrap_or("");
    if RESERVED.iter().any(|r| r.eq_ignore_ascii_case(stem)) {
        return format!("_{cleaned}");
    }
    cleaned
}

#[cfg(test)]
pub(crate) mod testing {
    use std::path::{Path, PathBuf};

    /// Create a directory symlink, returning `None` when the platform refuses.
    ///
    /// Windows needs administrator rights or Developer Mode for directory
    /// symlinks, so symlink-specific tests skip themselves rather than fail on
    /// an unprivileged developer machine. They still run for real on CI's
    /// Linux/macOS jobs, which is where the escape behavior is pinned down.
    pub fn symlink_dir(target: &Path, link: &Path) -> Option<PathBuf> {
        #[cfg(unix)]
        let res = std::os::unix::fs::symlink(target, link);
        #[cfg(windows)]
        let res = std::os::windows::fs::symlink_dir(target, link);
        res.ok().map(|_| link.to_path_buf())
    }

    /// Same, for a symlink pointing at a file.
    pub fn symlink_file(target: &Path, link: &Path) -> Option<PathBuf> {
        #[cfg(unix)]
        let res = std::os::unix::fs::symlink(target, link);
        #[cfg(windows)]
        let res = std::os::windows::fs::symlink_file(target, link);
        res.ok().map(|_| link.to_path_buf())
    }

    /// A scratch directory that deletes itself, so tests need no dev-dependency.
    pub struct TmpDir(PathBuf);

    impl TmpDir {
        pub fn new(tag: &str) -> Self {
            // Tests run in parallel threads, so the clock alone is not a strong
            // enough discriminator — pair it with a process-wide counter.
            static SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
            let n = SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
            let unique = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0);
            let dir = std::env::temp_dir().join(format!("codescry-{tag}-{unique}-{n}"));
            std::fs::create_dir_all(&dir).expect("create temp dir");
            Self(dir)
        }

        /// Canonical form of the root — what the containment checks compare to.
        pub fn canonical(&self) -> PathBuf {
            std::fs::canonicalize(&self.0).expect("canonicalize temp dir")
        }

        pub fn path(&self) -> &Path {
            &self.0
        }

        pub fn dir(&self, rel: &str) -> PathBuf {
            let p = self.0.join(rel);
            std::fs::create_dir_all(&p).expect("create subdir");
            p
        }

        pub fn file(&self, rel: &str, contents: &str) -> PathBuf {
            let p = self.0.join(rel);
            if let Some(parent) = p.parent() {
                std::fs::create_dir_all(parent).expect("create parent");
            }
            std::fs::write(&p, contents).expect("write file");
            p
        }
    }

    impl Drop for TmpDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::testing::{symlink_dir, TmpDir};
    use super::*;

    #[test]
    fn containment_is_component_wise_not_string_prefix() {
        let root = Path::new("/home/me/proj");
        assert!(is_within(root, Path::new("/home/me/proj")));
        assert!(is_within(root, Path::new("/home/me/proj/app")));
        assert!(is_within(root, Path::new("/home/me/proj/app/src/lib.rs")));
        // Sibling sharing a name prefix must not pass.
        assert!(!is_within(root, Path::new("/home/me/project")));
        assert!(!is_within(root, Path::new("/home/me/proj-old/app")));
        assert!(!is_within(root, Path::new("/home/me")));
        assert!(!is_within(root, Path::new("/etc/passwd")));
    }

    #[test]
    fn dotdot_and_relative_paths_are_rejected_up_front() {
        assert!(is_suspicious(""));
        assert!(is_suspicious("   "));
        assert!(is_suspicious("relative/path"));
        assert!(is_suspicious("../../etc/passwd"));
        #[cfg(windows)]
        {
            assert!(is_suspicious(r"C:\projects\..\..\Windows\System32"));
            assert!(!is_suspicious(r"C:\projects\app"));
        }
        #[cfg(unix)]
        {
            assert!(is_suspicious("/home/me/../../etc/shadow"));
            assert!(!is_suspicious("/home/me/proj/app"));
        }
    }

    #[test]
    fn resolve_within_collapses_dotdot_before_deciding() {
        let tmp = TmpDir::new("resolve");
        let root = tmp.dir("root");
        let inside = tmp.dir("root/app");
        tmp.dir("outside");
        let root_c = std::fs::canonicalize(&root).expect("canonicalize root");

        // A plain child resolves and is accepted.
        let ok = resolve_within(&root_c, &inside).expect("child accepted");
        assert!(is_within(&root_c, &ok));

        // `..` that climbs back inside is fine once collapsed.
        let round_trip = root.join("app").join("..").join("app");
        assert!(resolve_within(&root_c, &round_trip).is_ok());

        // `..` that climbs out is rejected even though the target exists.
        let escaped = root.join("..").join("outside");
        let err = resolve_within(&root_c, &escaped).expect_err("escape must fail");
        assert!(err.contains("is outside"), "unexpected error: {err}");
    }

    #[test]
    fn resolve_within_rejects_nonexistent_paths() {
        let tmp = TmpDir::new("missing");
        let root_c = tmp.canonical();
        assert!(resolve_within(&root_c, &tmp.path().join("nope")).is_err());
    }

    #[test]
    fn resolve_child_refuses_symlink_leaving_the_root() {
        let tmp = TmpDir::new("escape");
        let root = tmp.dir("root");
        let secret = tmp.dir("secret");
        tmp.file("secret/id_rsa", "PRIVATE KEY");
        let root_c = std::fs::canonicalize(&root).expect("canonicalize root");

        let link = root.join("looks-like-a-project");
        if symlink_dir(&secret, &link).is_none() {
            eprintln!("skipping: platform refused to create a directory symlink");
            return;
        }
        // The link is a directory as far as the naive check goes …
        assert!(link.is_dir(), "symlink should look like a dir");
        // … but the guard resolves it and refuses.
        assert!(
            resolve_child(&root_c, &link).is_none(),
            "symlink escaping the root must not be followed"
        );
    }

    #[test]
    fn resolve_child_allows_symlink_staying_inside_the_root() {
        let tmp = TmpDir::new("inside");
        let root = tmp.dir("root");
        let real = tmp.dir("root/real-project");
        let root_c = std::fs::canonicalize(&root).expect("canonicalize root");

        let link = root.join("alias");
        if symlink_dir(&real, &link).is_none() {
            eprintln!("skipping: platform refused to create a directory symlink");
            return;
        }
        let resolved = resolve_child(&root_c, &link).expect("in-root symlink is allowed");
        assert_eq!(
            resolved,
            std::fs::canonicalize(&real).expect("canonicalize target"),
            "resolution should land on the link target"
        );
    }

    /// Models the stored-`image_ref` case: the UI axis resolves the path it
    /// finds in the database against the results dir, so a row pointing at a
    /// link out of the store cannot become an arbitrary file read.
    #[test]
    fn resolve_within_refuses_a_file_symlink_leaving_the_results_dir() {
        let tmp = TmpDir::new("shot");
        let results = tmp.dir("results");
        tmp.file("elsewhere/secret.png", "not really a png");
        let results_c = std::fs::canonicalize(&results).expect("canonicalize results");

        let link = results.join("1-123.png");
        let target = tmp.path().join("elsewhere").join("secret.png");
        if super::testing::symlink_file(&target, &link).is_none() {
            eprintln!("skipping: platform refused to create a file symlink");
            return;
        }
        assert!(link.is_file(), "symlink should look like a file");
        assert!(
            resolve_within(&results_c, &link).is_err(),
            "a screenshot row pointing outside the results dir must be refused"
        );
    }

    #[test]
    fn filenames_lose_separators_and_traversal() {
        assert_eq!(safe_file_name("codescry-app.md", "fallback"), "codescry-app.md");
        // Every separator becomes a dash and every surviving `..` becomes one
        // too, so a traversal attempt collapses into a run of dashes rather
        // than a path. Ugly is fine; `..` and `/` surviving would not be.
        assert_eq!(safe_file_name("../../etc/passwd", "fallback"), "----etc-passwd");
        assert_eq!(safe_file_name(r"..\..\Windows\win.ini", "fallback"), "----Windows-win.ini");
        assert_eq!(safe_file_name("C:/evil", "fallback"), "C--evil");
        assert!(!safe_file_name("a\u{0}b", "fallback").contains('\u{0}'));
        // Nothing usable left → fallback.
        assert_eq!(safe_file_name("", "report.md"), "report.md");
        assert_eq!(safe_file_name("   ", "report.md"), "report.md");
        assert_eq!(safe_file_name("...", "report.md"), "report.md");
        // Windows device names get defused.
        assert_eq!(safe_file_name("NUL", "fallback"), "_NUL");
        assert_eq!(safe_file_name("con.md", "fallback"), "_con.md");
        // Trailing dots/spaces would be dropped by the OS; drop them ourselves.
        assert_eq!(safe_file_name("report. ", "fallback"), "report");
    }

    #[test]
    fn safe_file_name_output_is_always_a_single_component() {
        for raw in [
            "../../etc/passwd",
            r"..\..\win.ini",
            "/absolute/path",
            "C:/evil",
            "a/b/c",
            "..",
        ] {
            let safe = safe_file_name(raw, "fallback");
            let p = Path::new(&safe);
            assert_eq!(
                p.components().count(),
                1,
                "{raw:?} produced a multi-component name: {safe:?}"
            );
            assert!(!p.is_absolute(), "{raw:?} produced an absolute path: {safe:?}");
            assert!(
                !p.components().any(|c| matches!(c, Component::ParentDir)),
                "{raw:?} kept a parent-dir component: {safe:?}"
            );
        }
    }

    #[test]
    fn display_strips_the_windows_verbatim_prefix() {
        assert_eq!(display(Path::new(r"\\?\C:\projects\app")), r"C:\projects\app");
        assert_eq!(display(Path::new(r"\\?\UNC\server\share\app")), r"\\server\share\app");
        // Device paths keep the prefix — stripping it would break them.
        assert_eq!(display(Path::new(r"\\?\Volume{abc}\x")), r"\\?\Volume{abc}\x");
        assert_eq!(display(Path::new("/home/me/proj")), "/home/me/proj");
    }

    #[test]
    fn canonical_display_round_trips_a_real_directory() {
        let tmp = TmpDir::new("display");
        let sub = tmp.dir("app");
        let shown = canonical_display(&sub).expect("canonicalize");
        assert!(!shown.starts_with(r"\\?\"), "verbatim prefix leaked: {shown}");
        // The displayed form must still resolve to the same place.
        assert_eq!(
            std::fs::canonicalize(&shown).expect("re-canonicalize"),
            std::fs::canonicalize(&sub).expect("canonicalize original")
        );
    }
}
