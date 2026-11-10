//! All SQLite reads/writes. Health score, fingerprint reconciliation and the
//! resolved/snoozed/reopened state machine live here (spec §7).

use crate::model::ModelFinding;
use crate::types::*;
use rusqlite::{params, Connection, OptionalExtension};
use sha2::{Digest, Sha256};

/// scan_id, status, error, finished_at, payload of one `axis_result` row.
type AxisResultRow = (i64, String, Option<String>, Option<i64>, Option<String>);

pub fn fingerprint(project_id: i64, axis: &str, finding_type: &str, primary_target: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(format!("{project_id}|{axis}|{finding_type}|{primary_target}"));
    let out = hasher.finalize();
    out.iter().take(16).map(|b| format!("{b:02x}")).collect()
}

// ---------- settings ----------

pub fn get_settings(conn: &Connection) -> AppSettings {
    let raw: Option<String> = conn
        .query_row("SELECT data FROM app_settings WHERE id = 1", [], |r| r.get(0))
        .optional()
        .ok()
        .flatten();
    raw.and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

pub fn save_settings(conn: &Connection, s: &AppSettings) -> rusqlite::Result<()> {
    let data = serde_json::to_string(s).unwrap_or_default();
    conn.execute(
        "INSERT INTO app_settings (id, data) VALUES (1, ?1)
         ON CONFLICT(id) DO UPDATE SET data = ?1",
        params![data],
    )?;
    Ok(())
}

// ---------- runs cut short by the app closing ----------

/// A run ends by closing its scan row and moving its project off "analyzing".
/// When the app closed mid-run — the Windows setup closing it to update, a
/// crash, a forced quit — neither happened. Called once at startup, before any
/// run can exist: the rows are closed as canceled and the projects put back.
pub fn recover_interrupted_runs(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE scan SET status = 'canceled', finished_at = ?1,
             health_score_at_scan = COALESCE(health_score_at_scan,
                 (SELECT health_score FROM project p WHERE p.id = scan.project_id))
         WHERE status = 'running'",
        params![now_epoch()],
    )?;
    conn.execute(
        "UPDATE project SET status = CASE WHEN EXISTS (
             SELECT 1 FROM axis_result a WHERE a.project_id = project.id AND a.status = 'complete'
         ) THEN 'analyzed' ELSE 'detected' END
         WHERE status = 'analyzing'",
        [],
    )?;
    Ok(())
}

// ---------- run interrupted by an update ----------

pub fn get_pending_run(conn: &Connection) -> Option<PendingRun> {
    let raw: Option<String> = conn
        .query_row("SELECT data FROM pending_run WHERE id = 1", [], |r| r.get(0))
        .optional()
        .ok()
        .flatten();
    raw.and_then(|s| serde_json::from_str(&s).ok())
}

pub fn save_pending_run(conn: &Connection, run: &PendingRun) -> rusqlite::Result<()> {
    let data = serde_json::to_string(run).unwrap_or_default();
    conn.execute(
        "INSERT INTO pending_run (id, data) VALUES (1, ?1)
         ON CONFLICT(id) DO UPDATE SET data = ?1",
        params![data],
    )?;
    Ok(())
}

pub fn clear_pending_run(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM pending_run", [])?;
    Ok(())
}

/// The ids out of `ids` that still name a project, in the given order.
pub fn existing_project_ids(conn: &Connection, ids: &[i64]) -> rusqlite::Result<Vec<i64>> {
    let mut stmt = conn.prepare("SELECT 1 FROM project WHERE id = ?1")?;
    let mut out = Vec::with_capacity(ids.len());
    for id in ids {
        if stmt.exists(params![id])? {
            out.push(*id);
        }
    }
    Ok(out)
}

// ---------- root & projects ----------

pub fn get_root(conn: &Connection) -> Option<RootInfo> {
    conn.query_row(
        "SELECT id, abs_path, scan_depth, added_at FROM root ORDER BY id LIMIT 1",
        [],
        |r| {
            Ok(RootInfo {
                id: r.get(0)?,
                abs_path: r.get(1)?,
                scan_depth: r.get(2)?,
                added_at: r.get(3)?,
                reachable: false,
            })
        },
    )
    .optional()
    .ok()
    .flatten()
    .map(|mut root| {
        root.reachable = std::path::Path::new(&root.abs_path).is_dir();
        root
    })
}

pub fn set_root(conn: &Connection, abs_path: &str, scan_depth: i64) -> rusqlite::Result<i64> {
    let existing = get_root(conn);
    match existing {
        Some(root) if root.abs_path == abs_path => {
            conn.execute("UPDATE root SET scan_depth = ?1 WHERE id = ?2", params![scan_depth, root.id])?;
            Ok(root.id)
        }
        Some(root) => {
            // Re-pointing the single MVP root replaces the portfolio.
            conn.execute("DELETE FROM project WHERE root_id = ?1", params![root.id])?;
            conn.execute(
                "UPDATE root SET abs_path = ?1, scan_depth = ?2 WHERE id = ?3",
                params![abs_path, scan_depth, root.id],
            )?;
            Ok(root.id)
        }
        None => {
            conn.execute(
                "INSERT INTO root (abs_path, scan_depth, added_at) VALUES (?1, ?2, ?3)",
                params![abs_path, scan_depth, now_epoch()],
            )?;
            Ok(conn.last_insert_rowid())
        }
    }
}

pub fn sync_detected(
    conn: &Connection,
    root_id: i64,
    detected: &[crate::detect::DetectedProject],
) -> rusqlite::Result<()> {
    let mut seen: Vec<String> = Vec::new();
    for d in detected {
        seen.push(d.abs_path.clone());
        let status = if d.readable { "detected" } else { "unreadable" };
        let existing: Option<(i64, String)> = conn
            .query_row(
                "SELECT id, status FROM project WHERE abs_path = ?1",
                params![d.abs_path],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?;
        match existing {
            Some((id, old_status)) => {
                let keep = if old_status == "analyzed" && d.readable { "analyzed" } else { status };
                conn.execute(
                    "UPDATE project SET name = ?1, detected_type_id = ?2, detected_tech = ?3, status = ?4, root_id = ?5 WHERE id = ?6",
                    params![d.name, d.type_id, serde_json::to_string(&d.tech).unwrap_or_default(), keep, root_id, id],
                )?;
            }
            None => {
                conn.execute(
                    "INSERT INTO project (name, abs_path, detected_type_id, detected_tech, status, root_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                    params![d.name, d.abs_path, d.type_id, serde_json::to_string(&d.tech).unwrap_or_default(), status, root_id],
                )?;
            }
        }
    }
    // Folders gone from disk drop out of the portfolio.
    let mut stmt = conn.prepare("SELECT id, abs_path FROM project WHERE root_id = ?1")?;
    let rows: Vec<(i64, String)> = stmt
        .query_map(params![root_id], |r| Ok((r.get(0)?, r.get(1)?)))?
        .flatten()
        .collect();
    for (id, path) in rows {
        if !seen.contains(&path) {
            conn.execute("DELETE FROM project WHERE id = ?1", params![id])?;
        }
    }
    Ok(())
}

fn row_to_project(r: &rusqlite::Row) -> rusqlite::Result<Project> {
    let type_id: String = r.get(3)?;
    let tech_raw: String = r.get(4)?;
    Ok(Project {
        id: r.get(0)?,
        name: r.get(1)?,
        abs_path: r.get(2)?,
        type_display: crate::detect::profile_for(&type_id).display_name.to_string(),
        detected_type_id: type_id,
        detected_tech: serde_json::from_str(&tech_raw).unwrap_or_default(),
        health_score: r.get(5)?,
        last_analyzed_at: r.get(6)?,
        status: r.get(7)?,
        root_id: r.get(8)?,
        open_critical: 0,
        open_suggested: 0,
        open_optional: 0,
    })
}

const PROJECT_COLS: &str =
    "id, name, abs_path, detected_type_id, detected_tech, health_score, last_analyzed_at, status, root_id";

pub fn list_projects(conn: &Connection) -> rusqlite::Result<Vec<Project>> {
    let mut stmt = conn.prepare(&format!("SELECT {PROJECT_COLS} FROM project ORDER BY name COLLATE NOCASE"))?;
    let mut projects: Vec<Project> = stmt.query_map([], row_to_project)?.flatten().collect();
    for p in &mut projects {
        let (c, s, o) = open_counts(conn, p.id)?;
        p.open_critical = c;
        p.open_suggested = s;
        p.open_optional = o;
    }
    Ok(projects)
}

pub fn get_project(conn: &Connection, id: i64) -> rusqlite::Result<Option<Project>> {
    let p = conn
        .query_row(
            &format!("SELECT {PROJECT_COLS} FROM project WHERE id = ?1"),
            params![id],
            row_to_project,
        )
        .optional()?;
    if let Some(mut p) = p {
        let (c, s, o) = open_counts(conn, p.id)?;
        p.open_critical = c;
        p.open_suggested = s;
        p.open_optional = o;
        return Ok(Some(p));
    }
    Ok(None)
}

/// Open findings = current axis_result findings minus resolved / actively-snoozed.
const OPEN_FINDINGS_FROM: &str = "
    FROM finding f
    JOIN axis_result ar ON ar.project_id = f.project_id AND ar.axis = f.axis
        AND ar.scan_id = f.scan_id AND ar.status = 'complete'
    LEFT JOIN finding_state fs ON fs.project_id = f.project_id AND fs.fingerprint = f.fingerprint
    WHERE (fs.user_state IS NULL OR fs.user_state = 'open'
           OR (fs.user_state = 'snoozed' AND fs.snoozed_until IS NOT NULL AND fs.snoozed_until < ?1))
";

fn open_counts(conn: &Connection, project_id: i64) -> rusqlite::Result<(i64, i64, i64)> {
    let sql = format!(
        "SELECT
            SUM(CASE WHEN f.severity = 'critical' THEN 1 ELSE 0 END),
            SUM(CASE WHEN f.severity = 'suggested' THEN 1 ELSE 0 END),
            SUM(CASE WHEN f.severity = 'optional' THEN 1 ELSE 0 END)
         {OPEN_FINDINGS_FROM} AND f.project_id = ?2"
    );
    conn.query_row(&sql, params![now_epoch(), project_id], |r| {
        Ok((
            r.get::<_, Option<i64>>(0)?.unwrap_or(0),
            r.get::<_, Option<i64>>(1)?.unwrap_or(0),
            r.get::<_, Option<i64>>(2)?.unwrap_or(0),
        ))
    })
}

/// score = clamp(100 − Σ weight(severity) over OPEN findings, 0, 100)
/// weights hardcoded 15/5/1 for MVP (spec Decision 2).
pub fn compute_health(conn: &Connection, project_id: i64) -> rusqlite::Result<i64> {
    let (c, s, o) = open_counts(conn, project_id)?;
    Ok((100 - (c * 15 + s * 5 + o)).clamp(0, 100))
}

// ---------- scans & findings ----------

pub fn create_scan(
    conn: &Connection,
    project_id: i64,
    scope: &str,
    axes: &[String],
    label: &str,
) -> rusqlite::Result<i64> {
    conn.execute(
        "INSERT INTO scan (project_id, scope, axes_run, started_at, status, run_mode_label) VALUES (?1, ?2, ?3, ?4, 'running', ?5)",
        params![project_id, scope, serde_json::to_string(axes).unwrap_or_default(), now_epoch(), label],
    )?;
    Ok(conn.last_insert_rowid())
}

pub fn finish_scan(conn: &Connection, scan_id: i64, status: &str) -> rusqlite::Result<()> {
    let project_id: i64 =
        conn.query_row("SELECT project_id FROM scan WHERE id = ?1", params![scan_id], |r| r.get(0))?;
    let health = compute_health(conn, project_id)?;
    conn.execute(
        "UPDATE scan SET finished_at = ?1, status = ?2, health_score_at_scan = ?3 WHERE id = ?4",
        params![now_epoch(), status, health, scan_id],
    )?;
    let any_complete: i64 = conn.query_row(
        "SELECT COUNT(*) FROM axis_result WHERE project_id = ?1 AND status = 'complete'",
        params![project_id],
        |r| r.get(0),
    )?;
    conn.execute(
        "UPDATE project SET health_score = ?1, last_analyzed_at = ?2, status = ?3 WHERE id = ?4",
        params![
            if any_complete > 0 { Some(health) } else { None },
            now_epoch(),
            if any_complete > 0 { "analyzed" } else { "detected" },
            project_id
        ],
    )?;
    Ok(())
}

/// Persist one completed (project, axis) pair: insert findings, reconcile
/// fingerprints against prior user state, update the current-axis pointer.
pub fn record_axis_findings(
    conn: &Connection,
    scan_id: i64,
    project_id: i64,
    axis: &str,
    findings: &[ModelFinding],
    payload: Option<serde_json::Value>,
) -> rusqlite::Result<usize> {
    let now = now_epoch();
    let mut reopened_count = 0;
    for f in findings {
        let fp = fingerprint(project_id, axis, &f.finding_type, &f.primary_target);
        conn.execute(
            "INSERT INTO finding (fingerprint, scan_id, project_id, axis, severity, title, explanation, recommendation, file_refs, finding_type, primary_target, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                fp, scan_id, project_id, axis, f.severity, f.title, f.explanation,
                f.recommendation, serde_json::to_string(&f.file_refs).unwrap_or_default(),
                f.finding_type, f.primary_target, now
            ],
        )?;
        let state: Option<(String, Option<i64>)> = conn
            .query_row(
                "SELECT user_state, snoozed_until FROM finding_state WHERE project_id = ?1 AND fingerprint = ?2",
                params![project_id, fp],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?;
        match state {
            None => {
                conn.execute(
                    "INSERT INTO finding_state (project_id, fingerprint, user_state) VALUES (?1, ?2, 'open')",
                    params![project_id, fp],
                )?;
            }
            Some((user_state, snoozed_until)) => {
                if user_state == "resolved" {
                    // Regression: resurface as open with the reopened tag (Decision 6).
                    conn.execute(
                        "UPDATE finding_state SET user_state = 'open', reopened = 1, resolved_at = NULL WHERE project_id = ?1 AND fingerprint = ?2",
                        params![project_id, fp],
                    )?;
                    reopened_count += 1;
                } else if user_state == "snoozed" && snoozed_until.map(|t| t < now).unwrap_or(true) {
                    conn.execute(
                        "UPDATE finding_state SET user_state = 'open', snoozed_until = NULL WHERE project_id = ?1 AND fingerprint = ?2",
                        params![project_id, fp],
                    )?;
                }
            }
        }
    }
    conn.execute(
        "INSERT INTO axis_result (project_id, axis, scan_id, status, error, finished_at, payload)
         VALUES (?1, ?2, ?3, 'complete', NULL, ?4, ?5)
         ON CONFLICT(project_id, axis) DO UPDATE SET scan_id = ?3, status = 'complete', error = NULL, finished_at = ?4, payload = ?5",
        params![project_id, axis, scan_id, now, payload.map(|p| p.to_string())],
    )?;
    let health = compute_health(conn, project_id)?;
    conn.execute(
        "UPDATE project SET health_score = ?1, status = 'analyzed' WHERE id = ?2",
        params![health, project_id],
    )?;
    Ok(reopened_count)
}

pub fn record_axis_failure(
    conn: &Connection,
    scan_id: i64,
    project_id: i64,
    axis: &str,
    error: &str,
) -> rusqlite::Result<()> {
    // A failed re-run keeps prior complete results (report-wide states, design §07).
    let existing: Option<String> = conn
        .query_row(
            "SELECT status FROM axis_result WHERE project_id = ?1 AND axis = ?2",
            params![project_id, axis],
            |r| r.get(0),
        )
        .optional()?;
    if existing.as_deref() == Some("complete") {
        return Ok(());
    }
    conn.execute(
        "INSERT INTO axis_result (project_id, axis, scan_id, status, error, finished_at, payload)
         VALUES (?1, ?2, ?3, 'failed', ?4, ?5, NULL)
         ON CONFLICT(project_id, axis) DO UPDATE SET scan_id = ?3, status = 'failed', error = ?4, finished_at = ?5",
        params![project_id, axis, scan_id, error, now_epoch()],
    )?;
    Ok(())
}

fn row_to_finding(conn: &Connection, r: &rusqlite::Row) -> rusqlite::Result<Finding> {
    let project_id: i64 = r.get(3)?;
    let fp: String = r.get(1)?;
    let open_scans: i64 = conn
        .query_row(
            "SELECT COUNT(DISTINCT scan_id) FROM finding WHERE project_id = ?1 AND fingerprint = ?2",
            params![project_id, fp],
            |row| row.get(0),
        )
        .unwrap_or(1);
    let file_refs: String = r.get(9)?;
    let payload: Option<String> = r.get(12)?;
    Ok(Finding {
        id: r.get(0)?,
        fingerprint: fp,
        scan_id: r.get(2)?,
        project_id,
        axis: r.get(4)?,
        severity: r.get(5)?,
        title: r.get(6)?,
        explanation: r.get(7)?,
        recommendation: r.get(8)?,
        file_refs: serde_json::from_str(&file_refs).unwrap_or_default(),
        finding_type: r.get(10)?,
        primary_target: r.get(11)?,
        axis_payload: payload.and_then(|p| serde_json::from_str(&p).ok()),
        user_state: r.get::<_, Option<String>>(13)?.unwrap_or_else(|| "open".into()),
        reopened: r.get::<_, Option<i64>>(14)?.unwrap_or(0) == 1,
        resolved_at: r.get(15)?,
        snoozed_until: r.get(16)?,
        open_scans,
    })
}

const FINDING_COLS: &str = "f.id, f.fingerprint, f.scan_id, f.project_id, f.axis, f.severity, f.title, f.explanation, f.recommendation, f.file_refs, f.finding_type, f.primary_target, f.axis_payload, fs.user_state, fs.reopened, fs.resolved_at, fs.snoozed_until";

pub fn get_report(conn: &Connection, project_id: i64) -> rusqlite::Result<Option<ProjectReport>> {
    let Some(project) = get_project(conn, project_id)? else {
        return Ok(None);
    };
    let mut axes = Vec::new();
    for axis in AXES {
        let meta: Option<AxisResultRow> = conn
            .query_row(
                "SELECT scan_id, status, error, finished_at, payload FROM axis_result WHERE project_id = ?1 AND axis = ?2",
                params![project_id, axis],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
            )
            .optional()?;
        match meta {
            None => axes.push(AxisResult {
                axis: axis.to_string(),
                status: "not_run".into(),
                error: None,
                finished_at: None,
                scan_id: None,
                payload: None,
                findings: vec![],
            }),
            Some((scan_id, status, error, finished_at, payload)) => {
                let sql = format!(
                    "SELECT {FINDING_COLS} FROM finding f
                     LEFT JOIN finding_state fs ON fs.project_id = f.project_id AND fs.fingerprint = f.fingerprint
                     WHERE f.scan_id = ?1 AND f.axis = ?2
                     ORDER BY CASE f.severity WHEN 'critical' THEN 0 WHEN 'suggested' THEN 1 ELSE 2 END, f.id"
                );
                let mut stmt = conn.prepare(&sql)?;
                let rows: Vec<Finding> = stmt
                    .query_map(params![scan_id, axis], |r| row_to_finding(conn, r))?
                    .flatten()
                    .collect();
                axes.push(AxisResult {
                    axis: axis.to_string(),
                    status,
                    error,
                    finished_at,
                    scan_id: Some(scan_id),
                    payload: payload.and_then(|p| serde_json::from_str(&p).ok()),
                    findings: rows,
                });
            }
        }
    }
    let mut stmt = conn.prepare(
        "SELECT project_id, ecosystem, name, installed_version, latest_version, gap, gap_count, severity, checked_at, source
         FROM dependency_check WHERE project_id = ?1 ORDER BY
         CASE severity WHEN 'critical' THEN 0 WHEN 'suggested' THEN 1 WHEN 'optional' THEN 2 ELSE 3 END, name",
    )?;
    let dependency_checks: Vec<DependencyCheck> = stmt
        .query_map(params![project_id], |r| {
            Ok(DependencyCheck {
                project_id: r.get(0)?,
                ecosystem: r.get(1)?,
                name: r.get(2)?,
                installed_version: r.get(3)?,
                latest_version: r.get(4)?,
                gap: r.get(5)?,
                gap_count: r.get(6)?,
                severity: r.get(7)?,
                checked_at: r.get(8)?,
                source: r.get(9)?,
            })
        })?
        .flatten()
        .collect();
    let screenshot = conn
        .query_row(
            "SELECT id, project_id, image_ref, attached_at, critique_payload FROM screenshot WHERE project_id = ?1 ORDER BY id DESC LIMIT 1",
            params![project_id],
            |r| {
                let payload: Option<String> = r.get(4)?;
                Ok(Screenshot {
                    id: r.get(0)?,
                    project_id: r.get(1)?,
                    image_ref: r.get(2)?,
                    attached_at: r.get(3)?,
                    critique_payload: payload.and_then(|p| serde_json::from_str(&p).ok()),
                })
            },
        )
        .optional()?;
    let previous_health: Option<i64> = conn
        .query_row(
            "SELECT health_score_at_scan FROM scan WHERE project_id = ?1 AND status != 'running' ORDER BY id DESC LIMIT 1 OFFSET 1",
            params![project_id],
            |r| r.get(0),
        )
        .optional()?
        .flatten();
    Ok(Some(ProjectReport {
        project,
        axes,
        dependency_checks,
        screenshot,
        previous_health,
    }))
}

pub fn set_finding_state(
    conn: &Connection,
    finding_id: i64,
    state: &str,
    snoozed_until: Option<i64>,
) -> rusqlite::Result<()> {
    let (project_id, fp): (i64, String) = conn.query_row(
        "SELECT project_id, fingerprint FROM finding WHERE id = ?1",
        params![finding_id],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;
    let resolved_at = if state == "resolved" { Some(now_epoch()) } else { None };
    conn.execute(
        "INSERT INTO finding_state (project_id, fingerprint, user_state, resolved_at, snoozed_until)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(project_id, fingerprint) DO UPDATE SET user_state = ?3, resolved_at = ?4, snoozed_until = ?5,
            reopened = CASE WHEN ?3 = 'open' THEN reopened ELSE 0 END",
        params![project_id, fp, state, resolved_at, snoozed_until],
    )?;
    let health = compute_health(conn, project_id)?;
    conn.execute("UPDATE project SET health_score = ?1 WHERE id = ?2", params![health, project_id])?;
    Ok(())
}

// ---------- portfolio / dashboard ----------

pub fn open_findings_all(conn: &Connection) -> rusqlite::Result<Vec<Finding>> {
    let sql = format!(
        "SELECT {FINDING_COLS} FROM finding f
         JOIN axis_result ar ON ar.project_id = f.project_id AND ar.axis = f.axis AND ar.scan_id = f.scan_id AND ar.status = 'complete'
         LEFT JOIN finding_state fs ON fs.project_id = f.project_id AND fs.fingerprint = f.fingerprint
         WHERE (fs.user_state IS NULL OR fs.user_state = 'open'
                OR (fs.user_state = 'snoozed' AND fs.snoozed_until IS NOT NULL AND fs.snoozed_until < ?1))
         ORDER BY CASE f.severity WHEN 'critical' THEN 0 WHEN 'suggested' THEN 1 ELSE 2 END, f.id"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows: Vec<Finding> = stmt
        .query_map(params![now_epoch()], |r| row_to_finding(conn, r))?
        .flatten()
        .collect();
    Ok(rows)
}

pub fn priority_list(conn: &Connection, filter_axis: Option<&str>) -> rusqlite::Result<Vec<PriorityItem>> {
    let findings = open_findings_all(conn)?;
    let projects = list_projects(conn)?;
    let name_of = |id: i64| {
        projects
            .iter()
            .find(|p| p.id == id)
            .map(|p| p.name.clone())
            .unwrap_or_default()
    };
    let health_of = |id: i64| {
        projects
            .iter()
            .find(|p| p.id == id)
            .and_then(|p| p.health_score)
            .unwrap_or(100)
    };
    // Frequency: same finding_type recurring across projects rises (spec §5.5).
    let mut freq: std::collections::HashMap<String, i64> = std::collections::HashMap::new();
    for f in &findings {
        let mut set: std::collections::HashSet<i64> = std::collections::HashSet::new();
        for g in &findings {
            if g.finding_type == f.finding_type && g.axis == f.axis {
                set.insert(g.project_id);
            }
        }
        freq.insert(format!("{}|{}", f.axis, f.finding_type), set.len() as i64);
    }
    let mut items: Vec<(i64, i64, i64, Finding)> = findings
        .into_iter()
        .filter(|f| filter_axis.map(|a| f.axis == a).unwrap_or(true))
        .map(|f| {
            let sev_rank = match f.severity.as_str() {
                "critical" => 0,
                "suggested" => 1,
                _ => 2,
            };
            let occurrences = *freq.get(&format!("{}|{}", f.axis, f.finding_type)).unwrap_or(&1);
            let health = health_of(f.project_id);
            (sev_rank, occurrences, health, f)
        })
        .collect();
    // severity → frequency (desc) → health impact (worst project first)
    items.sort_by(|a, b| a.0.cmp(&b.0).then(b.1.cmp(&a.1)).then(a.2.cmp(&b.2)));
    Ok(items
        .into_iter()
        .enumerate()
        .map(|(i, (_, occurrences, _, f))| PriorityItem {
            rank: i as i64 + 1,
            severity: f.severity,
            title: f.title,
            recommendation: f.recommendation,
            project_id: f.project_id,
            project_name: name_of(f.project_id),
            axis: f.axis,
            finding_id: f.id,
            occurrences,
        })
        .collect())
}

pub fn portfolio(conn: &Connection) -> rusqlite::Result<PortfolioReport> {
    let projects = list_projects(conn)?;
    let analyzed: Vec<&Project> = projects.iter().filter(|p| p.status == "analyzed").collect();
    let avg_health = if analyzed.is_empty() {
        None
    } else {
        Some(analyzed.iter().filter_map(|p| p.health_score).sum::<i64>() / analyzed.len() as i64)
    };
    let findings = open_findings_all(conn)?;
    let total_criticals = findings.iter().filter(|f| f.severity == "critical").count() as i64;

    // Most common issue by finding_type across projects.
    let mut by_type: std::collections::HashMap<(String, String), (std::collections::HashSet<i64>, String)> =
        std::collections::HashMap::new();
    for f in &findings {
        let entry = by_type
            .entry((f.axis.clone(), f.finding_type.clone()))
            .or_insert_with(|| (std::collections::HashSet::new(), f.title.clone()));
        entry.0.insert(f.project_id);
    }
    let most_common = by_type
        .iter()
        .max_by_key(|(_, (set, _))| set.len())
        .filter(|(_, (set, _))| set.len() >= 2)
        .map(|((axis, _), (set, title))| MostCommon {
            title: title.clone(),
            count: set.len() as i64,
            axis: axis.clone(),
        });

    // Heatmap rows, worst-first.
    let mut heatmap = Vec::new();
    for p in &projects {
        if p.status != "analyzed" {
            continue;
        }
        let mut cells = Vec::new();
        for axis in AXES {
            let status: Option<String> = conn
                .query_row(
                    "SELECT status FROM axis_result WHERE project_id = ?1 AND axis = ?2",
                    params![p.id, axis],
                    |r| r.get(0),
                )
                .optional()?;
            let axis_findings: Vec<&Finding> = findings
                .iter()
                .filter(|f| f.project_id == p.id && f.axis == axis)
                .collect();
            let state = match status.as_deref() {
                None => "not_run",
                Some("failed") => "error",
                Some(_) => {
                    if axis_findings.iter().any(|f| f.severity == "critical") {
                        "critical"
                    } else if axis_findings.iter().any(|f| f.severity == "suggested") {
                        "suggested"
                    } else if !axis_findings.is_empty() {
                        "optional"
                    } else {
                        "clean"
                    }
                }
            };
            cells.push(HeatCell {
                axis: axis.to_string(),
                state: state.into(),
                count: axis_findings.len() as i64,
            });
        }
        heatmap.push(HeatmapRow {
            project_id: p.id,
            project_name: p.name.clone(),
            health_score: p.health_score,
            cells,
        });
    }
    heatmap.sort_by_key(|r| r.health_score.unwrap_or(101));

    let (last_run_at, axes_in_last_run, scope_note) = last_run_meta(conn)?;
    let priority = priority_list(conn, None)?;
    Ok(PortfolioReport {
        analyzed: analyzed.len() as i64,
        total: projects.len() as i64,
        avg_health,
        total_criticals,
        most_common,
        scope_note,
        last_run_at,
        heatmap,
        axes_in_last_run,
        priority,
    })
}

fn last_run_meta(conn: &Connection) -> rusqlite::Result<(Option<i64>, Vec<String>, String)> {
    let row: Option<(i64, String, String)> = conn
        .query_row(
            "SELECT finished_at, axes_run, run_mode_label FROM scan WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?;
    match row {
        Some((at, axes_raw, label)) => Ok((
            Some(at),
            serde_json::from_str(&axes_raw).unwrap_or_default(),
            label,
        )),
        None => Ok((None, vec![], String::new())),
    }
}

pub fn dashboard(conn: &Connection) -> rusqlite::Result<DashboardData> {
    let root = get_root(conn);
    let projects = list_projects(conn)?;
    let analyzed: Vec<&Project> = projects.iter().filter(|p| p.status == "analyzed").collect();
    let avg_health = if analyzed.is_empty() {
        None
    } else {
        Some(analyzed.iter().filter_map(|p| p.health_score).sum::<i64>() / analyzed.len() as i64)
    };
    // Delta vs each project's previous scan snapshot.
    let mut prev_sum = 0i64;
    let mut prev_n = 0i64;
    for p in &analyzed {
        let prev: Option<i64> = conn
            .query_row(
                "SELECT health_score_at_scan FROM scan WHERE project_id = ?1 AND status != 'running' ORDER BY id DESC LIMIT 1 OFFSET 1",
                params![p.id],
                |r| r.get(0),
            )
            .optional()?
            .flatten();
        if let Some(v) = prev {
            prev_sum += v;
            prev_n += 1;
        }
    }
    let avg_health_delta = match (avg_health, prev_n) {
        (Some(cur), n) if n > 0 => Some(cur - prev_sum / n),
        _ => None,
    };
    let open_criticals: i64 = projects.iter().map(|p| p.open_critical).sum();
    let criticals_projects = projects.iter().filter(|p| p.open_critical > 0).count() as i64;
    let week_ago = now_epoch() - 7 * 86400;
    let resolved_7d: i64 = conn.query_row(
        "SELECT COUNT(*) FROM finding_state WHERE user_state = 'resolved' AND resolved_at > ?1",
        params![week_ago],
        |r| r.get(0),
    )?;
    let last_full_scan_at: Option<i64> = conn
        .query_row(
            "SELECT MAX(finished_at) FROM scan WHERE finished_at IS NOT NULL",
            [],
            |r| r.get(0),
        )
        .optional()?
        .flatten();
    let mut needs_attention = priority_list(conn, None)?;
    needs_attention.truncate(5);
    Ok(DashboardData {
        root,
        analyzed_count: analyzed.len() as i64,
        projects,
        avg_health,
        avg_health_delta,
        open_criticals,
        criticals_projects,
        resolved_7d,
        last_full_scan_at,
        needs_attention,
    })
}

// ---------- history ----------

pub fn history(conn: &Connection, project_id: i64) -> rusqlite::Result<Vec<ScanRow>> {
    let mut stmt = conn.prepare(
        "SELECT id, project_id, scope, axes_run, started_at, finished_at, status, health_score_at_scan, run_mode_label
         FROM scan WHERE project_id = ?1 AND status != 'running' ORDER BY id DESC",
    )?;
    let mut rows: Vec<ScanRow> = stmt
        .query_map(params![project_id], |r| {
            let axes_raw: String = r.get(3)?;
            Ok(ScanRow {
                id: r.get(0)?,
                project_id: r.get(1)?,
                scope: r.get(2)?,
                axes_run: serde_json::from_str(&axes_raw).unwrap_or_default(),
                started_at: r.get(4)?,
                finished_at: r.get(5)?,
                status: r.get(6)?,
                health_score_at_scan: r.get(7)?,
                run_mode_label: r.get(8)?,
                critical: 0,
                suggested: 0,
                optional: 0,
            })
        })?
        .flatten()
        .collect();
    for row in &mut rows {
        let (c, s, o) = conn.query_row(
            "SELECT
                SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END),
                SUM(CASE WHEN severity = 'suggested' THEN 1 ELSE 0 END),
                SUM(CASE WHEN severity = 'optional' THEN 1 ELSE 0 END)
             FROM finding WHERE scan_id = ?1",
            params![row.id],
            |r| {
                Ok((
                    r.get::<_, Option<i64>>(0)?.unwrap_or(0),
                    r.get::<_, Option<i64>>(1)?.unwrap_or(0),
                    r.get::<_, Option<i64>>(2)?.unwrap_or(0),
                ))
            },
        )?;
        row.critical = c;
        row.suggested = s;
        row.optional = o;
    }
    Ok(rows)
}

pub fn diff_scans(conn: &Connection, project_id: i64, a: i64, b: i64) -> rusqlite::Result<ScanDiff> {
    // a = older, b = newer
    let load = |scan_id: i64| -> rusqlite::Result<Vec<(String, String, String, String)>> {
        let mut stmt = conn.prepare(
            "SELECT fingerprint, title, axis, severity FROM finding WHERE scan_id = ?1",
        )?;
        // Collected into a local first: returning the iterator expression
        // directly keeps a temporary borrowing `stmt` alive to the end of the
        // block, which outlives `stmt` itself (E0597).
        let rows: Vec<(String, String, String, String)> = stmt
            .query_map(params![scan_id], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?))
            })?
            .flatten()
            .collect();
        Ok(rows)
    };
    let old = load(a)?;
    let new = load(b)?;
    let open_scans_of = |fp: &str| -> i64 {
        conn.query_row(
            "SELECT COUNT(DISTINCT scan_id) FROM finding WHERE project_id = ?1 AND fingerprint = ?2",
            params![project_id, fp],
            |r| r.get(0),
        )
        .unwrap_or(1)
    };
    let to_item = |(fp, title, axis, severity): &(String, String, String, String)| DiffItem {
        fingerprint: fp.clone(),
        title: title.clone(),
        axis: axis.clone(),
        severity: severity.clone(),
        open_scans: open_scans_of(fp),
    };
    let new_fps: std::collections::HashSet<&String> = new.iter().map(|x| &x.0).collect();
    let old_fps: std::collections::HashSet<&String> = old.iter().map(|x| &x.0).collect();
    Ok(ScanDiff {
        resolved: old.iter().filter(|x| !new_fps.contains(&x.0)).map(to_item).collect(),
        new_items: new.iter().filter(|x| !old_fps.contains(&x.0)).map(to_item).collect(),
        persisting: new.iter().filter(|x| old_fps.contains(&x.0)).map(to_item).collect(),
    })
}

// ---------- profile & ideas ----------

pub fn get_profile(conn: &Connection) -> Profile {
    let raw: Option<String> = conn
        .query_row("SELECT data FROM profile WHERE id = 1", [], |r| r.get(0))
        .optional()
        .ok()
        .flatten();
    raw.and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

pub fn save_profile(conn: &Connection, p: &Profile) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO profile (id, data) VALUES (1, ?1) ON CONFLICT(id) DO UPDATE SET data = ?1",
        params![serde_json::to_string(p).unwrap_or_default()],
    )?;
    Ok(())
}

pub fn favorites(conn: &Connection) -> rusqlite::Result<Vec<Idea>> {
    let mut stmt =
        conn.prepare("SELECT data FROM favorite_idea ORDER BY favorited_at DESC")?;
    // Collected before returning so the borrow of `stmt` ends inside the
    // function body rather than outliving it (E0597).
    let out: Vec<Idea> = stmt
        .query_map([], |r| r.get::<_, String>(0))?
        .flatten()
        .filter_map(|s| serde_json::from_str(&s).ok())
        .collect();
    Ok(out)
}

pub fn set_favorite(conn: &Connection, idea: &Idea, favorite: bool) -> rusqlite::Result<()> {
    if favorite {
        let mut stored = idea.clone();
        stored.is_favorite = true;
        conn.execute(
            "INSERT INTO favorite_idea (id, data, favorited_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(id) DO UPDATE SET data = ?2",
            params![idea.id, serde_json::to_string(&stored).unwrap_or_default(), now_epoch()],
        )?;
    } else {
        conn.execute("DELETE FROM favorite_idea WHERE id = ?1", params![idea.id])?;
    }
    Ok(())
}

// ---------- dependency checks & screenshots ----------

pub fn save_dependency_checks(
    conn: &Connection,
    project_id: i64,
    checks: &[DependencyCheck],
) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM dependency_check WHERE project_id = ?1", params![project_id])?;
    for c in checks {
        conn.execute(
            "INSERT OR REPLACE INTO dependency_check (project_id, ecosystem, name, installed_version, latest_version, gap, gap_count, severity, checked_at, source)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                c.project_id, c.ecosystem, c.name, c.installed_version, c.latest_version,
                c.gap, c.gap_count, c.severity, c.checked_at, c.source
            ],
        )?;
    }
    Ok(())
}

pub fn save_screenshot(
    conn: &Connection,
    project_id: i64,
    image_ref: &str,
    critique: Option<&serde_json::Value>,
) -> rusqlite::Result<i64> {
    conn.execute(
        "INSERT INTO screenshot (project_id, image_ref, attached_at, critique_payload) VALUES (?1, ?2, ?3, ?4)",
        params![project_id, image_ref, now_epoch(), critique.map(|c| c.to_string())],
    )?;
    Ok(conn.last_insert_rowid())
}

pub fn clear_results(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "DELETE FROM finding; DELETE FROM finding_state; DELETE FROM axis_result;
         DELETE FROM scan; DELETE FROM dependency_check; DELETE FROM screenshot;
         UPDATE project SET health_score = NULL, last_analyzed_at = NULL,
             status = CASE WHEN status = 'unreadable' THEN 'unreadable' ELSE 'detected' END;",
    )
}

/// Full local wipe — everything the store holds, not just results: the root,
/// projects, About-Me profile, favorited ideas and settings all go, leaving the
/// app in first-run state (Settings → Data & privacy → "Delete all local data
/// & reset"; PRIVACY.md). Child rows go before their parents so the
/// `foreign_keys = ON` pragma stays satisfied.
pub fn reset_all(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "DELETE FROM finding; DELETE FROM finding_state; DELETE FROM axis_result;
         DELETE FROM scan; DELETE FROM dependency_check; DELETE FROM screenshot;
         DELETE FROM project; DELETE FROM root; DELETE FROM profile;
         DELETE FROM favorite_idea; DELETE FROM app_settings; DELETE FROM pending_run;",
    )?;
    // AUTOINCREMENT counters — absent only if no such table was ever written.
    let _ = conn.execute_batch("DELETE FROM sqlite_sequence;");
    // Deleted rows stay readable in freed pages until the file is rewritten, and
    // the WAL keeps pre-reset copies of its own. "Delete all local data" has to
    // mean it on disk, so reclaim both. VACUUM must run outside a transaction.
    conn.execute_batch("VACUUM;")?;
    let _ = conn.query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |_| Ok(()));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    fn db() -> Connection {
        crate::db::open(Path::new(":memory:")).expect("in-memory store")
    }

    fn pending(ids: &[i64]) -> PendingRun {
        PendingRun {
            project_ids: ids.to_vec(),
            axes: vec!["missing".into(), "ui".into()],
            from_version: "1.5.2".into(),
            saved_at: 1_700_000_000,
        }
    }

    #[test]
    fn a_pending_run_survives_until_it_is_cleared() {
        let conn = db();
        assert_eq!(get_pending_run(&conn), None);

        save_pending_run(&conn, &pending(&[3, 1, 2])).unwrap();
        assert_eq!(get_pending_run(&conn), Some(pending(&[3, 1, 2])));

        // A second update attempt replaces the note instead of adding one.
        save_pending_run(&conn, &pending(&[2])).unwrap();
        assert_eq!(get_pending_run(&conn), Some(pending(&[2])));

        clear_pending_run(&conn).unwrap();
        assert_eq!(get_pending_run(&conn), None);
    }

    #[test]
    fn runs_cut_short_by_a_closed_app_are_closed_at_startup() {
        let conn = db();
        conn.execute("INSERT INTO root (abs_path, added_at) VALUES ('/r', 0)", []).unwrap();
        for name in ["never", "before"] {
            conn.execute(
                "INSERT INTO project (name, abs_path, detected_type_id, root_id, status) VALUES (?1, ?2, 'generic', 1, 'analyzing')",
                params![name, format!("/r/{name}")],
            )
            .unwrap();
        }
        // "before" had a finished axis from an earlier scan; "never" had none.
        let scan = create_scan(&conn, 2, "batch", &["missing".to_string()], "Scan").unwrap();
        conn.execute(
            "INSERT INTO axis_result (scan_id, project_id, axis, status) VALUES (?1, 2, 'missing', 'complete')",
            params![scan],
        )
        .unwrap();
        create_scan(&conn, 1, "batch", &["missing".to_string()], "Scan").unwrap();

        recover_interrupted_runs(&conn).unwrap();

        let open: i64 = conn
            .query_row("SELECT COUNT(*) FROM scan WHERE status = 'running' OR finished_at IS NULL", [], |r| r.get(0))
            .unwrap();
        assert_eq!(open, 0);
        let status = |id: i64| -> String {
            conn.query_row("SELECT status FROM project WHERE id = ?1", params![id], |r| r.get(0)).unwrap()
        };
        assert_eq!(status(1), "detected");
        assert_eq!(status(2), "analyzed");
    }

    #[test]
    fn a_full_reset_drops_the_pending_run() {
        let conn = db();
        save_pending_run(&conn, &pending(&[1])).unwrap();
        reset_all(&conn).unwrap();
        assert_eq!(get_pending_run(&conn), None);
    }

    #[test]
    fn only_projects_that_still_exist_are_resumed() {
        let conn = db();
        conn.execute("INSERT INTO root (abs_path, added_at) VALUES ('/r', 0)", []).unwrap();
        for name in ["a", "b", "c"] {
            conn.execute(
                "INSERT INTO project (name, abs_path, detected_type_id, root_id) VALUES (?1, ?2, 'generic', 1)",
                params![name, format!("/r/{name}")],
            )
            .unwrap();
        }
        conn.execute("DELETE FROM project WHERE id = 2", []).unwrap();
        // Queue order is kept; the deleted project and an unknown id drop out.
        assert_eq!(existing_project_ids(&conn, &[3, 2, 1, 99]).unwrap(), vec![3, 1]);
        assert!(existing_project_ids(&conn, &[]).unwrap().is_empty());
    }
}
