//! Auto-update check (features.md §13 — Auto-update).
//!
//! Check-only by design: Codescry never downloads or installs a new version on
//! its own. The check reports what the latest published release is; the user
//! follows the "Download" link and installs it themselves. Together with the
//! registry lookups in `registry.rs` this is the app's only outbound traffic —
//! one request, to `dl.codescry.app` — and, like those, it is skipped entirely
//! in offline mode (spec §9).

use serde::Serialize;
use tauri::AppHandle;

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
    /// Non-fatal reason the check could not complete (host unreachable, manifest
    /// missing or failing signature verification).
    pub error: Option<String>,
}

/// Where a user is sent to get the new version. The repo is private and stays
/// private (docs/DEPLOYMENT.md -> "Public site + download host"), so a GitHub
/// release page would 404 for everyone but the maintainer — the public site's
/// download section is the only page that resolves for a real user, and the
/// installers behind it come from dl.codescry.app.
pub const DOWNLOAD_PAGE: &str = "https://codescry.app/#get";

/// The download page is the only thing `open_release_page` is allowed to open.
pub fn is_release_url(url: &str) -> bool {
    url == DOWNLOAD_PAGE
}

pub async fn check(app: &AppHandle, offline: bool) -> UpdateCheck {
    let current = app.package_info().version.to_string();
    let mut out = UpdateCheck { current_version: current, ..Default::default() };
    if offline {
        out.skipped_offline = true;
        return out;
    }

    // The signed updater manifest is the only source. tauri-plugin-updater
    // fetches `dl.codescry.app/latest.json` and verifies it against
    // `plugins.updater.pubkey`, so a manifest that was tampered with in transit
    // is rejected instead of being shown to the user. A release whose draft was
    // never published is simply absent — nothing reaches the download host until
    // it is — and the check reports "no update" rather than an error.
    //
    // There is deliberately no GitHub Releases fallback. The repo is private and
    // stays private (docs/DEPLOYMENT.md -> "Public site + download host"), so an
    // unauthenticated read of /repos/<repo>/releases/latest returns 404 for every
    // real user: it could only ever spend a request, and the user's IP, on a call
    // that cannot succeed.
    match signed_manifest(app).await {
        Ok(Some((version, notes))) => {
            out.available = true;
            out.release_url = Some(DOWNLOAD_PAGE.to_string());
            out.latest_version = Some(version);
            out.notes = notes;
        }
        Ok(None) => {} // manifest reachable and we are current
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

#[cfg(test)]
mod tests {
    use super::*;

    // "Is this version newer" is no longer decided here — the signed manifest
    // says so — and `version_gap` is covered in `registry`, where it lives.
    #[test]
    fn only_release_urls_are_openable() {
        assert!(is_release_url(DOWNLOAD_PAGE));
        assert!(!is_release_url("https://evil.example/releases"));
        assert!(!is_release_url("https://github.com/makr07-sec/codescry/releases/tag/v1"));
        // A prefix match would let an attacker register a lookalike path; the
        // check is deliberately an exact comparison.
        assert!(!is_release_url("https://codescry.app/#getsomething-else"));
    }
}
