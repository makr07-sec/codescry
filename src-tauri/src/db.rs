//! Local SQLite store. Everything lives on-device (spec §9, §10 privacy).

use rusqlite::Connection;
use std::path::Path;

pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let conn = Connection::open(path)?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS root (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            abs_path TEXT NOT NULL,
            scan_depth INTEGER NOT NULL DEFAULT 1,
            added_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS project (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            abs_path TEXT NOT NULL UNIQUE,
            detected_type_id TEXT NOT NULL,
            detected_tech TEXT NOT NULL DEFAULT '[]',
            health_score INTEGER,
            last_analyzed_at INTEGER,
            status TEXT NOT NULL DEFAULT 'detected',
            root_id INTEGER NOT NULL REFERENCES root(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS scan (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            project_id INTEGER NOT NULL REFERENCES project(id) ON DELETE CASCADE,
            scope TEXT NOT NULL,
            axes_run TEXT NOT NULL DEFAULT '[]',
            started_at INTEGER NOT NULL,
            finished_at INTEGER,
            status TEXT NOT NULL DEFAULT 'running',
            health_score_at_scan INTEGER,
            run_mode_label TEXT NOT NULL DEFAULT ''
        );

        CREATE TABLE IF NOT EXISTS finding (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            fingerprint TEXT NOT NULL,
            scan_id INTEGER NOT NULL REFERENCES scan(id) ON DELETE CASCADE,
            project_id INTEGER NOT NULL REFERENCES project(id) ON DELETE CASCADE,
            axis TEXT NOT NULL,
            severity TEXT NOT NULL,
            title TEXT NOT NULL,
            explanation TEXT NOT NULL DEFAULT '',
            recommendation TEXT NOT NULL DEFAULT '',
            file_refs TEXT NOT NULL DEFAULT '[]',
            finding_type TEXT NOT NULL DEFAULT '',
            primary_target TEXT NOT NULL DEFAULT '',
            axis_payload TEXT,
            created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_finding_scan ON finding(scan_id);
        CREATE INDEX IF NOT EXISTS idx_finding_project ON finding(project_id, axis);

        -- Durable per-fingerprint user state; survives re-scans (spec §7).
        CREATE TABLE IF NOT EXISTS finding_state (
            project_id INTEGER NOT NULL,
            fingerprint TEXT NOT NULL,
            user_state TEXT NOT NULL DEFAULT 'open',
            reopened INTEGER NOT NULL DEFAULT 0,
            resolved_at INTEGER,
            snoozed_until INTEGER,
            PRIMARY KEY (project_id, fingerprint)
        );

        -- Current result per (project, axis) — partial runs stay legible.
        CREATE TABLE IF NOT EXISTS axis_result (
            project_id INTEGER NOT NULL,
            axis TEXT NOT NULL,
            scan_id INTEGER NOT NULL,
            status TEXT NOT NULL,
            error TEXT,
            finished_at INTEGER,
            payload TEXT,
            PRIMARY KEY (project_id, axis)
        );

        CREATE TABLE IF NOT EXISTS dependency_check (
            project_id INTEGER NOT NULL REFERENCES project(id) ON DELETE CASCADE,
            ecosystem TEXT NOT NULL,
            name TEXT NOT NULL,
            installed_version TEXT NOT NULL,
            latest_version TEXT,
            gap TEXT,
            gap_count INTEGER NOT NULL DEFAULT 0,
            severity TEXT,
            checked_at INTEGER NOT NULL,
            source TEXT NOT NULL DEFAULT 'unknown',
            PRIMARY KEY (project_id, ecosystem, name)
        );

        CREATE TABLE IF NOT EXISTS screenshot (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            project_id INTEGER NOT NULL REFERENCES project(id) ON DELETE CASCADE,
            image_ref TEXT NOT NULL,
            attached_at INTEGER NOT NULL,
            critique_payload TEXT
        );

        CREATE TABLE IF NOT EXISTS profile (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            data TEXT NOT NULL
        );

        -- Only favorites persist (spec Decision 8).
        CREATE TABLE IF NOT EXISTS favorite_idea (
            id TEXT PRIMARY KEY,
            data TEXT NOT NULL,
            favorited_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS app_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            data TEXT NOT NULL
        );

        -- The run an in-app update interrupted (types::PendingRun).
        CREATE TABLE IF NOT EXISTS pending_run (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            data TEXT NOT NULL
        );
        "#,
    )?;
    Ok(conn)
}
