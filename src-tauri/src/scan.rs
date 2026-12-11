//! Run-matrix execution (spec §7): scope × axis resolves to a job queue of
//! (project, axis) pairs — cancelable, pausable, prunable mid-run. Partial
//! results persist per completed pair; the UI is fed by streamed events.

use crate::axes::{self, AxisCtx};
use crate::i18n::{german, tr, trf};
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
    /// Woken by every control command (pause, cancel, skip) so a model call that
    /// is in flight reacts at once instead of at the next axis boundary.
    pub interrupt: Notify,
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
            interrupt: Notify::new(),
            active: AtomicBool::new(false),
        }
    }
}

/// What the run loop has to react to while a project is being worked on.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Stop {
    /// Hard cancel: abandon the run.
    Cancel,
    /// Drop the project, keeping whatever axes already finished.
    SkipProject,
    /// Drop the rest of this project's axes, the one in flight included.
    SkipAxes,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Signal {
    /// Freeze: the axis in flight is dropped and restarts after resume.
    Pause,
    Stop(Stop),
}

/// How often a waiting task re-checks the control flags. The wake-up through
/// `ScanState::interrupt` is the fast path; this poll only closes the gap when a
/// flag is set between a check and the next await.
const SIGNAL_POLL: std::time::Duration = std::time::Duration::from_millis(200);

/// How long `stop_for_exit` waits for the run loop to wind down: 100 × 50 ms.
const EXIT_WAIT_STEP: std::time::Duration = std::time::Duration::from_millis(50);
const EXIT_WAIT_STEPS: u32 = 100;

impl ScanState {
    /// Switch the pause flag and keep the paused-time bookkeeping in step. The
    /// elapsed timer and the ETA read `paused_secs` / `paused_since` from the
    /// status, so the run's clock stops here and resumes without the gap.
    pub fn set_paused(&self, paused: bool) {
        self.set_paused_at(paused, now_epoch());
    }

    fn set_paused_at(&self, paused: bool, now: i64) {
        {
            let mut st = self.status.lock().expect("status lock");
            match (paused, st.paused_since) {
                (true, None) => st.paused_since = Some(now),
                (false, Some(since)) => {
                    st.paused_secs += (now - since).max(0);
                    st.paused_since = None;
                }
                _ => {}
            }
            st.paused = paused;
        }
        self.paused.store(paused, Ordering::SeqCst);
        self.interrupt.notify_waiters();
    }

    /// What an active run still has to do: the projects that are queued or in
    /// flight (minus the ones the user already asked to skip) and the run's
    /// axes. `None` outside a run. The in-app update stores this before the app
    /// restarts, so the run can be offered again afterwards (features.md §13).
    pub fn remaining(&self) -> Option<(Vec<i64>, Vec<String>)> {
        if !self.active.load(Ordering::SeqCst) {
            return None;
        }
        // A run the user already chose to stop is not offered again.
        if self.cancel.load(Ordering::SeqCst) != CANCEL_NONE {
            return None;
        }
        let skipped = self.skip_projects.lock().expect("skip lock").clone();
        let st = self.status.lock().expect("status lock");
        let ids: Vec<i64> = st
            .queue
            .iter()
            .filter(|q| matches!(q.state.as_str(), "queued" | "running"))
            .map(|q| q.project_id)
            .filter(|id| !skipped.contains(id))
            .collect();
        Some((ids, st.axes.clone()))
    }

    /// End the run before the app exits for an update: a hard cancel, then wait
    /// (bounded) for the loop to close its scan row, so no project is left on
    /// "analyzing" across the restart. Returns whether the run has ended.
    pub async fn stop_for_exit(&self) -> bool {
        if !self.active.load(Ordering::SeqCst) {
            return true;
        }
        self.cancel.store(CANCEL_HARD, Ordering::SeqCst);
        // A paused run could never act on the cancel otherwise.
        self.set_paused(false);
        for _ in 0..EXIT_WAIT_STEPS {
            if !self.active.load(Ordering::SeqCst) {
                return true;
            }
            tokio::time::sleep(EXIT_WAIT_STEP).await;
        }
        !self.active.load(Ordering::SeqCst)
    }

    /// The control flag that applies to `project_id` right now, if any.
    /// Cancel and skips win over pause so they work while paused too.
    fn pending_signal(&self, project_id: i64) -> Option<Signal> {
        if self.cancel.load(Ordering::SeqCst) == CANCEL_HARD {
            return Some(Signal::Stop(Stop::Cancel));
        }
        if self.skip_projects.lock().expect("skip lock").contains(&project_id) {
            return Some(Signal::Stop(Stop::SkipProject));
        }
        if self.skip_axes_for.load(Ordering::SeqCst) == project_id {
            return Some(Signal::Stop(Stop::SkipAxes));
        }
        if self.paused.load(Ordering::SeqCst) && self.cancel.load(Ordering::SeqCst) == CANCEL_NONE {
            return Some(Signal::Pause);
        }
        None
    }

    async fn wait_for_wakeup(&self) {
        tokio::select! {
            _ = self.interrupt.notified() => {}
            _ = tokio::time::sleep(SIGNAL_POLL) => {}
        }
    }

    /// Resolves as soon as a pause, skip or cancel applies to `project_id`.
    async fn interrupted(&self, project_id: i64) -> Signal {
        loop {
            if let Some(signal) = self.pending_signal(project_id) {
                return signal;
            }
            self.wait_for_wakeup().await;
        }
    }

    /// Held at an axis boundary: blocks while paused, returns the stop to honour.
    async fn gate(&self, project_id: i64) -> Option<Stop> {
        loop {
            match self.pending_signal(project_id) {
                None => return None,
                Some(Signal::Stop(stop)) => return Some(stop),
                Some(Signal::Pause) => self.wait_for_wakeup().await,
            }
        }
    }

    /// Resolves as soon as a cancel or skip applies to `project_id`. A pause
    /// does not count: work that does not use the model may finish first.
    async fn stopped(&self, project_id: i64) {
        loop {
            if let Some(Signal::Stop(_)) = self.pending_signal(project_id) {
                return;
            }
            self.wait_for_wakeup().await;
        }
    }
}

/// Run `work` until it finishes or a control signal applies. Dropping the work
/// future drops its HTTP request, which closes the connection to the model
/// engine and ends the generation there too.
async fn run_interruptible<F: std::future::Future>(
    scan: &ScanState,
    project_id: i64,
    work: F,
) -> Result<F::Output, Signal> {
    tokio::select! {
        out = work => Ok(out),
        signal = scan.interrupted(project_id) => Err(signal),
    }
}

pub fn axis_label(axis: &str) -> &'static str {
    match axis {
        "missing" => tr("Missing pieces", "Fehlende Teile"),
        "feature" => tr("Feature suggestions", "Funktionsvorschläge"),
        "outdated" => tr("Outdated tech", "Veraltete Technik"),
        "ui" => tr("UI assessment", "UI-Beurteilung"),
        "bloat" => tr("Bloat", "Ballast"),
        _ => tr("Analysis", "Analyse"),
    }
}

/// The label as it reads mid-sentence: English lowercases it, German nouns stay.
fn axis_inline(axis: &str) -> String {
    if german() {
        axis_label(axis).to_string()
    } else {
        axis_label(axis).to_lowercase()
    }
}

pub fn emit_status(app: &AppHandle, scan: &ScanState) {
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
        store::get_root(&conn)
            .ok_or_else(|| tr("no projects folder is configured", "Kein Projektordner eingerichtet"))?
    };
    let root = paths::canonical(Path::new(&root.abs_path)).map_err(|_| {
        tr("the projects folder is not reachable", "Der Projektordner ist nicht erreichbar").to_string()
    })?;
    paths::resolve_within(&root, Path::new(&project.abs_path)).map_err(|_| {
        trf!(
            "{} is no longer inside your projects folder — re-detect to refresh the list",
            "{} liegt nicht mehr in deinem Projektordner — erkenne die Projekte neu, damit die Liste stimmt",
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
        return Err(tr("a run is already in progress", "Es läuft bereits ein Scan").into());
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
            "engine_missing" => tr(
                "model engine is not running — finish model setup in Settings",
                "Die Modell-Engine läuft nicht — schliess die Modell-Einrichtung in den Einstellungen ab",
            )
            .into(),
            _ => trf!(
                "model {} is not installed — finish model setup in Settings",
                "Das Modell {} ist nicht installiert — schliess die Modell-Einrichtung in den Einstellungen ab",
                settings.model
            ),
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
        return Err(tr("no projects to scan", "Keine Projekte zum Scannen").into());
    }
    let axes: Vec<String> = if req.axes.is_empty() {
        settings.axes_enabled.clone()
    } else {
        req.axes.clone()
    };
    if axes.is_empty() {
        scan.active.store(false, Ordering::SeqCst);
        return Err(tr("no axes enabled", "Kein Bereich ist eingeschaltet").into());
    }

    let scope_label = if req.project_ids.is_empty() {
        if german() && projects.len() == 1 {
            "1 Projekt".to_string()
        } else {
            trf!("{} projects", "{} Projekte", projects.len())
        }
    } else if projects.len() == 1 {
        projects[0].name.clone()
    } else {
        trf!("{} selected projects", "{} ausgewählte Projekte", projects.len())
    };
    let axis_part = if axes.len() == AXES.len() || req.axes.is_empty() {
        tr("all axes", "alle Bereiche").to_string()
    } else if axes.len() == 1 {
        axis_inline(&axes[0])
    } else {
        trf!("{} axes", "{} Bereiche", axes.len())
    };
    let full = req.project_ids.is_empty() && (req.axes.is_empty() || axes.len() == AXES.len());
    let run_label = format!(
        "{} · {scope_label} · {axis_part}",
        if full { tr("Full audit", "Komplettprüfung") } else { "Scan" }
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
            skipped_projects: 0,
            started_at: now_epoch(),
            paused_secs: 0,
            paused_since: None,
            ended_at: None,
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
        match scan.gate(project.id).await {
            Some(Stop::Cancel) => {
                outcome = "canceled".into();
                break;
            }
            Some(Stop::SkipProject) => {
                mark_skipped(&app, &scan, project);
                continue;
            }
            // A pending "skip axes" for a project that has not started is handled
            // at its first axis, below.
            Some(Stop::SkipAxes) | None => {}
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
        let mut project_skipped = false;

        // Source index for the model-graded axes; built once per project, off the
        // async executor, and only when one of those axes is in this run.
        let code = if axes.iter().any(|a| matches!(a.as_str(), "missing" | "feature" | "bloat")) {
            push_log(&app, &scan, trf!("› {} — indexing source", "› {} — Quellcode wird indexiert", project.name));
            let index_dir = dir.clone();
            let build = tauri::async_runtime::spawn_blocking(move || CodeIndex::build(&index_dir));
            // A cancel or skip ends the wait, and the first axis gate below acts on
            // it. The walk itself is bounded and finishes in the background. A pause
            // lets it finish: it does not use the model.
            let built = tokio::select! {
                res = build => Some(res),
                _ = scan.stopped(project.id) => None,
            };
            match built {
                None => CodeIndex::empty(),
                Some(res) => {
                    let index = res.unwrap_or_else(|_| {
                        push_log(&app, &scan, trf!(
                            "! source index failed for {}; continuing without excerpts",
                            "! Quellcode-Index für {} fehlgeschlagen; es geht ohne Auszüge weiter",
                            project.name
                        ));
                        CodeIndex::empty()
                    });
                    if index.partial {
                        push_log(&app, &scan, trf!(
                            "› source index of {} is partial: a walk limit was reached",
                            "› Quellcode-Index von {} ist unvollständig: eine Grenze beim Durchsuchen ist erreicht",
                            project.name
                        ));
                    }
                    index
                }
            }
        } else {
            CodeIndex::empty()
        };

        'axes: for axis in &axes {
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

            // One pass per attempt. A pause drops the axis in flight (freeing the
            // model) and the loop comes back here to wait for the resume and
            // start that axis over; skips and a hard cancel leave the loop.
            let attempt = loop {
                if let Some(stop) = scan.gate(project.id).await {
                    break Err(stop);
                }
                {
                    let mut st = scan.status.lock().expect("status lock");
                    st.current_axis = Some(axis.clone());
                }
                emit_status(&app, &scan);
                push_log(&app, &scan, format!("› {} — {}", project.name, axis_inline(axis)));

                let work = async {
                    match axis.as_str() {
                        "missing" => axes::analyze_missing(&ctx, &dir, &project.detected_type_id, &logger).await,
                        "feature" => axes::analyze_features(&ctx, &dir, &project.detected_type_id, &logger).await,
                        "outdated" => axes::analyze_outdated(&ctx, &dir, project.id, &logger).await,
                        "ui" => axes::analyze_ui(&ctx, screenshot_path.as_deref(), &logger).await,
                        "bloat" => axes::analyze_bloat(&ctx, &dir, &project.detected_type_id, &logger).await,
                        other => Err(trf!("unknown axis {other}", "Unbekannter Bereich {other}")),
                    }
                };
                match run_interruptible(&scan, project.id, work).await {
                    Ok(res) => break Ok(res),
                    Err(Signal::Stop(stop)) => break Err(stop),
                    Err(Signal::Pause) => {
                        push_log(
                            &app,
                            &scan,
                            trf!(
                                "⏸ paused — {} restarts when you resume",
                                "⏸ pausiert — {} beginnt beim Fortsetzen von vorn",
                                axis_inline(axis)
                            ),
                        );
                        emit_status(&app, &scan);
                    }
                }
            };
            let result = match attempt {
                Ok(res) => res,
                Err(Stop::Cancel) => {
                    outcome = "canceled".into();
                    finalize_scan(&db, scan_id, "canceled");
                    set_queue_state(&scan, project.id, "done", current_health(&db, project.id), prev_health);
                    emit_status(&app, &scan);
                    break 'projects;
                }
                Err(Stop::SkipProject) => {
                    project_skipped = true;
                    break 'axes;
                }
                Err(Stop::SkipAxes) => {
                    scan.skip_axes_for.store(-1, Ordering::SeqCst);
                    skipped_axes = true;
                    push_log(&app, &scan, trf!(
                        "⤼ skipped the remaining axes on {}",
                        "⤼ restliche Bereiche von {} übersprungen",
                        project.name
                    ));
                    break 'axes;
                }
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
                    let found = match (german(), n) {
                        (true, 1) => "1 Befund".to_string(),
                        _ => trf!("{n} findings", "{n} Befunde"),
                    };
                    let mut line = format!("✓ {} — {} ({found})", project.name, axis_inline(axis));
                    if reopened > 0 {
                        line.push_str(&trf!(" · {reopened} reopened", " · {reopened} wieder offen"));
                    }
                    push_log(&app, &scan, line);
                    mark_axis_done(&scan, project.id, axis);
                }
                Err(e) => {
                    any_failed = true;
                    let conn = db.lock().expect("db lock");
                    let _ = store::record_axis_failure(&conn, scan_id, project.id, axis, &e);
                    drop(conn);
                    push_log(&app, &scan, trf!(
                        "✕ {} — {} failed: {e}",
                        "✕ {} — {} fehlgeschlagen: {e}",
                        project.name,
                        axis_inline(axis)
                    ));
                }
            }
            emit_status(&app, &scan);
        }

        if project_skipped {
            // Keep whatever axes finished; the project row leaves "analyzing".
            finalize_scan(&db, scan_id, "partial");
            push_log(&app, &scan, trf!("⤻ skipped {}", "⤻ {} übersprungen", project.name));
            // The finished axes changed the stored score; show it and its delta
            // in the queue like for a finished project.
            let health = current_health(&db, project.id);
            mark_skipped_state(&scan, project.id, health, prev_health);
            emit_status(&app, &scan);
            continue;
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
        st.ended_at = Some(now_epoch());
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

/// A project the user skipped before it started.
fn mark_skipped(app: &AppHandle, scan: &ScanState, project: &Project) {
    push_log(app, scan, trf!("⤻ skipped {}", "⤻ {} übersprungen", project.name));
    mark_skipped_state(scan, project.id, None, None);
    emit_status(app, scan);
}

/// Queue bookkeeping for a skipped project. `health` is the stored score after
/// whatever axes finished before the skip (`None` when nothing ran).
fn mark_skipped_state(scan: &ScanState, project_id: i64, health: Option<i64>, prev_health: Option<i64>) {
    set_queue_state(scan, project_id, "skipped", health, prev_health);
    let mut st = scan.status.lock().expect("status lock");
    st.skipped_projects += 1;
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::future::pending;
    use std::time::{Duration, Instant};

    fn block_on<F: std::future::Future>(f: F) -> F::Output {
        tauri::async_runtime::block_on(f)
    }

    /// Sets a flag when dropped, to prove the work future was really cancelled.
    struct DropFlag(Arc<AtomicBool>);
    impl Drop for DropFlag {
        fn drop(&mut self) {
            self.0.store(true, Ordering::SeqCst);
        }
    }

    #[test]
    fn pause_time_is_booked_and_stops_the_clock() {
        let scan = ScanState::default();
        scan.set_paused_at(true, 1_000);
        {
            let st = scan.status.lock().unwrap();
            assert!(st.paused);
            assert_eq!(st.paused_since, Some(1_000));
            assert_eq!(st.paused_secs, 0);
        }
        // A second pause request must not restart the open pause.
        scan.set_paused_at(true, 1_050);
        assert_eq!(scan.status.lock().unwrap().paused_since, Some(1_000));

        scan.set_paused_at(false, 1_070);
        {
            let st = scan.status.lock().unwrap();
            assert!(!st.paused);
            assert_eq!(st.paused_since, None);
            assert_eq!(st.paused_secs, 70);
        }
        // Resuming twice adds nothing; a later pause adds on top.
        scan.set_paused_at(false, 1_100);
        assert_eq!(scan.status.lock().unwrap().paused_secs, 70);
        scan.set_paused_at(true, 2_000);
        scan.set_paused_at(false, 2_005);
        assert_eq!(scan.status.lock().unwrap().paused_secs, 75);
        assert!(!scan.paused.load(Ordering::SeqCst));
    }

    #[test]
    fn a_clock_that_ran_backwards_never_books_negative_time() {
        let scan = ScanState::default();
        scan.set_paused_at(true, 500);
        scan.set_paused_at(false, 400);
        assert_eq!(scan.status.lock().unwrap().paused_secs, 0);
    }

    #[test]
    fn signals_are_resolved_in_priority_order() {
        let scan = ScanState::default();
        assert_eq!(scan.pending_signal(7), None);

        scan.paused.store(true, Ordering::SeqCst);
        assert_eq!(scan.pending_signal(7), Some(Signal::Pause));

        // A skip for another project does not apply.
        scan.skip_axes_for.store(8, Ordering::SeqCst);
        assert_eq!(scan.pending_signal(7), Some(Signal::Pause));

        // Skips beat pause, so they work while paused.
        scan.skip_axes_for.store(7, Ordering::SeqCst);
        assert_eq!(scan.pending_signal(7), Some(Signal::Stop(Stop::SkipAxes)));
        scan.skip_projects.lock().unwrap().insert(7);
        assert_eq!(scan.pending_signal(7), Some(Signal::Stop(Stop::SkipProject)));

        scan.cancel.store(CANCEL_HARD, Ordering::SeqCst);
        assert_eq!(scan.pending_signal(7), Some(Signal::Stop(Stop::Cancel)));
    }

    #[test]
    fn a_soft_cancel_does_not_interrupt_the_running_axis() {
        let scan = ScanState::default();
        scan.cancel.store(CANCEL_SOFT, Ordering::SeqCst);
        assert_eq!(scan.pending_signal(1), None);
        // ...and an old pause flag cannot trap a soft-cancelled run.
        scan.paused.store(true, Ordering::SeqCst);
        assert_eq!(scan.pending_signal(1), None);
    }

    #[test]
    fn skip_axes_drops_the_axis_in_flight_at_once() {
        let scan = Arc::new(ScanState::default());
        let dropped = Arc::new(AtomicBool::new(false));
        let started = Instant::now();
        let out = block_on({
            let scan = scan.clone();
            let dropped = dropped.clone();
            async move {
                let s2 = scan.clone();
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_millis(50)).await;
                    s2.skip_axes_for.store(3, Ordering::SeqCst);
                    s2.interrupt.notify_waiters();
                });
                run_interruptible(&scan, 3, async move {
                    let _guard = DropFlag(dropped);
                    pending::<()>().await;
                })
                .await
            }
        });
        assert_eq!(out, Err(Signal::Stop(Stop::SkipAxes)));
        assert!(dropped.load(Ordering::SeqCst), "the in-flight work must be dropped");
        assert!(started.elapsed() < Duration::from_secs(2), "took {:?}", started.elapsed());
    }

    #[test]
    fn a_skip_set_without_a_wake_up_is_still_seen_by_the_poll() {
        let scan = Arc::new(ScanState::default());
        let started = Instant::now();
        let out = block_on({
            let scan = scan.clone();
            async move {
                let s2 = scan.clone();
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_millis(30)).await;
                    s2.skip_projects.lock().unwrap().insert(4);
                });
                run_interruptible(&scan, 4, pending::<()>()).await
            }
        });
        assert_eq!(out, Err(Signal::Stop(Stop::SkipProject)));
        assert!(started.elapsed() < Duration::from_secs(2));
    }

    #[test]
    fn pause_drops_the_axis_in_flight_and_gate_holds_until_resume() {
        let scan = Arc::new(ScanState::default());
        let dropped = Arc::new(AtomicBool::new(false));
        let started = Instant::now();
        let (interrupted, waited_for_resume) = block_on({
            let scan = scan.clone();
            let dropped = dropped.clone();
            async move {
                let s2 = scan.clone();
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_millis(50)).await;
                    s2.set_paused(true);
                });
                let interrupted = run_interruptible(&scan, 5, async move {
                    let _guard = DropFlag(dropped);
                    pending::<()>().await;
                })
                .await;

                // The loop would now sit at the gate until the user resumes.
                let s3 = scan.clone();
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_millis(300)).await;
                    s3.set_paused(false);
                });
                let gate_started = Instant::now();
                let stop = scan.gate(5).await;
                assert_eq!(stop, None);
                (interrupted, gate_started.elapsed())
            }
        });
        assert_eq!(interrupted, Err(Signal::Pause));
        assert!(dropped.load(Ordering::SeqCst));
        assert!(waited_for_resume >= Duration::from_millis(250), "gate returned while paused");
        assert!(started.elapsed() < Duration::from_secs(3));
    }

    #[test]
    fn a_skip_is_honoured_while_paused() {
        let scan = Arc::new(ScanState::default());
        scan.set_paused(true);
        let stop = block_on({
            let scan = scan.clone();
            async move {
                let s2 = scan.clone();
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_millis(50)).await;
                    s2.skip_projects.lock().unwrap().insert(9);
                    s2.interrupt.notify_waiters();
                });
                scan.gate(9).await
            }
        });
        assert_eq!(stop, Some(Stop::SkipProject));
    }

    #[test]
    fn the_index_wait_ignores_a_pause_but_ends_on_a_skip() {
        let scan = Arc::new(ScanState::default());
        scan.set_paused(true);
        let (finished_while_paused, ended_on_skip) = block_on({
            let scan = scan.clone();
            async move {
                let finished = tokio::select! {
                    _ = scan.stopped(4) => false,
                    _ = tokio::time::sleep(Duration::from_millis(300)) => true,
                };
                let s2 = scan.clone();
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_millis(50)).await;
                    s2.skip_axes_for.store(4, Ordering::SeqCst);
                    s2.interrupt.notify_waiters();
                });
                let ended = tokio::time::timeout(Duration::from_secs(5), scan.stopped(4)).await.is_ok();
                (finished, ended)
            }
        });
        assert!(finished_while_paused, "a pause must not end the wait for the index");
        assert!(ended_on_skip);
    }

    #[test]
    fn a_skipped_project_keeps_the_score_of_its_finished_axes() {
        let scan = ScanState::default();
        scan.status.lock().unwrap().queue = vec![QueueEntry {
            project_id: 6,
            name: "p".into(),
            state: "running".into(),
            health_score: Some(80),
            health_delta: None,
            axes_done: vec!["missing".into()],
        }];
        mark_skipped_state(&scan, 6, Some(65), Some(80));
        let st = scan.status.lock().unwrap();
        assert_eq!(st.queue[0].state, "skipped");
        assert_eq!(st.queue[0].health_score, Some(65));
        assert_eq!(st.queue[0].health_delta, Some(-15));
        assert_eq!(st.skipped_projects, 1);
    }

    #[test]
    fn a_project_skipped_before_it_ran_keeps_its_old_score() {
        let scan = ScanState::default();
        scan.status.lock().unwrap().queue = vec![QueueEntry {
            project_id: 6,
            name: "p".into(),
            state: "queued".into(),
            health_score: Some(80),
            health_delta: None,
            axes_done: vec![],
        }];
        mark_skipped_state(&scan, 6, None, None);
        let st = scan.status.lock().unwrap();
        assert_eq!(st.queue[0].health_score, Some(80));
        assert_eq!(st.queue[0].health_delta, None);
    }

    fn entry(project_id: i64, state: &str) -> QueueEntry {
        QueueEntry {
            project_id,
            name: format!("p{project_id}"),
            state: state.into(),
            health_score: None,
            health_delta: None,
            axes_done: vec![],
        }
    }

    #[test]
    fn remaining_lists_what_a_run_has_not_finished() {
        let scan = ScanState::default();
        assert_eq!(scan.remaining(), None, "no run, nothing to remember");

        scan.active.store(true, Ordering::SeqCst);
        {
            let mut st = scan.status.lock().unwrap();
            st.axes = vec!["missing".into(), "bloat".into()];
            st.queue = vec![
                entry(1, "done"),
                entry(2, "failed"),
                entry(3, "skipped"),
                entry(4, "running"),
                entry(5, "queued"),
                entry(6, "queued"),
            ];
        }
        // Asked to be skipped, but the loop has not reached it yet.
        scan.skip_projects.lock().unwrap().insert(6);
        assert_eq!(
            scan.remaining(),
            Some((vec![4, 5], vec!["missing".to_string(), "bloat".to_string()]))
        );

        // "Stop after current project" (or a stop that is still winding down):
        // the rest of the queue was given up, so nothing is left to continue.
        scan.cancel.store(CANCEL_SOFT, Ordering::SeqCst);
        assert_eq!(scan.remaining(), None);
    }

    #[test]
    fn stop_for_exit_cancels_a_paused_run_and_waits_for_it() {
        let scan = Arc::new(ScanState::default());
        assert!(block_on(scan.stop_for_exit()), "idle: nothing to wait for");

        scan.active.store(true, Ordering::SeqCst);
        scan.set_paused(true);
        let ended = block_on({
            let scan = scan.clone();
            async move {
                let looped = scan.clone();
                // Stand-in for the run loop: parked at the pause gate, it ends
                // as soon as the cancel reaches it.
                let run = tauri::async_runtime::spawn(async move {
                    let stop = looped.gate(1).await;
                    looped.active.store(false, Ordering::SeqCst);
                    stop
                });
                let ended = scan.stop_for_exit().await;
                assert_eq!(run.await.unwrap(), Some(Stop::Cancel));
                ended
            }
        });
        assert!(ended);
        assert!(!scan.paused.load(Ordering::SeqCst));
    }

    #[test]
    fn finished_work_is_returned_untouched() {
        let scan = ScanState::default();
        let out = block_on(run_interruptible(&scan, 1, async { 42 }));
        assert_eq!(out, Ok(42));
    }
}
