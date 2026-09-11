//! Auto-update check (features.md §13 — Auto-update).
//!
//! Check-only by design: Codescry never downloads or installs a new version on
//! its own. The check reports what the latest published release is; the user
//! follows the "Download" link and installs it themselves. Together with the
//! registry lookups in `registry.rs` this is the app's only outbound traffic,
//! and — like those — it is skipped entirely in offline mode (spec §9).

use crate::registry::version_gap;
use serde::Serialize;
use tauri::{AppHandle, Manager};

/// Owner/repo the desktop bundles are published from (matches `en.about.repoUrl`).
pub const REPO: &str = "makr07-sec/codescry";

#[derive(Debug, Clone, Default, Serialize)]
pub struct UpdateCheck {
    pub available: bool,
    pub current_version: String,
    pub latest_version: Option<String>,
    /// Human release page — opened in the system browser, never fetched by the app.
    pub release_url: Option<String>,
    pub notes: Option<String>,
    /// Offline mode short-circuited the check; no network was touched.
    pub skipped_offline: bool,
    /// Non-fatal reason the check could not complete (engine offline, rate limit).
    pub error: Option<String>,
}

fn release_page(version: &str) -> String {
    let tag = if version.starts_with('v') { version.to_string() } else { format!("v{version}") };
    format!("https://github.com/{REPO}/releases/tag/{tag}")
}

/// A release page URL is the only thing `open_release_page` is allowed to open.
pub fn is_release_url(url: &str) -> bool {
    url.starts_with(&format!("https://github.com/{REPO}/releases"))
}

pub async fn check(app: &AppHandle, offline: bool) -> UpdateCheck {
    let current = app.package_info().version.to_string();
    let mut out = UpdateCheck { current_version: current.clone(), ..Default::default() };
    if offline {
        out.skipped_offline = true;
        return out;
    }

    // 1. Signed updater manifest (tauri-plugin-updater → latest.json on the
    //    release), verified against `plugins.updater.pubkey`. Authoritative
    //    whenever it is reachable; a release that predates updater signing —
    //    or a draft, which `releases/latest/download/` does not resolve — 404s
    //    and we fall through.
    match signed_manifest(app).await {
        Ok(Some((version, notes))) => {
            out.available = true;
            out.release_url = Some(release_page(&version));
            out.latest_version = Some(version);
            out.notes = notes;
            return out;
        }
        Ok(None) => return out, // manifest reachable and we are current
        Err(_) => {}
    }

    // 2. Fallback: the plain GitHub Releases endpoint. Unsigned, so it is only
    //    ever used to *tell the user* a version exists — the payload behind the
    //    link is verified by the OS installer, not by us.
    match github_latest().await {
        Ok(Some((tag, url, notes))) => {
            let (gap, _) = version_gap(&current, &tag);
            if gap != "current" {
                out.available = true;
                out.latest_version = Some(tag.trim_start_matches('v').to_string());
                out.release_url = Some(url);
                out.notes = notes;
            }
        }
        Ok(None) => {}
        Err(e) => out.error = Some(e),
    }
    out
}

#[cfg(desktop)]
async fn signed_manifest(app: &AppHandle) -> Result<Option<(String, Option<String>)>, String> {
    use tauri_plugin_updater::UpdaterExt;
    let updater = app
        .updater_builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| e.to_string())?;
    match updater.check().await {
        // NOTE: `check()` only reads the manifest — nothing is downloaded here,
        // and `download_and_install` is deliberately never called.
        Ok(Some(update)) => Ok(Some((update.version.clone(), update.body.clone()))),
        Ok(None) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(not(desktop))]
async fn signed_manifest(_app: &AppHandle) -> Result<Option<(String, Option<String>)>, String> {
    Err("updater is desktop-only".into())
}

/// Returns (tag, release page url, notes) for the latest non-draft,
/// non-prerelease GitHub release.
async fn github_latest() -> Result<Option<(String, String, Option<String>)>, String> {
    let url = format!("https://api.github.com/repos/{REPO}/releases/latest");
    let res = reqwest::Client::new()
        .get(&url)
        .header("Accept", "application/vnd.github+json")
        .header("User-Agent", "codescry-update-check")
        .timeout(std::time::Duration::from_secs(8))
        .send()
        .await
        .map_err(|e| format!("update check failed: {e}"))?;
    if !res.status().is_success() {
        return Err(format!("update check failed: HTTP {}", res.status().as_u16()));
    }
    let v: serde_json::Value = res.json().await.map_err(|e| format!("update check failed: {e}"))?;
    let tag = match v.get("tag_name").and_then(|t| t.as_str()) {
        Some(t) => t.to_string(),
        None => return Ok(None),
    };
    let page = v
        .get("html_url")
        .and_then(|u| u.as_str())
        .filter(|u| is_release_url(u))
        .map(|u| u.to_string())
        .unwrap_or_else(|| release_page(&tag));
    let notes = v
        .get("body")
        .and_then(|b| b.as_str())
        .map(|b| b.trim().chars().take(400).collect::<String>())
        .filter(|b| !b.is_empty());
    Ok(Some((tag, page, notes)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_release_urls_are_openable() {
        assert!(is_release_url("https://github.com/makr07-sec/codescry/releases/tag/v0.2.0"));
        assert!(!is_release_url("https://evil.example/releases"));
        assert!(!is_release_url("https://github.com/other/repo/releases/tag/v1"));
    }

    #[test]
    fn newer_tag_counts_as_available() {
        assert_ne!(version_gap("0.1.0", "v0.2.0").0, "current");
        assert_eq!(version_gap("0.2.0", "v0.2.0").0, "current");
        assert_eq!(version_gap("0.3.0", "v0.2.0").0, "current");
    }
}
