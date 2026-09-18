"""Admin gating, analytics and payment reporting."""

from __future__ import annotations

from typing import Any, Self

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import settings
from tests.test_auth_helvetic import login

pytestmark = [
    pytest.mark.regression,
    pytest.mark.usefixtures("oauth_env", "fake_helvetic"),
]


def test_first_account_becomes_admin(client: TestClient) -> None:
    login(client)
    assert client.get("/api/auth/me").json()["is_admin"] is True


def test_second_account_is_not_admin(client: TestClient) -> None:
    login(client, "code-owner")
    client.post("/api/auth/logout")

    login(client, "code-other")
    me = client.get("/api/auth/me").json()
    assert me["email"] == "other@example.com"
    assert me["is_admin"] is False


def test_admin_emails_allowlist_overrides_the_bootstrap_rule(client: TestClient) -> None:
    settings.admin_emails = "other@example.com"

    login(client, "code-owner")
    assert client.get("/api/auth/me").json()["is_admin"] is False
    client.post("/api/auth/logout")

    login(client, "code-other")
    assert client.get("/api/auth/me").json()["is_admin"] is True


def test_stats_requires_authentication(client: TestClient) -> None:
    assert client.get("/api/admin/stats").status_code == 401


def test_stats_forbidden_for_non_admins(client: TestClient) -> None:
    login(client, "code-owner")
    client.post("/api/auth/logout")
    login(client, "code-other")

    assert client.get("/api/admin/stats").status_code == 403
    assert client.get("/api/admin/payments").status_code == 403
    assert client.get("/api/admin/users").status_code == 403


def test_stats_counts_accounts_and_logins(client: TestClient) -> None:
    login(client)

    accounts = client.get("/api/admin/stats").json()["accounts"]
    assert accounts["total"] == 1
    assert accounts["admins"] == 1
    assert accounts["new_in_window"] == 1
    assert accounts["logins_in_window"] == 1
    assert accounts["active_in_window"] == 1


# ── Traffic (Plausible) ───────────────────────────────────────────────────────


def test_traffic_reports_not_configured_without_an_api_key(client: TestClient) -> None:
    login(client)
    assert client.get("/api/admin/stats").json()["traffic"] == {
        "configured": False,
        "site_id": "",
    }


def test_traffic_is_proxied_from_plausible(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The key stays server-side and the console gets aggregates + a series."""
    seen: list[tuple[str, dict[str, Any]]] = []

    payloads = {
        "aggregate": {
            "results": {
                "visitors": {"value": 812},
                "pageviews": {"value": 1904},
                "bounce_rate": {"value": 41},
                "visit_duration": {"value": 96},
            }
        },
        "timeseries": {"results": [{"date": "2026-09-09", "visitors": 12, "pageviews": 30}]},
        "breakdown": {"results": [{"page": "/", "pageviews": 1400}]},
    }

    class FakeClient:
        def __init__(self, *args: Any, **kwargs: Any) -> None:
            self.headers = kwargs.get("headers", {})

        async def __aenter__(self) -> Self:
            return self

        async def __aexit__(self, *args: object) -> None:
            return None

        async def get(self, url: str, **kwargs: Any) -> Any:
            endpoint = url.rstrip("/").rsplit("/", 1)[-1]
            seen.append((endpoint, dict(kwargs.get("params", {}))))

            class Res:
                def raise_for_status(self) -> None:
                    return None

                def json(self) -> dict[str, Any]:
                    return payloads[endpoint]

            return Res()

    login(client)

    # Patch only after signing in: both modules import the same `httpx`, so
    # replacing AsyncClient here would otherwise break the OAuth exchange too.
    settings.plausible_site_id = "codescry.app"
    settings.plausible_api_key = "plausible-key"
    monkeypatch.setattr("app.services.plausible.httpx.AsyncClient", FakeClient)
    try:
        traffic = client.get("/api/admin/stats?days=30").json()["traffic"]
    finally:
        settings.plausible_site_id = ""
        settings.plausible_api_key = ""

    assert traffic["configured"] is True
    assert traffic["period"] == "30d"
    assert traffic["visitors"] == 812
    assert traffic["pageviews"] == 1904
    assert traffic["bounce_rate"] == 41
    assert traffic["series"] == payloads["timeseries"]["results"]
    assert traffic["top_pages"] == payloads["breakdown"]["results"]

    endpoints = [e for e, _ in seen]
    assert endpoints == ["aggregate", "timeseries", "breakdown", "breakdown"]
    assert all(params["site_id"] == "codescry.app" for _, params in seen)


def test_window_maps_onto_a_plausible_period(client: TestClient) -> None:
    from app.services.plausible import _period

    assert _period(7) == "7d"
    assert _period(14) == "30d"
    assert _period(30) == "30d"
    assert _period(365) == "12mo"


def test_a_failing_plausible_call_does_not_break_the_console(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    class FailingClient:
        def __init__(self, *args: Any, **kwargs: Any) -> None:
            pass

        async def __aenter__(self) -> Self:
            return self

        async def __aexit__(self, *args: object) -> None:
            return None

        async def get(self, url: str, **kwargs: Any) -> Any:
            raise httpx.ConnectTimeout("plausible is down")

    login(client)

    settings.plausible_site_id = "codescry.app"
    settings.plausible_api_key = "plausible-key"
    monkeypatch.setattr("app.services.plausible.httpx.AsyncClient", FailingClient)
    try:
        body = client.get("/api/admin/stats").json()
    finally:
        settings.plausible_site_id = ""
        settings.plausible_api_key = ""

    assert body["traffic"] == {
        "configured": True,
        "error": "Plausible request failed: ConnectTimeout",
    }
    # The panels that do not depend on Plausible still render.
    assert body["accounts"]["total"] == 1
    assert body["payments"]["configured"] is False


# ── Payments ──────────────────────────────────────────────────────────────────


def test_payments_report_says_when_no_provider_is_wired_up(client: TestClient) -> None:
    login(client)
    body = client.get("/api/admin/payments").json()

    assert body["summary"]["configured"] is False
    assert body["summary"]["count"] == 0
    assert body["items"] == []


def test_payments_report_totals_recorded_rows(client: TestClient) -> None:
    from app.db import execute

    settings.payments_provider = "stripe"
    try:
        login(client)
        execute(
            "INSERT INTO payments (id, provider, email, product, amount_cents, currency, status)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            ("pay_1", "stripe", "buyer@example.com", "signed-binary", 2900, "EUR", "paid"),
        )
        execute(
            "INSERT INTO payments (id, provider, email, product, amount_cents, currency, status)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            ("pay_2", "stripe", "buyer2@example.com", "stack-pack", 1900, "EUR", "refunded"),
        )

        body = client.get("/api/admin/payments").json()
        assert body["summary"]["configured"] is True
        assert body["summary"]["count"] == 2
        assert body["summary"]["gross_cents"] == 2900
        assert body["summary"]["refunded_cents"] == 1900
        assert body["summary"]["by_product"] == [
            {"product": "signed-binary", "count": 1, "gross_cents": 2900}
        ]
        assert [i["id"] for i in body["items"]] == ["pay_2", "pay_1"]
    finally:
        settings.payments_provider = ""


def test_users_listing_shows_accounts(client: TestClient) -> None:
    login(client)
    items = client.get("/api/admin/users").json()["items"]
    assert [u["email"] for u in items] == ["owner@example.com"]
