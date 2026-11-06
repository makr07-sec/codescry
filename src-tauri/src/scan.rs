//! Run-matrix execution (spec §7): scope × axis resolves to a job queue of
//! (project, axis) pairs — cancelable, pausable, prunable mid-run. Partial
//! results persist per completed pair; the UI is fed by streamed events.

use crate::axes::{self, AxisCtx};
use crate::retrieve::CodeIndex;
use crate::model::Engine;
use crate::paths;
use crate::store;
use crate::types::*;
use rusqlite::Connection;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicU8, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};
use tokio::sync::Notify;

pub const CANCEL_NONE: u8 = 0;
pub const CANCEL_SOFT: u8 = 1; // stop after current project, keep results
pub const CANCEL_HARD: u8 = 2;

pub struct ScanState {
    pub status: Mutex<RunStatus>,
    pub cancel: AtomicU8,
    pub paused: AtomicBool,
    pub skip_axes_for: AtomicI64,
    pub skip_projects: Mutex<HashSet<i64>>,
    pub cancel_notify: Notify,
    pub active: AtomicBool,
}

impl Default for ScanState {
    fn default() -> Self {
        Self {
            status: Mutex::new(RunStatus::default()),
            cancel: AtomicU8::new(CANCEL_NONE),
            paused: AtomicBool::new(false),
            skip_axes_for: AtomicI64::new(-1),
            skip_projects: Mutex::new(HashSet::new()),
            cancel_notify: Notify::new(),
            active: AtomicBool::new(false),
        }
    }
}

pub fn axis_label(axis: &str) -> &'static str {
    match axis {
        "missing" => "Missing pieces",
        "feature" => "Feature suggestions",
        "outdated" => "Outdated tech",
        "ui" => "UI assessment",
        "bloat" => "Bloat",
        _ => "Analysis",
    }
}

fn emit_status(app: &AppHandle, scan: &ScanState) {
    let status = scan.status.lock().expect("status lock").clone();
    let _ = app.emit("run:status", status);
}

fn push_log(app: &AppHandle, scan: &ScanState, line: String) {
    {
        let mut st = scan.status.lock().expect("status lock");
        st.log_tail.push(line.clone());
        let len = st.log_tail.len();
        if len > 60 {
            st.log_tail.drain(..len - 60);
        }
    }
    let _ = app.emit("run:log", line);
}

pub struct RunRequest {
    pub project_ids: Vec<i64>, // empty = all projects
    pub axes: Vec<String>,     // empty = all enabled axes
}

/// Resolve a project's stored folder, requiring it to still live under the
/// configured root.
///
/// The scan is the point where the app reads a large amount of the user's code
/// and hands it to a model, so the root boundary is re-established here rather
/// than assumed from detection time (TOCTOU: a folder validated at detection can
/// be replaced by a symlink before the run starts).
fn resolve_project_dir(db: &Arc<Mutex<Connection>>, project: &Project) -> Result<PathBuf, String> {
    let root = {
        let conn = db.lock().expect("db lock");
        store::get_root(&conn).ok_or("no projects folder is configured")?
    };
    let root = paths::canonical(Path::new(&root.abs_path))
        .map_err(|_| "the projects folder is not reachable".to_string())?;
    paths::resolve_within(&root, Path::new(&project.abs_path)).map_err(|_| {
        format!(
            "{} is no longer inside your projects folder — re-detect to refresh the list",
            project.abs_path
        )
    })
}

/// Launch a run. Returns an error if one is already active or the model gate
/// is closed (spec F2: scanning blocked until model ready).
pub async fn start_run(
    app: AppHandle,
    db: Arc<Mutex<Connection>>,
    scan: Arc<ScanState>,
    data_dir: PathBuf,
    req: RunRequest,
) -> Result<(), String> {
    if scan.active.swap(true, Ordering::SeqCst) {
        return Err("a run is already in progress".into());
    }
    let settings = {
        let conn = db.lock().expect("db lock");
        store::get_settings(&conn)
    };
    let engine = Engine::new(&settings.engine_url);
    let model_status = engine.status(&settings.model).await;
    if model_status.state != "ready" {
        scan.active.store(false, Ordering::SeqCst);
        return Err(match model_status.state.as_str() {
            "engine_missing" => "model engine is not running — finish model setup in Settings".into(),
            _ => format!("model {} is not installed — finish model setup in Settings", settings.model),
        });
    }

    let projects: Vec<Project> = {
        let conn = db.lock().expect("db lock");
        let all = store::list_projects(&conn).map_err(|e| e.to_string())?;
        if req.project_ids.is_empty() {
            all.into_iter().filter(|p| p.status != "unreadable").collect()
        } else {
            all.into_iter().filter(|p| req.project_ids.contains(&p.id)).collect()
        }
    };
    if projects.is_empty() {
        scan.active.store(false, Ordering::SeqCst);
        return Err("no projects to scan".into());
    }
    let axes: Vec<String> = if req.axes.is_empty() {
        settings.axes_enabled.clone()
    } else {
        req.axes.clone()
    };
    if axes.is_empty() {
        scan.active.store(false, Ordering::SeqCst);
        return Err("no axes enabled".into());
    }

    let scope_label = if req.project_ids.is_empty() {
        format!("{} projects", projects.len())
    } else if projects.len() == 1 {
        projects[0].name.clone()
    } else {
        format!("{} selected projects", projects.len())
    };
    let axis_part = if axes.len() == AXES.len() || req.axes.is_empty() {
        "all axes".to_string()
    } else if axes.len() == 1 {
        axis_label(&axes[0]).to_lowercase()
    } else {
        format!("{} axes", axes.len())
    };
    let full = req.project_ids.is_empty() && (req.axes.is_empty() || axes.len() == AXES.len());
    let run_label = format!(
        "{} · {scope_label} · {axis_part}",
        if full { "Full audit" } else { "Scan" }
    );

    // Reset control flags + status.
    scan.cancel.store(CANCEL_NONE, Ordering::SeqCst);
    scan.paused.store(false, Ordering::SeqCst);
    scan.skip_axes_for.store(-1, Ordering::SeqCst);
    scan.skip_projects.lock().expect("skip lock").clear();
    {
        let mut st = scan.status.lock().expect("status lock");
        *st = RunStatus {
            active: true,
            paused: false,
            run_label: run_label.clone(),
            axes: axes.clone(),
            total_projects: projects.len() as i64,
            done_projects: 0,
            failed_projects: 0,
            started_at: now_epoch(),
            current_project_id: None,
            current_project_name: None,
            current_axis: None,
            queue: projects
                .iter()
                .map(|p| QueueEntry {
                    project_id: p.id,
                    name: p.name.clone(),
                    state: "queued".into(),
                    health_score: p.health_score,
                    health_delta: None,
                    axes_done: vec![],
                })
                .collect(),
            log_tail: vec![],
            finished: false,
            outcome: None,
        };
    }
    emit_status(&app, &scan);

    tauri::async_runtime::spawn(run_loop(
        app, db, scan, data_dir, projects, axes, settings, run_label,
    ));
    Ok(())
}

#[allow(clippy::too_many_arguments)]
async fn run_loop(
    app: AppHandle,
    db: Arc<Mutex<Connection>>,
    scan: Arc<ScanState>,
    data_dir: PathBuf,
    projects: Vec<Project>,
    axes: Vec<String>,
    settings: AppSettings,
    run_label: String,
) {
    let engine = Engine::new(&settings.engine_url);
    let http = reqwest::Client::new();
    let mut outcome = "complete".to_string();

    'projects: for project in &projects {
        // Control checks between projects.
        if scan.cancel.load(Ordering::SeqCst) != CANCEL_NONE {
            outcome = "canceled".into();
            break;
        }
        wait_if_paused(&scan).await;
        if scan.skip_projects.lock().expect("skip lock").contains(&project.id) {
            set_queue_state(&scan, project.id, "skipped", None, None);
            emit_status(&app, &scan);
            continue;
        }

        {
            let mut st = scan.status.lock().expect("status lock");
            st.current_project_id = Some(project.id);
            st.current_project_name = Some(project.name.clone());
            st.current_axis = None;
        }
        set_queue_state(&scan, project.id, "running", None, None);
        emit_status(&app, &scan);

        let scope = if projects.len() > 1 { "batch" } else { "single" };
        let prev_health = project.health_score;
        let scan_id = {
            let conn = db.lock().expect("db lock");
            let _ = conn.execute(
                "UPDATE project SET status = 'analyzing' WHERE id = ?1",
                rusqlite::params![project.id],
            );
            match store::create_scan(&conn, project.id, scope, &axes, &run_label) {
                Ok(id) => id,
                Err(e) => {
                    push_log(&app, &scan, format!("✕ {}: {e}", project.name));
                    set_queue_state(&scan, project.id, "failed", None, None);
                    let mut st = scan.status.lock().expect("status lock");
                    st.failed_projects += 1;
                    continue;
                }
            }
        };

        // Re-resolve the stored path against the *current* root instead of
        // trusting the DB row. Detection validated it, but the folder can be
        // swapped for a symlink afterwards, and a row can outlive the root it
        // was found under — neither may turn into a read outside the root.
        let dir = match resolve_project_dir(&db, project) {
            Ok(dir) => dir,
            Err(reason) => {
                push_log(&app, &scan, format!("✕ {}: {reason}", project.name));
                finalize_scan(&db, scan_id, "failed");
                {
                    // Otherwise the row stays on 'analyzing' forever; 'unreadable'
                    // is the existing state for "this folder isn't there", and
                    // start_run already skips those on a full run.
                    let conn = db.lock().expect("db lock");
                    let _ = conn.execute(
                        "UPDATE project SET status = 'unreadable' WHERE id = ?1",
                        rusqlite::params![project.id],
                    );
                }
                set_queue_state(&scan, project.id, "failed", None, prev_health);
                {
                    let mut st = scan.status.lock().expect("status lock");
                    st.failed_projects += 1;
                }
                emit_status(&app, &scan);
                continue;
            }
        };
        let mut any_failed = false;
        let mut skipped_axes = false;

        // Source index for the model-graded axes; built once per project, off the
        // async executor, and only when one of those axes is in this run.
        let code = if axes.iter().any(|a| matches!(a.as_str(), "missing" | "feature" | "bloat")) {
            push_log(&app, &scan, format!("› {} — indexing source", project.name));
            let index_dir = dir.clone();
            let build = tauri::async_runtime::spawn_blocking(move || CodeIndex::build(&index_dir));
            // Hard cancel aborts here too. The walk itself is bounded and ends on its own.
            let built = tokio::select! {
                res = build => Some(res),
                _ = scan.cancel_notify.notified() => None,
            };
            let Some(built) = built else {
                outcome = "canceled".into();
                finalize_scan(&db, scan_id, "canceled");
                set_queue_state(&scan, project.id, "done", current_health(&db, project.id), prev_health);
                emit_status(&app, &scan);
                break 'projects;
            };
            let index = built.unwrap_or_else(|_| {
                push_log(&app, &scan, format!("! source index failed for {}; continuing without excerpts", project.name));
                CodeIndex::empty()
            });
            if index.partial {
                push_log(&app, &scan, format!("› source index of {} is partial: file or size cap reached", project.name));
            }
            index
        } else {
            CodeIndex::empty()
        };

        for axis in &axes {
            if scan.cancel.load(Ordering::SeqCst) == CANCEL_HARD {
                outcome = "canceled".into();
                finalize_scan(&db, scan_id, "canceled");
                set_queue_state(&scan, project.id, "done", current_health(&db, project.id), prev_health);
                emit_status(&app, &scan);
                break 'projects;
            }
            wait_if_paused(&scan).await;
            if scan.skip_axes_for.swap(-1, Ordering::SeqCst) == project.id {
                skipped_axes = true;
                push_log(&app, &scan, format!("⤼ skipping remaining axes on {}", project.name));
                break;
            }
            if scan.skip_projects.lock().expect("skip lock").contains(&project.id) {
                skipped_axes = true;
                break;
            }

            {
                let mut st = scan.status.lock().expect("status lock");
                st.current_axis = Some(axis.clone());
            }
            emit_status(&app, &scan);
            push_log(&app, &scan, format!("› {} — {}", project.name, axis_label(axis).to_lowercase()));

            let ctx = AxisCtx {
                engine: &engine,
                model: settings.model.clone(),
                offline: settings.offline_mode,
                http: &http,
                results_dir: &data_dir,
                code: &code,
            };
            let app_log = app.clone();
            let scan_log = scan.clone();
            let logger = move |line: &str| {
                push_log(&app_log, &scan_log, format!("› {line}"));
            };

            let screenshot_path: Option<String> = if axis == "ui" {
                let conn = db.lock().expect("db lock");
                conn.query_row(
                    "SELECT image_ref FROM screenshot WHERE project_id = ?1 ORDER BY id DESC LIMIT 1",
                    rusqlite::params![project.id],
                    |r| r.get(0),
                )
                .ok()
            } else {
                None
            };

            let work = async {
                match axis.as_str() {
                    "missing" => axes::analyze_missing(&ctx, &dir, &project.detected_type_id, &logger).await,
                    "feature" => axes::analyze_features(&ctx, &dir, &project.detected_type_id, &logger).await,
                    "outdated" => axes::analyze_outdated(&ctx, &dir, project.id, &logger).await,
                    "ui" => axes::analyze_ui(&ctx, screenshot_path.as_deref(), &logger).await,
                    "bloat" => axes::analyze_bloat(&ctx, &dir, &project.detected_type_id, &logger).await,
                    other => Err(format!("unknown axis {other}")),
                }
            };
            // Hard cancel aborts even mid-axis.
            let result = tokio::select! {
                res = work => Some(res),
                _ = scan.cancel_notify.notified() => None,
            };
            let Some(result) = result else {
                outcome = "canceled".into();
                finalize_scan(&db, scan_id, "canceled");
                set_queue_state(&scan, project.id, "done", current_health(&db, project.id), prev_health);
                emit_status(&app, &scan);
                break 'projects;
            };

            match result {
                Ok(out) => {
                    let conn = db.lock().expect("db lock");
                    if let Some(checks) = &out.dependency_checks {
                        let _ = store::save_dependency_checks(&conn, project.id, checks);
                    }
                    let reopened = store::record_axis_findings(
                        &conn, scan_id, project.id, axis, &out.findings, out.payload,
                    )
                    .unwrap_or(0);
                    drop(conn);
                    let n = out.findings.len();
                    let mut line = format!("✓ {} — {} ({n} findings)", project.name, axis_label(axis).to_lowercase());
                    if reopened > 0 {
                        line.push_str(&format!(" · {reopened} reopened"));
                    }
                    push_log(&app, &scan, line);
                    mark_axis_done(&scan, project.id, axis);
                }
                Err(e) => {
                    any_failed = true;
                    let conn = db.lock().expect("db lock");
                    let _ = store::record_axis_failure(&conn, scan_id, project.id, axis, &e);
                    drop(conn);
                    push_log(&app, &scan, format!("✕ {} — {} failed: {e}", project.name, axis_label(axis).to_lowercase()));
                }
            }
            emit_status(&app, &scan);
        }

        let scan_status = if skipped_axes || any_failed {
            "partial"
        } else {
            "complete"
        };
        finalize_scan(&db, scan_id, scan_status);
        let health = current_health(&db, project.id);
        set_queue_state(&scan, project.id, "done", health, prev_health);
        {
            let mut st = scan.status.lock().expect("status lock");
            st.done_projects += 1;
            if any_failed {
                st.failed_projects += 1;
            }
        }
        emit_status(&app, &scan);
        if scan.cancel.load(Ordering::SeqCst) == CANCEL_SOFT {
            outcome = "canceled".into();
            break;
        }
    }

    {
        let mut st = scan.status.lock().expect("status lock");
        st.active = false;
        st.finished = true;
        st.current_axis = None;
        st.current_project_id = None;
        st.current_project_name = None;
        st.outcome = Some(outcome.clone());
    }
    scan.active.store(false, Ordering::SeqCst);
    emit_status(&app, &scan);
    let _ = app.emit("run:finished", outcome);
}

fn finalize_scan(db: &Arc<Mutex<Connection>>, scan_id: i64, status: &str) {
    let conn = db.lock().expect("db lock");
    let _ = store::finish_scan(&conn, scan_id, status);
}

fn current_health(db: &Arc<Mutex<Connection>>, project_id: i64) -> Option<i64> {
    let conn = db.lock().expect("db lock");
    store::get_project(&conn, project_id).ok().flatten().and_then(|p| p.health_score)
}

fn set_queue_state(
    scan: &ScanState,
    project_id: i64,
    state: &str,
    health: Option<i64>,
    prev_health: Option<i64>,
) {
    let mut st = scan.status.lock().expect("status lock");
    if let Some(entry) = st.queue.iter_mut().find(|q| q.project_id == project_id) {
        entry.state = state.into();
        if health.is_some() {
            entry.health_score = health;
            entry.health_delta = match (health, prev_health) {
                (Some(h), Some(p)) => Some(h - p),
                _ => None,
            };
        }
    }
}

fn mark_axis_done(scan: &ScanState, project_id: i64, axis: &str) {
    let mut st = scan.status.lock().expect("status lock");
    if let Some(entry) = st.queue.iter_mut().find(|q| q.project_id == project_id) {
        if !entry.axes_done.iter().any(|a| a == axis) {
            entry.axes_done.push(axis.to_string());
        }
    }
}

async fn wait_if_paused(scan: &ScanState) {
    while scan.paused.load(Ordering::SeqCst) && scan.cancel.load(Ordering::SeqCst) == CANCEL_NONE {
        tokio::time::sleep(std::time::Duration::from_millis(300)).await;
    }
}
