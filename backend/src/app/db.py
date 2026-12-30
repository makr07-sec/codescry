"""SQLite store for the admin console.

Deliberately separate from the desktop app's database: this one only ever holds
website-side data (who signed in, payment records).
No project, scan or finding data ever reaches it — the app stays local-first.
"""

from __future__ import annotations

import sqlite3
import threading
from typing import Any

from app.config import settings

_local = threading.local()

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE,
    display_name  TEXT NOT NULL DEFAULT '',
    is_admin      INTEGER NOT NULL DEFAULT 0,
    is_suspended  INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS oauth_accounts (
    id               TEXT PRIMARY KEY,
    user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider         TEXT NOT NULL,
    provider_user_id TEXT NOT NULL,
    email            TEXT NOT NULL DEFAULT '',
    created_at       TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (provider, provider_user_id)
);

CREATE TABLE IF NOT EXISTS sessions (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- Populated by whichever payment provider is wired up later (see
-- app/services/payments.py). Empty until then; the admin console says so.
CREATE TABLE IF NOT EXISTS payments (
    id            TEXT PRIMARY KEY,
    provider      TEXT NOT NULL,
    email         TEXT NOT NULL DEFAULT '',
    product       TEXT NOT NULL DEFAULT '',
    amount_cents  INTEGER NOT NULL DEFAULT 0,
    currency      TEXT NOT NULL DEFAULT 'EUR',
    status        TEXT NOT NULL DEFAULT 'unknown',
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_payments_created ON payments(created_at);
"""


def get_db() -> sqlite3.Connection:
    """Return this thread's connection, creating the schema on first use.

    Worker threads outlive an event loop (anyio 4.17+), so a cached connection
    may still point at an earlier `admin_db_path`; it is replaced then.
    """
    conn: sqlite3.Connection | None = getattr(_local, "conn", None)
    path = settings.admin_db_path
    if conn is not None and getattr(_local, "path", None) != path:
        conn.close()
        conn = None
    if conn is None:
        conn = sqlite3.connect(path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.executescript(SCHEMA)
        conn.commit()
        _local.conn = conn
        _local.path = path
    return conn


def reset_connection() -> None:
    """Drop the cached connection (tests point admin_db_path at a temp file)."""
    conn: sqlite3.Connection | None = getattr(_local, "conn", None)
    if conn is not None:
        conn.close()
    _local.conn = None


def query(sql: str, params: tuple[Any, ...] = ()) -> list[sqlite3.Row]:
    return list(get_db().execute(sql, params).fetchall())


def query_one(sql: str, params: tuple[Any, ...] = ()) -> sqlite3.Row | None:
    row: sqlite3.Row | None = get_db().execute(sql, params).fetchone()
    return row


def execute(sql: str, params: tuple[Any, ...] = ()) -> None:
    conn = get_db()
    conn.execute(sql, params)
    conn.commit()
