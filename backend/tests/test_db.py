"""The per-thread SQLite connection follows the configured path."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest

from app import db
from app.config import settings

pytestmark = pytest.mark.regression


def test_a_reused_worker_thread_follows_a_changed_path(tmp_path: Path) -> None:
    """Worker threads outlive an event loop, so they must not keep the old file."""
    settings.admin_db_path = str(tmp_path / "first.db")
    with ThreadPoolExecutor(max_workers=1) as pool:
        pool.submit(
            db.execute, "INSERT INTO users (id, email) VALUES (?, ?)", ("u1", "a@example.com")
        ).result()
        assert pool.submit(db.query_one, "SELECT id FROM users").result() is not None

        settings.admin_db_path = str(tmp_path / "second.db")
        assert pool.submit(db.query_one, "SELECT id FROM users").result() is None
        pool.submit(db.reset_connection).result()
