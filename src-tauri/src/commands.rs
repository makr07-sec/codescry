//! Tauri command surface — mirrors the conceptual operation surface (spec §8).

use crate::model::Engine;
use crate::scan::{ScanState, CANCEL_HARD, CANCEL_NONE, CANCEL_SOFT};
use crate::store;
use crate::types::*;
use crate::{detect, export, ideas, scan};
use rusqlite::Connection;
use serde::Serialize;
use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_dialog::{DialogExt, FilePath};

pub struct AppState {
    pub db: Arc<Mutex<Connection>>,
    pub scan: Arc<ScanState>,
    pub data_dir: PathBuf,
}

type Cmd<T> = Result<T, String>;

fn db_err(e: rusqlite::Error) -> String {
    format!("storage error: {e}")
}

fn file_path_to_string(fp: FilePath) -> String {
    match fp {
        FilePath::Path(p) => p.to_string_lossy().to_string(),
        FilePath::Url(u) => u.path().to_string(),
    }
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
    let dir = PathBuf::from(&path);
    if !dir.is_dir() {
        return Err("folder is not readable — choose another folder".into());
    }
    let detected = detect::detect_projects(&dir, depth)
        .map_err(|e| format!("couldn't read that folder: {e}"))?;
    let conn = state.db.lock().expect("db lock");
    let root_id = store::set_root(&conn, &path, depth).map_err(db_err)?;
    store::sync_detected(&conn, root_id, &detected).map_err(db_err)?;
    let root = store::get_root(&conn).ok_or("root missing after save")?;
    Ok(DetectionResult { root, projects: detected })
}

#[tauri::command]
pub async fn redetect(state: State<'_, AppState>) -> Cmd<DetectionResult> {
    let (path, depth) = {
        let conn = state.db.lock().expect("db lock");
        let root = store::get_root(&conn).ok_or("no projects folder configured")?;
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
        .ok_or_else(|| "project not found".into())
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
                description: "Installed locally".into(),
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
        let result = engine
            .pull(&model, |progress| {
                let _ = app.emit("model:pull", &progress);
            })
            .await;
        if let Err(e) = result {
            let _ = app.emit(
                "model:pull",
                crate::model::PullProgress {
                    status: "error".into(),
                    total: None,
                    completed: None,
                    done: true,
                    error: Some(e),
                },
            );
        }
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
        scan::RunRequest { project_ids, axes },
    )
    .await
}

#[tauri::command]
pub async fn pause_run(state: State<'_, AppState>, paused: bool) -> Cmd<RunStatus> {
    state.scan.paused.store(paused, Ordering::SeqCst);
    let mut st = state.scan.status.lock().expect("status lock");
    st.paused = paused;
    Ok(st.clone())
}

#[tauri::command]
pub async fn cancel_run(state: State<'_, AppState>, mode: String) -> Cmd<()> {
    let level = if mode == "hard" { CANCEL_HARD } else { CANCEL_SOFT };
    state.scan.cancel.store(level, Ordering::SeqCst);
    state.scan.paused.store(false, Ordering::SeqCst);
    if level == CANCEL_HARD {
        state.scan.cancel_notify.notify_waiters();
    }
    Ok(())
}

#[tauri::command]
pub async fn skip_axes(state: State<'_, AppState>, project_id: i64) -> Cmd<()> {
    state.scan.skip_axes_for.store(project_id, Ordering::SeqCst);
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

#[tauri::command]
pub async fn attach_screenshot(
    app: AppHandle,
    state: State<'_, AppState>,
    project_id: i64,
    path: Option<String>,
) -> Cmd<Option<String>> {
    let source = match path {
        Some(p) => p,
        None => {
            let picked = tauri::async_runtime::spawn_blocking(move || {
                app.dialog()
                    .file()
                    .add_filter("Images", &["png", "jpg", "jpeg", "webp"])
                    .blocking_pick_file()
            })
            .await
            .map_err(|e| e.to_string())?;
            match picked {
                Some(fp) => file_path_to_string(fp),
                None => return Ok(None),
            }
        }
    };
    let src = PathBuf::from(&source);
    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("png")
        .to_lowercase();
    if !["png", "jpg", "jpeg", "webp"].contains(&ext.as_str()) {
        return Err("couldn't read that image — try PNG/JPG".into());
    }
    // Copy into the local results store — self-contained results (Decision 5).
    let shots = state.data_dir.join("screenshots");
    std::fs::create_dir_all(&shots).map_err(|e| e.to_string())?;
    let dest = shots.join(format!("{project_id}-{}.{ext}", now_epoch()));
    std::fs::copy(&src, &dest).map_err(|e| format!("couldn't copy the image: {e}"))?;
    let dest_str = dest.to_string_lossy().to_string();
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
        return Err("profile needs at least your skills and one domain".into());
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

async fn save_text(app: AppHandle, suggested: String, contents: String) -> Cmd<Option<String>> {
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
            std::fs::write(&path, contents).map_err(|e| format!("couldn't write file: {e}"))?;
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
            .ok_or("project not found")?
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
        return Err("a scan is running — cancel it first".into());
    }
    state.scan.cancel.store(CANCEL_NONE, Ordering::SeqCst);
    let conn = state.db.lock().expect("db lock");
    store::clear_results(&conn).map_err(db_err)
}

#[tauri::command]
pub async fn get_data_dir(state: State<'_, AppState>) -> Cmd<String> {
    Ok(state.data_dir.to_string_lossy().to_string())
}
