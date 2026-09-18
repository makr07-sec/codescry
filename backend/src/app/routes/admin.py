"""Admin console API — analytics and payment reporting.

Every route here is gated by `require_admin`: a signed-in non-admin gets 403,
an anonymous caller 401.

Three sources feed the console, each reporting its own `configured` flag so an
unwired integration reads as "not set up" rather than as zero activity:

  * accounts  — this server's SQLite (who signed in, when)
  * traffic   — the Plausible Stats API (the website's existing analytics)
  * payments  — the `payments` table, filled by a future provider webhook
"""

from __future__ import annotations

import sqlite3
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, Query

from app.auth import require_admin, user_payload
from app.db import query, query_one
from app.services import payments, plausible

router = APIRouter(prefix="/api/admin", tags=["admin"])

DEFAULT_WINDOW_DAYS = 30
MAX_WINDOW_DAYS = 365


def _since(days: int) -> str:
    return (datetime.now(UTC) - timedelta(days=days)).date().isoformat()


def _accounts(days: int) -> dict[str, Any]:
    since = _since(days)
    users_row = query_one(
        "SELECT COUNT(*) AS total,"
        " COALESCE(SUM(is_admin), 0) AS admins,"
        " COALESCE(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END), 0) AS new_in_window"
        " FROM users",
        (since,),
    )
    logins_row = query_one("SELECT COUNT(*) AS n FROM sessions WHERE created_at >= ?", (since,))
    active_row = query_one(
        "SELECT COUNT(DISTINCT user_id) AS n FROM sessions WHERE last_seen_at >= ?", (since,)
    )
    return {
        "total": int(users_row["total"]) if users_row else 0,
        "admins": int(users_row["admins"]) if users_row else 0,
        "new_in_window": int(users_row["new_in_window"]) if users_row else 0,
        "active_in_window": int(active_row["n"]) if active_row else 0,
        "logins_in_window": int(logins_row["n"]) if logins_row else 0,
    }


@router.get("/stats", summary="Everything the admin console shows on one screen")
async def stats(
    days: int = Query(default=DEFAULT_WINDOW_DAYS, ge=1, le=MAX_WINDOW_DAYS),
    admin: sqlite3.Row = Depends(require_admin),  # noqa: B008 — FastAPI dependency
) -> dict[str, Any]:
    return {
        "window_days": days,
        "generated_at": datetime.now(UTC).isoformat(),
        "accounts": _accounts(days),
        "traffic": await plausible.traffic(days),
        "payments": payments.summary(),
    }


@router.get("/payments", summary="Recorded payments (empty until a provider is wired up)")
def list_payments(
    limit: int = Query(default=50, ge=1, le=500),
    admin: sqlite3.Row = Depends(require_admin),  # noqa: B008 — FastAPI dependency
) -> dict[str, Any]:
    return {"summary": payments.summary(), "items": payments.recent(limit)}


@router.get("/users", summary="Accounts that have signed in")
def list_users(
    limit: int = Query(default=100, ge=1, le=1000),
    admin: sqlite3.Row = Depends(require_admin),  # noqa: B008 — FastAPI dependency
) -> dict[str, Any]:
    rows = query("SELECT * FROM users ORDER BY created_at DESC LIMIT ?", (limit,))
    return {"items": [user_payload(r) for r in rows]}
