"""User / session helpers shared by the auth and admin routes."""

from __future__ import annotations

import sqlite3
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import Cookie, HTTPException

from app.config import settings
from app.db import execute, query_one
from app.security import create_session_token, decode_session_token

PROVIDER = "helveticlabs"


def _now() -> datetime:
    return datetime.now(UTC)


def _is_bootstrap_admin(email: str) -> bool:
    """First account ever created becomes admin; the allowlist always wins.

    The bootstrap rule is what makes "sign up and you are the admin" work
    without a seeding step. Every account after the first is a plain user.
    """
    if email in settings.admin_email_list:
        return True
    if settings.admin_email_list:
        # An explicit allowlist is authoritative — do not also auto-promote.
        return False
    return query_one("SELECT 1 FROM users LIMIT 1") is None


def find_or_create_user(provider_user_id: str, email: str, display_name: str) -> sqlite3.Row:
    """Return the user row for an OAuth identity, creating or linking as needed."""
    email = email.lower().strip()

    linked = query_one(
        "SELECT user_id FROM oauth_accounts WHERE provider = ? AND provider_user_id = ?",
        (PROVIDER, provider_user_id),
    )
    if linked:
        user_id = str(linked["user_id"])
    else:
        existing = query_one("SELECT id FROM users WHERE email = ?", (email,))
        if existing:
            user_id = str(existing["id"])
        else:
            user_id = uuid.uuid4().hex
            execute(
                "INSERT INTO users (id, email, display_name, is_admin) VALUES (?, ?, ?, ?)",
                (user_id, email, display_name, int(_is_bootstrap_admin(email))),
            )
        execute(
            "INSERT INTO oauth_accounts (id, user_id, provider, provider_user_id, email)"
            " VALUES (?, ?, ?, ?, ?)",
            (uuid.uuid4().hex, user_id, PROVIDER, provider_user_id, email),
        )

    # An allowlisted email is promoted on every login, so adding someone to
    # ADMIN_EMAILS takes effect without touching the database by hand.
    if email in settings.admin_email_list:
        execute("UPDATE users SET is_admin = 1 WHERE id = ?", (user_id,))

    execute(
        "UPDATE users SET last_login_at = datetime('now'), display_name = ?"
        " WHERE id = ? AND ? != ''",
        (display_name, user_id, display_name),
    )

    row = query_one("SELECT * FROM users WHERE id = ?", (user_id,))
    assert row is not None
    return row


def start_session(user_id: str) -> str:
    """Create a session row and return the signed cookie value."""
    session_id = uuid.uuid4().hex
    expires = _now() + timedelta(seconds=settings.session_max_age_seconds)
    execute(
        "INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)",
        (session_id, user_id, expires.isoformat()),
    )
    return create_session_token(session_id)


def end_session(token: str) -> None:
    session_id = decode_session_token(token)
    if session_id:
        execute("DELETE FROM sessions WHERE id = ?", (session_id,))


def current_user(token: str | None) -> sqlite3.Row | None:
    """Resolve the session cookie to a user row, or None."""
    if not token:
        return None
    session_id = decode_session_token(token)
    if not session_id:
        return None

    session = query_one("SELECT user_id, expires_at FROM sessions WHERE id = ?", (session_id,))
    if session is None:
        return None
    try:
        expires = datetime.fromisoformat(str(session["expires_at"]))
    except ValueError:
        return None
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=UTC)
    if expires <= _now():
        execute("DELETE FROM sessions WHERE id = ?", (session_id,))
        return None

    execute("UPDATE sessions SET last_seen_at = datetime('now') WHERE id = ?", (session_id,))

    user = query_one("SELECT * FROM users WHERE id = ?", (session["user_id"],))
    if user is None or user["is_suspended"]:
        return None
    return user


def require_user(
    cs_session: str | None = Cookie(default=None, alias=settings.session_cookie_name),
) -> sqlite3.Row:
    """FastAPI dependency — 401 when there is no valid session."""
    user = current_user(cs_session)
    if user is None:
        raise HTTPException(status_code=401, detail="Not signed in")
    return user


def require_admin(
    cs_session: str | None = Cookie(default=None, alias=settings.session_cookie_name),
) -> sqlite3.Row:
    """FastAPI dependency — 401 unauthenticated, 403 signed in but not admin."""
    user = require_user(cs_session)
    if not user["is_admin"]:
        raise HTTPException(status_code=403, detail="Admin access required")
    return user


def user_payload(user: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": user["id"],
        "email": user["email"],
        "display_name": user["display_name"],
        "is_admin": bool(user["is_admin"]),
        "created_at": user["created_at"],
        "last_login_at": user["last_login_at"],
    }
