"""HelveticLabs sign-in flow."""

from __future__ import annotations

from typing import Any
from urllib.parse import parse_qs, urlparse

import pytest
from fastapi import HTTPException, Request
from fastapi.testclient import TestClient

from app import ratelimit
from app.config import settings
from app.security import create_oauth_state

pytestmark = [
    pytest.mark.regression,
    pytest.mark.usefixtures("oauth_env", "fake_helvetic"),
]


def _start(client: TestClient) -> str:
    """Run the authorize redirect and return the signed state it issued."""
    res = client.get("/api/auth/oauth/helveticlabs", follow_redirects=False)
    assert res.status_code == 302
    return parse_qs(urlparse(res.headers["location"]).query)["state"][0]


def login(client: TestClient, code: str = "code-owner") -> Any:
    """Drive the whole flow end to end and return the callback response."""
    state = _start(client)
    return client.get(
        f"/api/auth/oauth/helveticlabs/callback?code={code}&state={state}",
        follow_redirects=False,
    )


def test_config_lists_provider_only_when_credentials_exist(client: TestClient) -> None:
    assert client.get("/api/auth/config").json() == {"providers": ["helveticlabs"]}

    settings.helveticoauth_client_id = ""
    assert client.get("/api/auth/config").json() == {"providers": []}


def test_login_redirects_to_helveticlabs_with_state(client: TestClient) -> None:
    res = client.get("/api/auth/oauth/helveticlabs", follow_redirects=False)
    location = urlparse(res.headers["location"])
    params = parse_qs(location.query)

    assert f"{location.scheme}://{location.netloc}{location.path}" == (
        "https://helveticlabs.org/oauth/authorize"
    )
    assert params["client_id"] == ["test-client"]
    assert params["response_type"] == ["code"]
    assert params["redirect_uri"] == [settings.helveticoauth_redirect_uri]
    assert params["state"][0]


def test_login_without_credentials_bounces_with_an_error(client: TestClient) -> None:
    settings.helveticoauth_client_id = ""
    res = client.get("/api/auth/oauth/helveticlabs", follow_redirects=False)
    assert res.status_code == 302
    assert "error=Sign-in%20is%20not%20configured" in res.headers["location"]


def test_callback_rejects_a_forged_state(client: TestClient) -> None:
    res = client.get(
        "/api/auth/oauth/helveticlabs/callback?code=code-owner&state=not-a-real-state",
        follow_redirects=False,
    )
    assert res.status_code == 302
    assert "error=Sign-in%20expired" in res.headers["location"]
    assert settings.session_cookie_name not in res.cookies


def test_callback_rejects_a_state_signed_for_another_provider(client: TestClient) -> None:
    state = create_oauth_state("github")
    res = client.get(
        f"/api/auth/oauth/helveticlabs/callback?code=code-owner&state={state}",
        follow_redirects=False,
    )
    assert "error=Sign-in%20expired" in res.headers["location"]


def test_callback_without_an_email_is_refused(client: TestClient) -> None:
    res = login(client, "code-noemail")
    assert "did%20not%20return%20an%20email" in res.headers["location"]


def test_provider_error_is_surfaced(client: TestClient) -> None:
    res = client.get(
        "/api/auth/oauth/helveticlabs/callback?error=access_denied", follow_redirects=False
    )
    assert "error=HelveticLabs%20returned%20an%20error" in res.headers["location"]


def test_successful_login_sets_an_httponly_session_cookie(client: TestClient) -> None:
    res = login(client)
    assert res.status_code == 302
    assert res.headers["location"] == "http://localhost:5173/admin"

    cookie = res.headers["set-cookie"]
    assert settings.session_cookie_name in cookie
    assert "HttpOnly" in cookie
    assert "samesite=lax" in cookie.lower()

    me = client.get("/api/auth/me").json()
    assert me["email"] == "owner@example.com"
    assert me["display_name"] == "Owner"


def test_me_is_401_when_signed_out(client: TestClient) -> None:
    assert client.get("/api/auth/me").status_code == 401


def test_logout_clears_the_session(client: TestClient) -> None:
    login(client)
    assert client.get("/api/auth/me").status_code == 200

    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/me").status_code == 401


def test_signing_in_twice_reuses_one_account(client: TestClient) -> None:
    login(client)
    first = client.get("/api/auth/me").json()["id"]
    client.post("/api/auth/logout")

    login(client)
    assert client.get("/api/auth/me").json()["id"] == first


# --- Rate limiting on the unauthenticated routes -----------------------------

LOGIN_URL = "/api/auth/oauth/helveticlabs"
CALLBACK_URL = "/api/auth/oauth/helveticlabs/callback?code=code-owner&state=stale"


def _spend_the_budget(client: TestClient, **kwargs: Any) -> None:
    """Use up one address's whole allowance, asserting none of it is refused."""
    for _ in range(ratelimit.MAX_REQUESTS):
        res = client.get(LOGIN_URL, follow_redirects=False, **kwargs)
        assert res.status_code == 302


def test_sign_in_start_is_capped_and_says_when_to_come_back(client: TestClient) -> None:
    _spend_the_budget(client)

    res = client.get(LOGIN_URL, follow_redirects=False)
    assert res.status_code == 429
    assert 1 <= int(res.headers["Retry-After"]) <= int(ratelimit.WINDOW_SECONDS)


def test_the_callback_draws_on_the_same_budget(client: TestClient) -> None:
    """One flow, one allowance — an attacker cannot get 10 more via the callback."""
    _spend_the_budget(client)

    res = client.get(CALLBACK_URL, follow_redirects=False)
    assert res.status_code == 429


def test_retry_after_counts_down_as_the_window_slides(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    clock = {"t": 1_000.0}
    monkeypatch.setattr(ratelimit, "_now", lambda: clock["t"])
    _spend_the_budget(client)

    assert client.get(LOGIN_URL, follow_redirects=False).headers["Retry-After"] == "60"

    clock["t"] += 30
    assert client.get(LOGIN_URL, follow_redirects=False).headers["Retry-After"] == "30"


def test_a_blocked_client_is_let_back_in_after_the_window(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    clock = {"t": 1_000.0}
    monkeypatch.setattr(ratelimit, "_now", lambda: clock["t"])
    _spend_the_budget(client)
    assert client.get(LOGIN_URL, follow_redirects=False).status_code == 429

    clock["t"] += ratelimit.WINDOW_SECONDS + 1
    assert client.get(LOGIN_URL, follow_redirects=False).status_code == 302


def _request_from(ip: str, forwarded_for: str = "") -> Request:
    """A bare request from `ip`. TestClient always reports one address, so the
    per-address behaviour is exercised against the dependency directly."""
    headers = [(b"x-forwarded-for", forwarded_for.encode())] if forwarded_for else []
    return Request(
        {
            "type": "http",
            "method": "GET",
            "path": LOGIN_URL,
            "query_string": b"",
            "headers": headers,
            "client": (ip, 4000),
        }
    )


def test_the_limit_is_per_client_ip() -> None:
    noisy = _request_from("198.51.100.7")
    for _ in range(ratelimit.MAX_REQUESTS):
        ratelimit.rate_limit(noisy)

    with pytest.raises(HTTPException) as blocked:
        ratelimit.rate_limit(noisy)
    assert blocked.value.status_code == 429

    # A different address is untouched by the noisy one's spending.
    ratelimit.rate_limit(_request_from("198.51.100.8"))


def test_idle_addresses_are_forgotten_once_the_dict_grows(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The bookkeeping must not accumulate an entry per address seen, ever."""
    monkeypatch.setattr(ratelimit, "MAX_TRACKED_IPS", 8)
    clock = {"t": 1_000.0}
    monkeypatch.setattr(ratelimit, "_now", lambda: clock["t"])

    for i in range(ratelimit.MAX_TRACKED_IPS + 1):
        ratelimit.rate_limit(_request_from(f"198.51.100.{i}"))
    assert len(ratelimit._hits) == ratelimit.MAX_TRACKED_IPS + 1

    # A whole window later, a fresh crowd of addresses replaces the old one
    # rather than piling on top of it.
    clock["t"] += ratelimit.WINDOW_SECONDS + 1
    for i in range(ratelimit.MAX_TRACKED_IPS + 1):
        ratelimit.rate_limit(_request_from(f"203.0.113.{i}"))
    assert len(ratelimit._hits) == ratelimit.MAX_TRACKED_IPS + 1


def test_a_forged_forwarded_header_cannot_buy_a_fresh_budget(client: TestClient) -> None:
    """With no trusted proxy configured, X-Forwarded-For is ignored outright."""
    for i in range(ratelimit.MAX_REQUESTS):
        client.get(
            LOGIN_URL, headers={"X-Forwarded-For": f"203.0.113.{i}"}, follow_redirects=False
        )

    res = client.get(
        LOGIN_URL, headers={"X-Forwarded-For": "203.0.113.99"}, follow_redirects=False
    )
    assert res.status_code == 429


def test_one_trusted_hop_keys_on_the_address_the_proxy_appended(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "trusted_proxy_hops", 1)

    # Everything left of the last entry is the caller's own text; only the entry
    # our proxy appended decides the bucket.
    _spend_the_budget(client, headers={"X-Forwarded-For": "203.0.113.1, 9.9.9.9"})
    blocked = client.get(
        LOGIN_URL, headers={"X-Forwarded-For": "203.0.113.2, 9.9.9.9"}, follow_redirects=False
    )
    assert blocked.status_code == 429

    other_client = client.get(
        LOGIN_URL, headers={"X-Forwarded-For": "203.0.113.2, 9.9.9.8"}, follow_redirects=False
    )
    assert other_client.status_code == 302


def test_a_full_sign_in_stays_well_inside_the_limit(client: TestClient) -> None:
    res = login(client)
    assert res.status_code == 302
    assert client.get("/api/auth/me").status_code == 200


def test_admin_routes_are_left_unlimited(client: TestClient) -> None:
    """They are already gated by a session, so the limiter must not touch them."""
    for _ in range(ratelimit.MAX_REQUESTS * 2 + 1):
        assert client.get("/api/admin/stats").status_code == 401
