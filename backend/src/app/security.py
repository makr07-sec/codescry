"""Signed OAuth state and session cookies (itsdangerous)."""

from __future__ import annotations

import secrets
from typing import cast

from itsdangerous import BadData, URLSafeTimedSerializer

from app.config import settings

OAUTH_STATE_MAX_AGE_SECONDS = 600  # 10 minutes


def _serializer() -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(settings.session_secret)


def create_oauth_state(provider: str) -> str:
    """Signed, time-limited CSRF state. The nonce makes every state unique even
    when two logins start within the same second."""
    return _serializer().dumps(
        {"p": provider, "n": secrets.token_urlsafe(8)}, salt="oauth-state"
    )


def verify_oauth_state(state: str, provider: str) -> bool:
    if not state:
        return False
    try:
        data = _serializer().loads(
            state, salt="oauth-state", max_age=OAUTH_STATE_MAX_AGE_SECONDS
        )
    except BadData:
        # Covers BadSignature and SignatureExpired — a forged or stale state.
        return False
    return isinstance(data, dict) and data.get("p") == provider


def create_session_token(session_id: str) -> str:
    return _serializer().dumps(session_id, salt="session")


def decode_session_token(token: str) -> str | None:
    """Return the session id, or None if the token is forged or expired."""
    if not token:
        return None
    try:
        return cast(
            str | None,
            _serializer().loads(
                token, salt="session", max_age=settings.session_max_age_seconds
            ),
        )
    except BadData:
        # Covers BadSignature and SignatureExpired — a forged or stale cookie.
        return None
