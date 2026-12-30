"""Shared fixtures — every test gets its own throwaway SQLite file."""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any, ClassVar, Self

import pytest
from fastapi.testclient import TestClient

from app import db, ratelimit
from app.config import settings
from app.main import app


@pytest.fixture(autouse=True)
def temp_db(tmp_path: Any) -> Iterator[None]:
    original = settings.admin_db_path
    settings.admin_db_path = str(tmp_path / "admin.db")
    db.reset_connection()
    yield
    db.reset_connection()
    settings.admin_db_path = original


@pytest.fixture(autouse=True)
def strong_session_secret(monkeypatch: pytest.MonkeyPatch) -> None:
    """The app refuses to start with the default secret, so tests bring their own."""
    monkeypatch.setattr(settings, "session_secret", "tests-only-" + "x" * 32)
    monkeypatch.setattr(settings, "dev_allow_weak_session_secret", False)


@pytest.fixture(autouse=True)
def fresh_rate_limits() -> Iterator[None]:
    """The limiter is module-level state; every test starts with an empty window."""
    ratelimit.reset()
    yield
    ratelimit.reset()


@pytest.fixture()
def oauth_env() -> Iterator[None]:
    """Pretend the HelveticLabs client credentials are configured."""
    before = (
        settings.helveticoauth_client_id,
        settings.helveticoauth_client_secret,
        settings.helveticoauth_redirect_uri,
        settings.app_base_url,
        settings.session_cookie_secure,
        settings.admin_emails,
    )
    settings.helveticoauth_client_id = "test-client"
    settings.helveticoauth_client_secret = "test-secret"
    settings.helveticoauth_redirect_uri = "http://testserver/api/auth/oauth/helveticlabs/callback"
    settings.app_base_url = "http://localhost:5173"
    settings.session_cookie_secure = False  # TestClient speaks http
    settings.admin_emails = ""
    yield
    (
        settings.helveticoauth_client_id,
        settings.helveticoauth_client_secret,
        settings.helveticoauth_redirect_uri,
        settings.app_base_url,
        settings.session_cookie_secure,
        settings.admin_emails,
    ) = before


@pytest.fixture()
def client() -> Iterator[TestClient]:
    with TestClient(app) as c:
        yield c


class FakeResponse:
    def __init__(self, payload: dict[str, Any]) -> None:
        self._payload = payload

    def raise_for_status(self) -> None:
        return None

    def json(self) -> dict[str, Any]:
        return self._payload


class FakeAsyncClient:
    """Stands in for httpx.AsyncClient in the OAuth code exchange.

    `identities` maps an authorization code to the userinfo it resolves to, so a
    test can log in as two different people in one run.
    """

    identities: ClassVar[dict[str, dict[str, Any]]] = {}

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        self._last_code = ""

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(self, *args: object) -> None:
        return None

    async def post(self, url: str, **kwargs: Any) -> FakeResponse:
        self._last_code = str(kwargs.get("data", {}).get("code", ""))
        return FakeResponse({"access_token": f"token-for-{self._last_code}"})

    async def get(self, url: str, **kwargs: Any) -> FakeResponse:
        token = str(kwargs.get("headers", {}).get("Authorization", ""))
        code = token.removeprefix("Bearer token-for-")
        return FakeResponse(self.identities.get(code, {}))


@pytest.fixture()
def fake_helvetic(monkeypatch: pytest.MonkeyPatch) -> type[FakeAsyncClient]:
    FakeAsyncClient.identities = {
        "code-owner": {"sub": "hl-1", "email": "owner@example.com", "name": "Owner"},
        "code-other": {"sub": "hl-2", "email": "other@example.com", "name": "Other"},
        "code-noemail": {"sub": "hl-3", "name": "No Email"},
    }
    monkeypatch.setattr("app.routes.auth_helvetic.httpx.AsyncClient", FakeAsyncClient)
    return FakeAsyncClient
