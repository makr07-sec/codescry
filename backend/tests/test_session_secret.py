"""The server refuses to start with a SESSION_SECRET that can be guessed."""

from __future__ import annotations

import secrets
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import DEV_SESSION_SECRET, Settings, settings
from app.main import app

pytestmark = pytest.mark.regression

ENV_EXAMPLE = Path(__file__).resolve().parents[2] / ".env.example"
WEAK_SECRETS = ["", "   ", DEV_SESSION_SECRET, "x" * 31]


def _start() -> int:
    """Run the app's startup, then answer one request."""
    with TestClient(app) as client:
        return client.get("/health").status_code


@pytest.mark.parametrize("secret", WEAK_SECRETS)
def test_startup_fails_with_a_weak_secret(secret: str, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "session_secret", secret)

    with pytest.raises(RuntimeError, match="^SESSION_SECRET ") as error:
        _start()

    message = str(error.value)
    assert "secrets.token_urlsafe(48)" in message
    if secret.strip():
        assert secret not in message


@pytest.mark.parametrize("secret", ["x" * 32, secrets.token_urlsafe(48)], ids=["32", "generated"])
def test_startup_succeeds_with_a_strong_secret(
    secret: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "session_secret", secret)
    assert _start() == 200


@pytest.mark.parametrize("secret", WEAK_SECRETS)
def test_local_development_setting_allows_a_weak_secret(
    secret: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "session_secret", secret)
    monkeypatch.setattr(settings, "dev_allow_weak_session_secret", True)
    assert _start() == 200


def test_an_unedited_env_example_does_not_start(monkeypatch: pytest.MonkeyPatch) -> None:
    """Covers any placeholder .env.example ships, and that the opt-out is off in it."""
    monkeypatch.delenv("SESSION_SECRET", raising=False)
    monkeypatch.delenv("DEV_ALLOW_WEAK_SESSION_SECRET", raising=False)
    example = Settings(_env_file=ENV_EXAMPLE)
    monkeypatch.setattr(settings, "session_secret", example.session_secret)
    monkeypatch.setattr(
        settings, "dev_allow_weak_session_secret", example.dev_allow_weak_session_secret
    )

    with pytest.raises(RuntimeError, match="^SESSION_SECRET "):
        _start()


def test_local_development_setting_is_off_by_default() -> None:
    assert Settings.model_fields["dev_allow_weak_session_secret"].default is False
