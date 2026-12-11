//! Updates (features.md §13 — Auto-update).
//!
//! Two steps, and the second only ever follows a click:
//!
//! - **Check** — once per launch, and on demand in Settings, the app reads the
//!   updater manifest and reports what the latest published release is. Nothing
//!   is downloaded.
//! - **Install** — "Install update" downloads the installer for this platform,
//!   verifies its signature, installs it and restarts the app. A run in flight
//!   is paused first and offered again after the restart (`commands.rs`).
//!
//! Both talk to one place, the public `codescry-downloads` repository on GitHub.
//! Together with the registry lookups in `registry.rs` this is the app's only
//! outbound traffic, and like those it is skipped entirely in offline mode
//! (spec §9): no check, no download.

use crate::i18n::tr;
use serde::Serialize;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Default, Serialize)]
pub struct UpdateCheck {
    pub available: bool,
    pub current_version: String,
    pub latest_version: Option<String>,
    /// Human download page — opened in the system browser, never fetched by the
    /// app. The fallback when the in-app install cannot finish.
    pub release_url: Option<String>,
    pub notes: Option<String>,
    /// Offline mode short-circuited the check; no network was touched.
    pub skipped_offline: bool,
    /// The app runs as a Microsoft Store package: the Store installs updates,
    /// so the app neither checks nor installs any itself.
    pub store_managed: bool,
    /// Non-fatal reason the check could not complete (host unreachable or the
    /// manifest missing).
    pub error: Option<String>,
}

/// Where a user is sent to get the new version by hand. The repo is private and
/// stays private (docs/DEPLOYMENT.md -> "Public site + download host"), so a
/// GitHub release page would 404 for everyone but the maintainer — the public
/// site's download section is the only page that resolves for a real user, and
/// the installers behind it come from the public codescry-downloads repository.
pub const DOWNLOAD_PAGE: &str = "https://www.codescry.app/#get";

/// The download page is the only thing `open_release_page` is allowed to open.
pub fn is_release_url(url: &str) -> bool {
    url == DOWNLOAD_PAGE
}

/// The only place an update is downloaded from: the release assets of the
/// public codescry-downloads repository. The signature check is what makes an
/// installer trustworthy; this keeps the request itself where PRIVACY.md says it
/// goes, even if the manifest were to name another host.
const DOWNLOAD_PREFIX: &str = "https://github.com/makr07-sec/codescry-downloads/releases/download/";

/// `url` must be a parsed, normalised URL (dot segments already resolved), which
/// is what the updater hands over.
pub fn is_trusted_download(url: &str) -> bool {
    url.starts_with(DOWNLOAD_PREFIX)
}

/// Streamed to the UI as `update:progress` while an update is installed.
#[derive(Debug, Clone, Serialize)]
pub struct UpdateProgress {
    /// `downloading` | `installing`
    pub phase: &'static str,
    pub downloaded: u64,
    /// Size of the download, when the server says.
    pub total: Option<u64>,
}

pub fn emit_progress(app: &AppHandle, phase: &'static str, downloaded: u64, total: Option<u64>) {
    let _ = app.emit("update:progress", UpdateProgress { phase, downloaded, total });
}

/// Progress is reported every half megabyte and once at the end, not per chunk.
const PROGRESS_STEP: u64 = 512 * 1024;

fn should_report(reported: u64, downloaded: u64, total: Option<u64>) -> bool {
    downloaded >= reported + PROGRESS_STEP || total.is_some_and(|t| downloaded >= t)
}

/// True when this process runs from a Microsoft Store (MSIX) package. Such a
/// copy is installed and updated by the Store, so the app's own updater stays
/// out of the way. A plain `.exe`/`.msi` install, macOS and Linux return false.
pub fn is_store_package() -> bool {
    static PACKAGED: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *PACKAGED.get_or_init(packaged)
}

#[cfg(windows)]
fn packaged() -> bool {
    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentPackageFullName(len: *mut u32, name: *mut u16) -> i32;
    }
    // A packaged process answers the size query with ERROR_INSUFFICIENT_BUFFER
    // (or ERROR_SUCCESS); APPMODEL_ERROR_NO_PACKAGE (15700) or any other code
    // counts as a plain install, which keeps the own updater on.
    const ERROR_SUCCESS: i32 = 0;
    const ERROR_INSUFFICIENT_BUFFER: i32 = 122;
    let mut len: u32 = 0;
    // SAFETY: a zero length with a null buffer only asks for the size; the
    // call writes nothing but `len`.
    let rc = unsafe { GetCurrentPackageFullName(&mut len, std::ptr::null_mut()) };
    rc == ERROR_INSUFFICIENT_BUFFER || rc == ERROR_SUCCESS
}

#[cfg(not(windows))]
fn packaged() -> bool {
    false
}

pub async fn check(app: &AppHandle, offline: bool) -> UpdateCheck {
    let current = app.package_info().version.to_string();
    let mut out = UpdateCheck { current_version: current, ..Default::default() };
    if crate::update::is_store_package() {
        out.store_managed = true;
        return out;
    }
    if offline {
        out.skipped_offline = true;
        return out;
    }

    // The updater manifest is the only source. tauri-plugin-updater fetches
    // `latest.json` from codescry-downloads and compares versions; the check
    // downloads nothing else. A release whose draft was never published is
    // simply absent — nothing reaches the download host until it is — and the
    // check reports "no update" rather than an error.
    //
    // There is deliberately no GitHub Releases fallback. The repo is private and
    // stays private (docs/DEPLOYMENT.md -> "Public site + download host"), so an
    // unauthenticated read of /repos/<repo>/releases/latest returns 404 for every
    // real user: it could only ever spend a request, and the user's IP, on a call
    // that cannot succeed.
    match manifest(app).await {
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
async fn manifest(app: &AppHandle) -> Result<Option<(String, Option<String>)>, String> {
    use tauri_plugin_updater::UpdaterExt;
    let updater = app
        .updater_builder()
        .timeout(CHECK_TIMEOUT)
        .build()
        .map_err(|e| e.to_string())?;
    match updater.check().await {
        // NOTE: `check()` only reads the manifest — nothing is downloaded here.
        Ok(Some(update)) => Ok(Some((update.version.clone(), update.body.clone()))),
        Ok(None) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(not(desktop))]
async fn manifest(_app: &AppHandle) -> Result<Option<(String, Option<String>)>, String> {
    Err("updater is desktop-only".into())
}

#[cfg(desktop)]
const CHECK_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(10);

/// Upper bound for the whole download, body included. The installers are a few
/// tens of MB: generous enough for a slow line, but a stalled one does not hold
/// the (locked) progress dialog forever.
#[cfg(desktop)]
const DOWNLOAD_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(2 * 60 * 60);

/// An update that was downloaded and passed its signature check, ready to install.
#[cfg(desktop)]
pub struct Downloaded {
    update: tauri_plugin_updater::Update,
    bytes: Vec<u8>,
}

/// Fetch the update for this platform and verify it. Only ever called after the
/// user clicked "Install update" (`commands::install_update`).
///
/// The updater verifies the downloaded bytes against `plugins.updater.pubkey`
/// before it returns them, so an installer that was swapped or altered on the
/// way is rejected here and never run.
#[cfg(desktop)]
pub async fn download(app: &AppHandle) -> Result<Downloaded, String> {
    use tauri_plugin_updater::UpdaterExt;
    // The builder's timeout also bounds the download, so the quick manifest read
    // gets its own, shorter one.
    let updater = app
        .updater_builder()
        .timeout(DOWNLOAD_TIMEOUT)
        .build()
        .map_err(|e| e.to_string())?;
    let update = tokio::time::timeout(CHECK_TIMEOUT, updater.check())
        .await
        .map_err(|_| {
            tr(
                "the update server did not answer in time",
                "Der Update-Server hat nicht rechtzeitig geantwortet",
            )
            .to_string()
        })?
        .map_err(|e| e.to_string())?
        .ok_or_else(|| tr("no update is available", "Es gibt kein Update").to_string())?;
    if !is_trusted_download(update.download_url.as_str()) {
        return Err(tr(
            "the update points outside the Codescry download repository — not downloading it",
            "Das Update zeigt auf eine Adresse ausserhalb des Download-Repositorys von Codescry — es wird nicht heruntergeladen",
        )
        .into());
    }

    emit_progress(app, "downloading", 0, None);
    let progress_app = app.clone();
    let mut downloaded: u64 = 0;
    let mut reported: u64 = 0;
    let bytes = update
        .download(
            move |chunk, total| {
                downloaded += chunk as u64;
                if should_report(reported, downloaded, total) {
                    reported = downloaded;
                    emit_progress(&progress_app, "downloading", downloaded, total);
                }
            },
            || {},
        )
        .await
        .map_err(|e| e.to_string())?;
    Ok(Downloaded { update, bytes })
}

#[cfg(desktop)]
impl Downloaded {
    /// Install the verified update. On Windows the installer is started in
    /// passive mode and this process exits inside the call — the installer
    /// relaunches the app — so a successful install never returns there. On
    /// macOS and Linux the bundle is replaced in place and the caller restarts.
    pub fn install(self) -> Result<(), String> {
        self.update.install(self.bytes).map_err(|e| e.to_string())
    }
}

#[cfg(not(desktop))]
pub struct Downloaded;

#[cfg(not(desktop))]
pub async fn download(_app: &AppHandle) -> Result<Downloaded, String> {
    Err("updater is desktop-only".into())
}

#[cfg(not(desktop))]
impl Downloaded {
    pub fn install(self) -> Result<(), String> {
        Err("updater is desktop-only".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // cargo test runs as a plain process, never from a Store package, so the
    // own updater stays on.
    #[test]
    fn a_plain_process_is_not_a_store_package() {
        assert!(!is_store_package());
    }

    // "Is this version newer" is not decided here — the manifest says so — and
    // `version_gap` is covered in `registry`, where it lives.
    #[test]
    fn only_release_urls_are_openable() {
        assert!(is_release_url(DOWNLOAD_PAGE));
        assert!(!is_release_url("https://evil.example/releases"));
        assert!(!is_release_url("https://github.com/makr07-sec/codescry/releases/tag/v1"));
        // A prefix match would let an attacker register a lookalike path; the
        // check is deliberately an exact comparison.
        assert!(!is_release_url("https://www.codescry.app/#getsomething-else"));
    }

    #[test]
    fn updates_download_only_from_the_download_repository() {
        assert!(is_trusted_download(
            "https://github.com/makr07-sec/codescry-downloads/releases/download/v1.6.0/Codescry-windows-x64-setup.exe"
        ));
        // Another host, another repository, a lookalike repository name, and the
        // download repository used as a user-info prefix of another host.
        assert!(!is_trusted_download("https://evil.example/Codescry-windows-x64-setup.exe"));
        assert!(!is_trusted_download(
            "https://github.com/makr07-sec/codescry/releases/download/v1.6.0/setup.exe"
        ));
        assert!(!is_trusted_download(
            "https://github.com/makr07-sec/codescry-downloads-evil/releases/download/v1/setup.exe"
        ));
        assert!(!is_trusted_download(
            "https://github.com.evil.example/makr07-sec/codescry-downloads/releases/download/v1/setup.exe"
        ));
        assert!(!is_trusted_download(
            "http://github.com/makr07-sec/codescry-downloads/releases/download/v1/setup.exe"
        ));
    }

    #[test]
    fn the_manual_download_link_in_the_ui_is_the_one_the_app_may_open() {
        // The failure dialog's "Download manually" passes this string to
        // `open_release_page`; if the two drift apart, the fallback breaks.
        let strings = include_str!("../../frontend/src/i18n/en.ts");
        assert!(strings.contains(&format!("downloadPage: \"{DOWNLOAD_PAGE}\"")));
    }

    #[test]
    fn the_msi_closes_the_app_by_its_real_image_name() {
        // installer/close-app.wxs names the executable literally (WiX fragments see no
        // Tauri variables). Without a mainBinaryName override the executable is the Cargo
        // package name; a rename would silently turn the close into a no-op.
        let fragment = include_str!("../installer/close-app.wxs");
        let name = env!("CARGO_PKG_NAME");
        for needle in [
            format!("Get-Process {name} "),
            format!("'[INSTALLDIR]{name}.exe'"),
        ] {
            assert!(fragment.contains(&needle), "close-app.wxs must contain {needle}");
        }
        assert!(fragment.contains("<ComponentGroup Id=\"CloseRunningApp\" />"));

        let conf: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert!(conf.get("mainBinaryName").is_none());
        let wix = &conf["bundle"]["windows"]["wix"];
        assert!(wix["fragmentPaths"]
            .as_array()
            .unwrap()
            .contains(&"installer/close-app.wxs".into()));
        assert!(wix["componentGroupRefs"]
            .as_array()
            .unwrap()
            .contains(&"CloseRunningApp".into()));
    }

    #[test]
    fn progress_is_reported_in_steps_and_at_the_end() {
        // Small chunks below the step stay quiet …
        assert!(!should_report(0, 16 * 1024, Some(10 * 1024 * 1024)));
        // … a full step reports …
        assert!(should_report(0, PROGRESS_STEP, Some(10 * 1024 * 1024)));
        assert!(!should_report(PROGRESS_STEP, PROGRESS_STEP + 1, None));
        // … and so does the last byte, however small the final chunk was.
        assert!(should_report(900, 1000, Some(1000)));
    }
}
