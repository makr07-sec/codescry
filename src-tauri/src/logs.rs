//! Local crash log (features.md §9).
//!
//! An uncaught frontend error is the one failure a local-first app has no
//! telemetry to notice, so it gets written to disk instead: JSON Lines in
//! `<app-data>/logs/codescry.log`, size-rotated to a few archives. Nothing in
//! this module touches the network — a crash report never leaves the machine
//! (PRIVACY.md), it is only ever revealed to the user in their own file
//! manager.

use serde::{Deserialize, Serialize};
use std::fs::{self, OpenOptions};
use std::io::{Result as IoResult, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

const DIR: &str = "logs";
const FILE: &str = "codescry.log";
/// Rotate once the active file passes this. With `ARCHIVES` kept alongside it
/// the whole folder stays near 1 MB, so a render crash loop can't fill a disk.
const MAX_BYTES: u64 = 256 * 1024;
const ARCHIVES: u8 = 3;

/// Serialises writers so two reports arriving at once can't interleave lines.
static WRITE_LOCK: Mutex<()> = Mutex::new(());

/// One uncaught frontend error: a React render crash caught by the error
/// boundary, or a stray `error` / `unhandledrejection` on `window`.
#[derive(Debug, Deserialize, Serialize)]
pub struct ClientError {
    /// `render` | `uncaught` | `unhandled_rejection` — set by the frontend.
    pub kind: String,
    pub message: String,
    /// ISO-8601, taken from the frontend so the entry carries the user's own
    /// clock. Replaced with an epoch stamp when absent.
    #[serde(default)]
    pub at: String,
    #[serde(default)]
    pub stack: String,
    /// React's component stack — only the error boundary can supply this.
    #[serde(default)]
    pub component_stack: String,
    #[serde(default)]
    pub route: String,
    #[serde(default)]
    pub app_version: String,
}

/// `<app-data>/logs`.
pub fn dir(data_dir: &Path) -> PathBuf {
    data_dir.join(DIR)
}

/// The active log file. Archives sit next to it as `codescry.log.1`…`.3`.
pub fn file(data_dir: &Path) -> PathBuf {
    dir(data_dir).join(FILE)
}

/// Creates the log folder if it isn't there yet and returns it, so "reveal
/// logs" works on a machine that has never crashed.
pub fn ensure_dir(data_dir: &Path) -> IoResult<PathBuf> {
    let dir = dir(data_dir);
    fs::create_dir_all(&dir)?;
    Ok(dir)
}

/// Truncates on a char boundary — `stack` can hold multi-byte source text and
/// slicing by byte index would panic.
fn clip(s: &str, max: usize) -> String {
    let mut out: String = s.chars().take(max).collect();
    if out.len() < s.len() {
        out.push_str("…[truncated]");
    }
    out
}

fn archive(dir: &Path, n: u8) -> PathBuf {
    dir.join(format!("{FILE}.{n}"))
}

/// Shifts `codescry.log` → `.1` → `.2` → `.3`, dropping whatever was `.3`.
fn rotate(dir: &Path) -> IoResult<()> {
    let _ = fs::remove_file(archive(dir, ARCHIVES));
    for n in (1..ARCHIVES).rev() {
        let from = archive(dir, n);
        if from.exists() {
            fs::rename(&from, archive(dir, n + 1))?;
        }
    }
    fs::rename(dir.join(FILE), archive(dir, 1))
}

fn epoch_ms() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

/// Appends one entry, rotating first if it wouldn't fit — an entry always lands
/// whole in a single file, so the log stays parseable line by line.
pub fn append(data_dir: &Path, err: &ClientError) -> IoResult<()> {
    let dir = ensure_dir(data_dir)?;

    let at = if err.at.trim().is_empty() {
        format!("epoch_ms:{}", epoch_ms())
    } else {
        clip(&err.at, 40)
    };
    // Serialised as JSON so newlines inside a stack are escaped rather than
    // splitting the entry across lines.
    let mut line = serde_json::json!({
        "at": at,
        "kind": clip(&err.kind, 40),
        "message": clip(&err.message, 2_000),
        "stack": clip(&err.stack, 8_000),
        "component_stack": clip(&err.component_stack, 8_000),
        "route": clip(&err.route, 300),
        "app_version": clip(&err.app_version, 40),
    })
    .to_string();
    line.push('\n');

    // A poisoned lock just means an earlier writer panicked mid-entry; the file
    // is still fine to append to, so carry on rather than losing the report.
    let _guard = WRITE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let active = file(data_dir);
    let size = fs::metadata(&active).map(|m| m.len()).unwrap_or(0);
    if size > 0 && size + line.len() as u64 > MAX_BYTES {
        rotate(&dir)?;
    }
    OpenOptions::new()
        .create(true)
        .append(true)
        .open(&active)?
        .write_all(line.as_bytes())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("codescry-logs-{name}-{}", epoch_ms()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn entry(message: &str) -> ClientError {
        ClientError {
            kind: "render".into(),
            message: message.into(),
            at: "2026-01-01T00:00:00.000Z".into(),
            stack: String::new(),
            component_stack: String::new(),
            route: "#/".into(),
            app_version: "0.1.0".into(),
        }
    }

    #[test]
    fn writes_one_json_line_per_entry() {
        let data = tmp("append");
        append(&data, &entry("first")).unwrap();
        append(&data, &entry("second\nwith newline")).unwrap();

        let body = fs::read_to_string(file(&data)).unwrap();
        let lines: Vec<&str> = body.lines().collect();
        assert_eq!(lines.len(), 2, "an embedded newline must not split an entry");
        let parsed: serde_json::Value = serde_json::from_str(lines[1]).unwrap();
        assert_eq!(parsed["message"], "second\nwith newline");
        fs::remove_dir_all(&data).ok();
    }

    #[test]
    fn rotates_past_the_size_cap_and_drops_the_oldest() {
        let data = tmp("rotate");
        let big = "x".repeat(1_500);
        // Each entry clips to 2,000 chars of message; ~200 of them pass 256 KB.
        for _ in 0..400 {
            append(&data, &entry(&big)).unwrap();
        }
        let dir = dir(&data);
        assert!(archive(&dir, 1).is_file(), "expected a rotated archive");
        assert!(
            !archive(&dir, ARCHIVES + 1).exists(),
            "rotation must stop at {ARCHIVES} archives"
        );
        assert!(fs::metadata(file(&data)).unwrap().len() <= MAX_BYTES);
        fs::remove_dir_all(&data).ok();
    }

    #[test]
    fn clips_on_a_char_boundary() {
        let s = "é".repeat(10);
        assert!(clip(&s, 3).starts_with("ééé"));
        assert_eq!(clip("short", 100), "short");
    }
}
