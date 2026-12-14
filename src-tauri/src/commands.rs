//! Tauri command surface — mirrors the conceptual operation surface (spec §8).

use crate::i18n::{self, tr, trf};
use crate::model::Engine;
use crate::paths;
use crate::scan::{ScanState, CANCEL_HARD, CANCEL_NONE, CANCEL_SOFT};
use crate::store;
use crate::types::*;
use crate::{detect, export, ideas, logs, scan, update};
use rusqlite::Connection;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_dialog::{DialogExt, FilePath};
use tauri_plugin_opener::OpenerExt;

pub struct AppState {
    pub db: Arc<Mutex<Connection>>,
    pub scan: Arc<ScanState>,
    pub data_dir: PathBuf,
    /// An update is being downloaded or installed; a second click must not
    /// start another one.
    pub updating: AtomicBool,
}

type Cmd<T> = Result<T, String>;

fn db_err(e: rusqlite::Error) -> String {
    trf!("storage error: {e}", "Speicherfehler: {e}")
}

fn file_path_to_string(fp: FilePath) -> String {
    match fp {
        FilePath::Path(p) => p.to_string_lossy().to_string(),
        // `Url::path()` is still percent-encoded and keeps the leading slash
        // before a Windows drive letter, so a folder with a space in its name
        // would come back as `/C:/My%20Code` and fail to open. `to_file_path`
        // decodes it properly; fall back only if this is not a `file:` URL.
        FilePath::Url(u) => match u.to_file_path() {
            Ok(p) => p.to_string_lossy().to_string(),
            Err(_) => u.path().to_string(),
        },
    }
}

// ---------- language ----------

/// The webview's language, so errors, logs, findings and exports match it. Not
/// async on purpose: it takes effect before any command sent after it.
#[tauri::command]
pub fn set_language(lang: String) {
    i18n::set(&lang);
}

// ---------- bootstrap & settings ----------

#[derive(Serialize)]
pub struct Bootstrap {
    pub settings: AppSettings,
    pub root: Option<RootInfo>,
    pub project_count: i64,
}

#[tauri::command]
pub async fn get_bootstrap(state: State<'_, AppState>) -> Cmd<Bootstrap> {
    let conn = state.db.lock().expect("db lock");
    let settings = store::get_settings(&conn);
    let root = store::get_root(&conn);
    let project_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM project", [], |r| r.get(0))
        .map_err(db_err)?;
    Ok(Bootstrap { settings, root, project_count })
}

#[tauri::command]
pub async fn get_settings(state: State<'_, AppState>) -> Cmd<AppSettings> {
    let conn = state.db.lock().expect("db lock");
    Ok(store::get_settings(&conn))
}

#[tauri::command]
pub async fn update_settings(state: State<'_, AppState>, settings: AppSettings) -> Cmd<AppSettings> {
    let conn = state.db.lock().expect("db lock");
    store::save_settings(&conn, &settings).map_err(db_err)?;
    Ok(settings)
}

#[tauri::command]
pub async fn set_offline_mode(state: State<'_, AppState>, offline: bool) -> Cmd<AppSettings> {
    let conn = state.db.lock().expect("db lock");
    let mut s = store::get_settings(&conn);
    s.offline_mode = offline;
    store::save_settings(&conn, &s).map_err(db_err)?;
    Ok(s)
}

// ---------- folder & detection ----------

#[tauri::command]
pub async fn pick_folder(app: AppHandle) -> Cmd<Option<String>> {
    let folder = tauri::async_runtime::spawn_blocking(move || {
        app.dialog().file().blocking_pick_folder()
    })
    .await
    .map_err(|e| e.to_string())?;
    Ok(folder.map(file_path_to_string))
}

#[derive(Serialize)]
pub struct DetectionResult {
    pub root: RootInfo,
    pub projects: Vec<detect::DetectedProject>,
}

#[tauri::command]
pub async fn set_root(state: State<'_, AppState>, path: String, depth: i64) -> Cmd<DetectionResult> {
    // The path arrives over IPC as a plain string. Reject the obviously bad
    // shapes first for a clear message, then resolve it: everything downstream
    // treats the stored root as the boundary for reads, so it has to be a real,
    // canonical, absolute directory rather than whatever was passed in.
    if paths::is_suspicious(&path) {
        return Err(tr(
            "that is not a valid folder path — choose a folder",
            "Das ist kein gültiger Ordnerpfad — wähle einen Ordner",
        )
        .into());
    }
    let dir = paths::canonical(Path::new(&path))
        .map_err(|_| unreadable_folder())?;
    if !dir.is_dir() {
        return Err(unreadable_folder());
    }
    let detected = detect::detect_projects(&dir, depth)
        .map_err(|e| trf!("couldn't read that folder: {e}", "Der Ordner liess sich nicht lesen: {e}"))?;
    // Store the canonical form so re-pointing the root compares like with like
    // (store::set_root matches on the string, and a differently-spelled path to
    // the same folder would otherwise wipe the portfolio).
    let path = paths::display(&dir);
    let conn = state.db.lock().expect("db lock");
    let root_id = store::set_root(&conn, &path, depth).map_err(db_err)?;
    store::sync_detected(&conn, root_id, &detected).map_err(db_err)?;
    let root = store::get_root(&conn)
        .ok_or_else(|| tr("root missing after save", "Der Ordner fehlt nach dem Speichern"))?;
    Ok(DetectionResult { root, projects: detected })
}

fn unreadable_folder() -> String {
    tr(
        "folder is not readable — choose another folder",
        "Der Ordner ist nicht lesbar — wähle einen anderen",
    )
    .into()
}

fn project_not_found() -> String {
    tr("project not found", "Projekt nicht gefunden").into()
}

fn unreadable_image() -> String {
    tr(
        "couldn't read that image — try PNG/JPG",
        "Das Bild liess sich nicht lesen — nimm PNG oder JPG",
    )
    .into()
}

fn scan_running() -> String {
    tr("a scan is running — cancel it first", "Ein Scan läuft — brich ihn zuerst ab").into()
}

#[tauri::command]
pub async fn redetect(state: State<'_, AppState>) -> Cmd<DetectionResult> {
    let (path, depth) = {
        let conn = state.db.lock().expect("db lock");
        let root = store::get_root(&conn)
            .ok_or_else(|| tr("no projects folder configured", "Kein Projektordner eingerichtet"))?;
        (root.abs_path, root.scan_depth)
    };
    set_root(state, path, depth).await
}

// ---------- reading data ----------

#[tauri::command]
pub async fn get_dashboard(state: State<'_, AppState>) -> Cmd<DashboardData> {
    let conn = state.db.lock().expect("db lock");
    store::dashboard(&conn).map_err(db_err)
}

#[tauri::command]
pub async fn get_projects(state: State<'_, AppState>) -> Cmd<Vec<Project>> {
    let conn = state.db.lock().expect("db lock");
    store::list_projects(&conn).map_err(db_err)
}

#[tauri::command]
pub async fn get_report(state: State<'_, AppState>, project_id: i64) -> Cmd<ProjectReport> {
    let conn = state.db.lock().expect("db lock");
    store::get_report(&conn, project_id)
        .map_err(db_err)?
        .ok_or_else(project_not_found)
}

#[tauri::command]
pub async fn get_portfolio(state: State<'_, AppState>) -> Cmd<PortfolioReport> {
    let conn = state.db.lock().expect("db lock");
    store::portfolio(&conn).map_err(db_err)
}

#[tauri::command]
pub async fn get_priority_list(
    state: State<'_, AppState>,
    filter_axis: Option<String>,
) -> Cmd<Vec<PriorityItem>> {
    let conn = state.db.lock().expect("db lock");
    store::priority_list(&conn, filter_axis.as_deref()).map_err(db_err)
}

// ---------- findings ----------

#[tauri::command]
pub async fn resolve_finding(state: State<'_, AppState>, finding_id: i64) -> Cmd<()> {
    let conn = state.db.lock().expect("db lock");
    store::set_finding_state(&conn, finding_id, "resolved", None).map_err(db_err)
}

#[tauri::command]
pub async fn snooze_finding(state: State<'_, AppState>, finding_id: i64, until: i64) -> Cmd<()> {
    let conn = state.db.lock().expect("db lock");
    store::set_finding_state(&conn, finding_id, "snoozed", Some(until)).map_err(db_err)
}

#[tauri::command]
pub async fn reopen_finding(state: State<'_, AppState>, finding_id: i64) -> Cmd<()> {
    let conn = state.db.lock().expect("db lock");
    store::set_finding_state(&conn, finding_id, "open", None).map_err(db_err)
}

// ---------- model management ----------

fn engine_of(state: &State<'_, AppState>) -> Engine {
    let conn = state.db.lock().expect("db lock");
    let settings = store::get_settings(&conn);
    Engine::new(&settings.engine_url)
}

#[tauri::command]
pub async fn model_status(state: State<'_, AppState>) -> Cmd<ModelStatus> {
    let (engine, model) = {
        let conn = state.db.lock().expect("db lock");
        let s = store::get_settings(&conn);
        (Engine::new(&s.engine_url), s.model)
    };
    Ok(engine.status(&model).await)
}

#[tauri::command]
pub async fn list_models(state: State<'_, AppState>) -> Cmd<Vec<ModelInfo>> {
    let engine = engine_of(&state);
    let installed = engine.installed_models().await.unwrap_or_default();
    let mut catalog = crate::model::catalog();
    for m in &mut catalog {
        if let Some((_, size)) = installed
            .iter()
            .find(|(n, _)| n == &m.name || n == &format!("{}:latest", m.name))
        {
            m.installed = true;
            m.size_bytes = Some(*size);
        }
    }
    // Anything else the user already pulled shows up too.
    for (name, size) in installed {
        let base = name.trim_end_matches(":latest");
        if !catalog.iter().any(|m| m.name == name || m.name == base) {
            catalog.push(ModelInfo {
                name: base.to_string(),
                size_bytes: Some(size),
                installed: true,
                vision: false,
                description: tr("Installed locally", "Lokal installiert").into(),
                ram_gb: 8,
            });
        }
    }
    Ok(catalog)
}

#[tauri::command]
pub async fn pull_model(app: AppHandle, state: State<'_, AppState>, model: String) -> Cmd<()> {
    let engine = engine_of(&state);
    tauri::async_runtime::spawn(async move {
        // Engine::pull emits its own terminal frame on every failure path —
        // including an interrupted or unverified download — so by the time this
        // returns the UI already has the error and the model stays not-ready.
        let _ = engine
            .pull(&model, |progress| {
                let _ = app.emit("model:pull", &progress);
            })
            .await;
    });
    Ok(())
}

#[tauri::command]
pub async fn delete_model(state: State<'_, AppState>, model: String) -> Cmd<()> {
    let engine = engine_of(&state);
    engine.delete(&model).await
}

#[tauri::command]
pub async fn test_model(state: State<'_, AppState>) -> Cmd<String> {
    let (engine, model) = {
        let conn = state.db.lock().expect("db lock");
        let s = store::get_settings(&conn);
        (Engine::new(&s.engine_url), s.model)
    };
    engine.test(&model).await
}

// ---------- scanning ----------

#[tauri::command]
pub async fn start_run(
    app: AppHandle,
    state: State<'_, AppState>,
    project_ids: Vec<i64>,
    axes: Vec<String>,
) -> Cmd<()> {
    scan::start_run(
        app,
        state.db.clone(),
        state.scan.clone(),
        state.data_dir.clone(),
        scan::RunRequest { project_ids, axes },
    )
    .await
}

#[tauri::command]
pub async fn pause_run(app: AppHandle, state: State<'_, AppState>, paused: bool) -> Cmd<RunStatus> {
    // Nothing to pause outside a run, and a stray flag would pause the next one.
    // Say so instead of pretending: the run may have just ended.
    if !state.scan.active.load(Ordering::SeqCst) {
        return Err(tr("no scan is running", "Es läuft kein Scan").into());
    }
    state.scan.set_paused(paused);
    // Push the new state now: the loop would only report it at its next step.
    scan::emit_status(&app, &state.scan);
    let st = state.scan.status.lock().expect("status lock");
    Ok(st.clone())
}

#[tauri::command]
pub async fn cancel_run(state: State<'_, AppState>, mode: String) -> Cmd<()> {
    let level = if mode == "hard" { CANCEL_HARD } else { CANCEL_SOFT };
    state.scan.cancel.store(level, Ordering::SeqCst);
    // A paused run could never act on a cancel otherwise.
    state.scan.set_paused(false);
    Ok(())
}

#[tauri::command]
pub async fn skip_axes(state: State<'_, AppState>, project_id: i64) -> Cmd<()> {
    state.scan.skip_axes_for.store(project_id, Ordering::SeqCst);
    // Wake the run loop: an axis in flight is dropped right away.
    state.scan.interrupt.notify_waiters();
    Ok(())
}

#[tauri::command]
pub async fn skip_project(state: State<'_, AppState>, project_id: i64) -> Cmd<()> {
    state
        .scan
        .skip_projects
        .lock()
        .expect("skip lock")
        .insert(project_id);
    state.scan.interrupt.notify_waiters();
    Ok(())
}

#[tauri::command]
pub async fn get_run_status(state: State<'_, AppState>) -> Cmd<RunStatus> {
    let st = state.scan.status.lock().expect("status lock");
    let mut status = st.clone();
    status.active = state.scan.active.load(Ordering::SeqCst);
    Ok(status)
}

// ---------- screenshots (UI axis) ----------

/// Is `src` (already canonical) somewhere this command may read from without a
/// file-picker confirmation? Only the projects root and the results store.
fn screenshot_source_allowed(state: &State<'_, AppState>, src: &Path) -> bool {
    if let Ok(results) = paths::canonical(&state.data_dir) {
        if paths::is_within(&results, src) {
            return true;
        }
    }
    let root = {
        let conn = state.db.lock().expect("db lock");
        store::get_root(&conn)
    };
    match root.and_then(|r| paths::canonical(Path::new(&r.abs_path)).ok()) {
        Some(root) => paths::is_within(&root, src),
        None => false,
    }
}

#[tauri::command]
pub async fn attach_screenshot(
    app: AppHandle,
    state: State<'_, AppState>,
    project_id: i64,
    path: Option<String>,
) -> Cmd<Option<String>> {
    // A file the user picked in the native dialog is theirs to pick, wherever it
    // lives. A path handed straight to the command is not consented to, so it is
    // held to the same boundary as everything else the app reads: inside the
    // projects root, or already inside the results store.
    let (source, picked_by_user) = match path {
        Some(p) => (p, false),
        None => {
            let picked = tauri::async_runtime::spawn_blocking(move || {
                app.dialog()
                    .file()
                    .add_filter(tr("Images", "Bilder"), &["png", "jpg", "jpeg", "webp"])
                    .blocking_pick_file()
            })
            .await
            .map_err(|e| e.to_string())?;
            match picked {
                Some(fp) => (file_path_to_string(fp), true),
                None => return Ok(None),
            }
        }
    };
    let src = paths::canonical(Path::new(&source))
        .map_err(|_| unreadable_image())?;
    if !src.is_file() {
        return Err(unreadable_image());
    }
    if !picked_by_user && !screenshot_source_allowed(&state, &src) {
        return Err(tr(
            "that image is outside your projects folder — attach it with the file picker",
            "Das Bild liegt ausserhalb deines Projektordners — häng es über die Dateiauswahl an",
        )
        .into());
    }
    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("png")
        .to_lowercase();
    if !["png", "jpg", "jpeg", "webp"].contains(&ext.as_str()) {
        return Err(unreadable_image());
    }
    // Copy into the local results store — self-contained results (Decision 5).
    let shots = state.data_dir.join("screenshots");
    std::fs::create_dir_all(&shots).map_err(|e| e.to_string())?;
    let shots = paths::canonical(&shots).map_err(|e| e.to_string())?;
    // `project_id` is an i64 and `ext` comes off a fixed allowlist, so the name
    // cannot carry separators — assert the boundary anyway, since this is the
    // one place the app writes outside the database.
    let dest = shots.join(format!("{project_id}-{}.{ext}", now_epoch()));
    if dest.parent() != Some(shots.as_path()) {
        return Err(tr(
            "couldn't save the image into the results folder",
            "Das Bild liess sich nicht im Ergebnisordner speichern",
        )
        .into());
    }
    std::fs::copy(&src, &dest)
        .map_err(|e| trf!("couldn't copy the image: {e}", "Das Bild liess sich nicht kopieren: {e}"))?;
    let dest_str = paths::canonical_display(&dest).unwrap_or_else(|_| paths::display(&dest));
    let conn = state.db.lock().expect("db lock");
    store::save_screenshot(&conn, project_id, &dest_str, None).map_err(db_err)?;
    Ok(Some(dest_str))
}

// ---------- history ----------

#[tauri::command]
pub async fn get_history(state: State<'_, AppState>, project_id: i64) -> Cmd<Vec<ScanRow>> {
    let conn = state.db.lock().expect("db lock");
    store::history(&conn, project_id).map_err(db_err)
}

#[tauri::command]
pub async fn diff_scans(
    state: State<'_, AppState>,
    project_id: i64,
    scan_a: i64,
    scan_b: i64,
) -> Cmd<ScanDiff> {
    let conn = state.db.lock().expect("db lock");
    store::diff_scans(&conn, project_id, scan_a, scan_b).map_err(db_err)
}

// ---------- profile & ideas ----------

#[tauri::command]
pub async fn get_profile(state: State<'_, AppState>) -> Cmd<Profile> {
    let conn = state.db.lock().expect("db lock");
    Ok(store::get_profile(&conn))
}

#[tauri::command]
pub async fn save_profile(state: State<'_, AppState>, profile: Profile) -> Cmd<Profile> {
    let mut p = profile;
    p.updated_at = now_epoch();
    // Completeness: six steps, weighted equally.
    let steps = [
        !p.skills.is_empty(),
        !p.interests.is_empty(),
        !p.tools_hardware.is_empty(),
        !p.goals.is_empty() || !p.goals_freeform.is_empty(),
        p.time_per_week > 0,
        !p.domains.is_empty(),
    ];
    p.completeness = (steps.iter().filter(|x| **x).count() as i64) * 100 / 6;
    let conn = state.db.lock().expect("db lock");
    store::save_profile(&conn, &p).map_err(db_err)?;
    Ok(p)
}

#[tauri::command]
pub async fn generate_ideas(state: State<'_, AppState>, keep_favorites: bool) -> Cmd<Vec<Idea>> {
    let (engine, model, profile) = {
        let conn = state.db.lock().expect("db lock");
        let s = store::get_settings(&conn);
        (Engine::new(&s.engine_url), s.model, store::get_profile(&conn))
    };
    if profile.skills.is_empty() || profile.domains.is_empty() {
        return Err(tr(
            "profile needs at least your skills and one domain",
            "Das Profil braucht mindestens dein Können und ein Thema",
        )
        .into());
    }
    let generated = ideas::generate(&engine, &model, &profile, 9).await?;
    if !keep_favorites {
        let conn = state.db.lock().expect("db lock");
        conn.execute("DELETE FROM favorite_idea", [])
            .map_err(db_err)?;
    }
    Ok(generated)
}

#[tauri::command]
pub async fn regenerate_idea(
    state: State<'_, AppState>,
    idea: Idea,
    existing_titles: Vec<String>,
) -> Cmd<Idea> {
    let (engine, model, profile) = {
        let conn = state.db.lock().expect("db lock");
        let s = store::get_settings(&conn);
        (Engine::new(&s.engine_url), s.model, store::get_profile(&conn))
    };
    ideas::regenerate_one(&engine, &model, &profile, &idea, &existing_titles).await
}

#[tauri::command]
pub async fn favorite_idea(state: State<'_, AppState>, idea: Idea, favorite: bool) -> Cmd<()> {
    let conn = state.db.lock().expect("db lock");
    store::set_favorite(&conn, &idea, favorite).map_err(db_err)
}

#[tauri::command]
pub async fn get_favorites(state: State<'_, AppState>) -> Cmd<Vec<Idea>> {
    let conn = state.db.lock().expect("db lock");
    store::favorites(&conn).map_err(db_err)
}

// ---------- export & data ----------

/// Write `contents` wherever the user points the save dialog.
///
/// The destination is the user's explicit choice and is deliberately not
/// confined to any directory — that is what "export" means here. What *is*
/// constrained is `suggested`, which is built from a project name read off disk
/// and must stay a single filename rather than becoming a path.
async fn save_text(app: AppHandle, suggested: String, contents: String) -> Cmd<Option<String>> {
    let suggested = paths::safe_file_name(&suggested, "codescry-export.md");
    let ext = suggested.rsplit('.').next().unwrap_or("md").to_string();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_file_name(&suggested)
            .add_filter(ext.to_uppercase(), &[ext.as_str()])
            .blocking_save_file()
    })
    .await
    .map_err(|e| e.to_string())?;
    match picked {
        None => Ok(None),
        Some(fp) => {
            let path = file_path_to_string(fp);
            std::fs::write(&path, contents)
                .map_err(|e| trf!("couldn't write file: {e}", "Die Datei liess sich nicht schreiben: {e}"))?;
            Ok(Some(path))
        }
    }
}

#[tauri::command]
pub async fn export_report(
    app: AppHandle,
    state: State<'_, AppState>,
    project_id: i64,
    format: String,
) -> Cmd<Option<String>> {
    let report = {
        let conn = state.db.lock().expect("db lock");
        store::get_report(&conn, project_id)
            .map_err(db_err)?
            .ok_or_else(project_not_found)?
    };
    let name = report.project.name.clone();
    let (file, contents) = if format == "json" {
        (
            format!("codescry-{name}.json"),
            serde_json::to_string_pretty(&report).map_err(|e| e.to_string())?,
        )
    } else {
        (format!("codescry-{name}.md"), export::report_markdown(&report))
    };
    save_text(app, file, contents).await
}

#[tauri::command]
pub async fn export_priority_list(
    app: AppHandle,
    state: State<'_, AppState>,
    format: String,
) -> Cmd<Option<String>> {
    let items = {
        let conn = state.db.lock().expect("db lock");
        store::priority_list(&conn, None).map_err(db_err)?
    };
    let (file, contents) = if format == "json" {
        (
            "codescry-priorities.json".to_string(),
            serde_json::to_string_pretty(&items).map_err(|e| e.to_string())?,
        )
    } else {
        ("codescry-priorities.md".to_string(), export::priority_markdown(&items))
    };
    save_text(app, file, contents).await
}

#[tauri::command]
pub async fn export_all_data(app: AppHandle, state: State<'_, AppState>) -> Cmd<Option<String>> {
    let dump = {
        let conn = state.db.lock().expect("db lock");
        let projects = store::list_projects(&conn).map_err(db_err)?;
        let mut reports = Vec::new();
        for p in &projects {
            if let Some(r) = store::get_report(&conn, p.id).map_err(db_err)? {
                reports.push(r);
            }
        }
        serde_json::json!({
            "exported_at": now_epoch(),
            "settings": store::get_settings(&conn),
            "root": store::get_root(&conn),
            "reports": reports,
            "profile": store::get_profile(&conn),
            "favorite_ideas": store::favorites(&conn).map_err(db_err)?,
        })
    };
    save_text(
        app,
        "codescry-export.json".into(),
        serde_json::to_string_pretty(&dump).map_err(|e| e.to_string())?,
    )
    .await
}

#[tauri::command]
pub async fn clear_results(state: State<'_, AppState>) -> Cmd<()> {
    if state.scan.active.load(Ordering::SeqCst) {
        return Err(scan_running());
    }
    state.scan.cancel.store(CANCEL_NONE, Ordering::SeqCst);
    let conn = state.db.lock().expect("db lock");
    store::clear_results(&conn).map_err(db_err)
}

/// Full local wipe: the whole store, plus the copied-in screenshots and the
/// crash log — not just results. Leaves the app in first-run state and returns
/// the freshly seeded defaults so the UI can adopt them without a relaunch
/// (PRIVACY.md).
#[tauri::command]
pub async fn reset_all_data(state: State<'_, AppState>) -> Cmd<AppSettings> {
    if state.scan.active.load(Ordering::SeqCst) {
        return Err(scan_running());
    }
    state.scan.cancel.store(CANCEL_NONE, Ordering::SeqCst);
    // The whole on-disk footprint, not just the database: attached screenshots
    // and the local crash log (logs.rs) sit beside it in the same directory.
    for dir in [state.data_dir.join("screenshots"), logs::dir(&state.data_dir)] {
        if dir.is_dir() {
            std::fs::remove_dir_all(&dir)
                .map_err(|e| {
                    trf!("couldn't delete {}: {e}", "{} liess sich nicht löschen: {e}", dir.display())
                })?;
        }
    }
    let conn = state.db.lock().expect("db lock");
    store::reset_all(&conn).map_err(db_err)?;
    // Re-seed the settings row the same way main.rs does at startup, so the
    // results path stays visible in Settings after the wipe.
    let settings = AppSettings {
        results_path: state.data_dir.to_string_lossy().to_string(),
        ..AppSettings::default()
    };
    store::save_settings(&conn, &settings).map_err(db_err)?;
    Ok(settings)
}

#[tauri::command]
pub async fn get_data_dir(state: State<'_, AppState>) -> Cmd<String> {
    Ok(state.data_dir.to_string_lossy().to_string())
}

// ---------- crash log ----------

/// Records an uncaught frontend error (error boundary or a stray `window`
/// error/rejection) in the local rotating log. Local file only — nothing here
/// is ever sent anywhere (features.md §9, PRIVACY.md).
#[tauri::command]
pub async fn log_client_error(state: State<'_, AppState>, error: logs::ClientError) -> Cmd<()> {
    logs::append(&state.data_dir, &error).map_err(|e| {
        trf!("couldn't write the log file: {e}", "Die Protokolldatei liess sich nicht schreiben: {e}")
    })
}

/// Opens the log folder in the OS file manager. The path is derived from the
/// app-data dir, never taken from the webview, so this can only ever open that
/// one folder.
#[tauri::command]
pub async fn reveal_logs(app: AppHandle, state: State<'_, AppState>) -> Cmd<()> {
    // Created up front so the button works on a machine that never crashed.
    let dir = logs::ensure_dir(&state.data_dir)
        .map_err(|e| {
            trf!("couldn't create the log folder: {e}", "Der Protokollordner liess sich nicht anlegen: {e}")
        })?;
    app.opener()
        .open_path(dir.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| {
            trf!("couldn't open the log folder: {e}", "Der Protokollordner liess sich nicht öffnen: {e}")
        })
}

#[tauri::command]
pub async fn get_logs_dir(state: State<'_, AppState>) -> Cmd<String> {
    Ok(logs::dir(&state.data_dir).to_string_lossy().to_string())
}

// ---------- updates ----------

/// The check (features.md §13): reports the latest published release and
/// downloads nothing. Returns `skipped_offline` instead of touching the network
/// when offline mode is on.
#[tauri::command]
pub async fn check_for_update(app: AppHandle, state: State<'_, AppState>) -> Cmd<update::UpdateCheck> {
    let offline = {
        let conn = state.db.lock().expect("db lock");
        store::get_settings(&conn).offline_mode
    };
    Ok(update::check(&app, offline).await)
}

/// Download the update, install it and restart — only ever called from the
/// "Install update" button, never on the app's own initiative, and refused in
/// offline mode (features.md §13).
///
/// A run in flight is paused first and what it still had to do is written to
/// the store, so the next launch can offer it again (`get_update_resume`). On
/// success this never returns: Windows exits inside the install (the passive
/// installer relaunches the app), macOS and Linux restart here.
#[tauri::command]
pub async fn install_update(app: AppHandle, state: State<'_, AppState>) -> Cmd<()> {
    let offline = {
        let conn = state.db.lock().expect("db lock");
        store::get_settings(&conn).offline_mode
    };
    if offline {
        return Err(tr(
            "offline mode is on — nothing is downloaded",
            "Der Offline-Modus ist an — es wird nichts heruntergeladen",
        )
        .into());
    }
    if crate::update::is_store_package() {
        return Err(tr(
            "the Microsoft Store installs updates for this copy",
            "Für diese Kopie installiert der Microsoft Store die Updates",
        )
        .into());
    }
    if state.updating.swap(true, Ordering::SeqCst) {
        return Err(tr("an update is already being installed", "Ein Update wird bereits installiert").into());
    }
    let result = run_update(&app, &state).await;
    state.updating.store(false, Ordering::SeqCst);
    result
}

async fn run_update(app: &AppHandle, state: &AppState) -> Cmd<()> {
    // Pause first, then note what is left: a paused run cannot move on, so the
    // note stays true for as long as the download takes.
    let paused_here =
        state.scan.active.load(Ordering::SeqCst) && !state.scan.paused.load(Ordering::SeqCst);
    if paused_here {
        state.scan.set_paused(true);
        scan::emit_status(app, &state.scan);
    }
    let (project_ids, axes) = state.scan.remaining().unwrap_or_default();
    let had_run = !project_ids.is_empty();
    let pending = PendingRun {
        project_ids,
        axes,
        from_version: app.package_info().version.to_string(),
        saved_at: now_epoch(),
    };
    let saved = {
        let conn = state.db.lock().expect("db lock");
        store::save_pending_run(&conn, &pending).map_err(db_err)
    };
    let downloaded = match saved {
        Ok(()) => update::download(app).await,
        Err(e) => Err(e),
    };
    let downloaded = match downloaded {
        Ok(d) => d,
        Err(e) => {
            // Nothing was installed and the app keeps running: drop the note
            // and let the run carry on where it was.
            {
                let conn = state.db.lock().expect("db lock");
                let _ = store::clear_pending_run(&conn);
            }
            if paused_here {
                state.scan.set_paused(false);
                scan::emit_status(app, &state.scan);
            }
            return Err(e);
        }
    };

    update::emit_progress(app, "installing", 0, None);
    // The app is about to exit. End the run properly instead of leaving its
    // project on "analyzing" — the note above is what brings it back.
    // A loop that has not wound down in time leaves its rows open; the next
    // launch closes them (store::recover_interrupted_runs).
    let _ = state.scan.stop_for_exit().await;
    if let Err(e) = downloaded.install() {
        // The run has ended by now; its note stays so the UI can offer it
        // again right away. With no run there is nothing to keep.
        if !had_run {
            let conn = state.db.lock().expect("db lock");
            let _ = store::clear_pending_run(&conn);
        }
        return Err(e);
    }
    app.restart()
}

/// What the launch after an update has to tell the user.
#[derive(Serialize)]
pub struct UpdateResume {
    /// The running version is not the one that started the update — it went in.
    pub updated: bool,
    pub from_version: String,
    pub current_version: String,
    /// Projects of the interrupted run that still exist.
    pub projects: i64,
}

/// The note `install_update` left behind, if any. Read at launch (and after a
/// failed install); the UI answers with `resume_pending_run` or
/// `discard_pending_run`.
#[tauri::command]
pub async fn get_update_resume(app: AppHandle, state: State<'_, AppState>) -> Cmd<Option<UpdateResume>> {
    // Mid-install the note exists already, but there is nothing to offer yet.
    if state.updating.load(Ordering::SeqCst) {
        return Ok(None);
    }
    let conn = state.db.lock().expect("db lock");
    let Some(pending) = store::get_pending_run(&conn) else {
        return Ok(None);
    };
    let projects = store::existing_project_ids(&conn, &pending.project_ids).map_err(db_err)?.len() as i64;
    let current_version = app.package_info().version.to_string();
    Ok(Some(UpdateResume {
        updated: pending.from_version != current_version,
        from_version: pending.from_version,
        current_version,
        projects,
    }))
}

/// Start the run the update interrupted: the projects it had not finished, on
/// the same axes. The note is dropped once the run has started — if it cannot
/// start (model engine not running yet), it stays and the user can try again.
#[tauri::command]
pub async fn resume_pending_run(app: AppHandle, state: State<'_, AppState>) -> Cmd<()> {
    let (pending, project_ids) = {
        let conn = state.db.lock().expect("db lock");
        let Some(pending) = store::get_pending_run(&conn) else {
            return Err(tr(
                "there is no paused run to continue",
                "Es gibt keinen pausierten Scan zum Fortsetzen",
            )
            .into());
        };
        let ids = store::existing_project_ids(&conn, &pending.project_ids).map_err(db_err)?;
        if ids.is_empty() {
            // An empty list would mean "all projects" to start_run.
            store::clear_pending_run(&conn).map_err(db_err)?;
            return Err(tr(
                "the projects of the paused run are gone — nothing to continue",
                "Die Projekte des pausierten Scans sind weg — es gibt nichts fortzusetzen",
            )
            .into());
        }
        (pending, ids)
    };
    scan::start_run(
        app,
        state.db.clone(),
        state.scan.clone(),
        state.data_dir.clone(),
        scan::RunRequest { project_ids, axes: pending.axes },
    )
    .await?;
    // The run is going now. A note that fails to clear is only offered again
    // on a later launch, which is better than reporting a started run as failed.
    let conn = state.db.lock().expect("db lock");
    let _ = store::clear_pending_run(&conn);
    Ok(())
}

#[tauri::command]
pub async fn discard_pending_run(state: State<'_, AppState>) -> Cmd<()> {
    let conn = state.db.lock().expect("db lock");
    store::clear_pending_run(&conn).map_err(db_err)
}

/// Opens the download page in the system browser — the way to get an update by
/// hand, and the only URL this command will open.
#[tauri::command]
pub async fn open_release_page(app: AppHandle, url: String) -> Cmd<()> {
    if !update::is_release_url(&url) {
        return Err(tr(
            "refusing to open a non-release URL",
            "Diese Adresse wird nicht geöffnet: Sie ist nicht die Download-Seite",
        )
        .into());
    }
    app.opener().open_url(url, None::<&str>).map_err(browser_failed)
}

fn browser_failed(e: impl std::fmt::Display) -> String {
    trf!("couldn't open the browser: {e}", "Der Browser liess sich nicht öffnen: {e}")
}

/// Opens a blank support email in the system mail client. The repository is
/// private, so there is no public issue tracker to point at (TODO §4, decided
/// 2026-09-19). The address is built here, not passed in, and carries no body:
/// no logs, settings, findings or paths are attached — the user writes the whole
/// report themselves.
#[tauri::command]
pub async fn open_feedback_page(app: AppHandle) -> Cmd<()> {
    let url = "mailto:support@codescry.app?subject=Codescry%20feedback".to_string();
    app.opener().open_url(url, None::<&str>).map_err(browser_failed)
}
