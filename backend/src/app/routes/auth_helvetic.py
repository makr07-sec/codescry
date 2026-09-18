"""HelveticOAuth client — "Login with HelveticLabs" fleet SSO.

The only sign-in method on codescry.app. Authorization Code flow against the
HelveticLabs authorization server (authorize on helveticlabs.org, token and
userinfo on api.helveticlabs.org), with a signed, time-limited `state` for CSRF.

The desktop app is untouched by any of this: it has no accounts and never talks
to this server. Auth exists purely for the website's admin console.
"""

from __future__ import annotations

from typing import Any
from urllib.parse import quote, urlencode

import httpx
from fastapi import APIRouter, Cookie, Depends, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse

from app.auth import (
    PROVIDER,
    current_user,
    end_session,
    find_or_create_user,
    start_session,
    user_payload,
)
from app.config import settings
from app.ratelimit import rate_limit
from app.security import create_oauth_state, verify_oauth_state

router = APIRouter(prefix="/api/auth", tags=["auth"])

# Where the browser lands after the flow, relative to the public site.
ADMIN_PATH = "/admin"


def _authorize_url() -> str:
    return f"{settings.helveticoauth_base_url.rstrip('/')}/oauth/authorize"


def _token_url() -> str:
    return f"{settings.helveticoauth_api_base_url.rstrip('/')}/oauth/token"


def _userinfo_url() -> str:
    return f"{settings.helveticoauth_api_base_url.rstrip('/')}/oauth/userinfo"


def _redirect_uri(request: Request) -> str:
    """Configured callback wins; fall back to this server's own origin (dev)."""
    if settings.helveticoauth_redirect_uri:
        return settings.helveticoauth_redirect_uri
    return str(request.base_url).rstrip("/") + "/api/auth/oauth/helveticlabs/callback"


def _back_to_site(query_string: str = "") -> str:
    return f"{settings.app_base_url.rstrip('/')}{ADMIN_PATH}{query_string}"


def _fail(message: str) -> RedirectResponse:
    """Send the browser back to the login page with a readable error."""
    return RedirectResponse(_back_to_site(f"?error={quote(message)}"), status_code=302)


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        settings.session_cookie_name,
        token,
        max_age=settings.session_max_age_seconds,
        httponly=True,  # the token is never readable from page JS
        secure=settings.session_cookie_secure,
        samesite="lax",
        domain=settings.session_cookie_domain or None,
        path="/",
    )


@router.get("/config", summary="Which sign-in methods this server offers")
def auth_config() -> dict[str, Any]:
    """Lets the login page render an honest state before anyone clicks."""
    return {"providers": [PROVIDER] if settings.oauth_configured else []}


# The two routes below are the only ones anyone can reach without a session, so
# they carry the per-IP rate limit. The admin routes need no such guard: they
# already refuse an anonymous caller before doing any work.
@router.get(
    "/oauth/helveticlabs",
    summary="Start HelveticLabs sign-in",
    description="Redirects the browser to the HelveticLabs authorization page.",
    dependencies=[Depends(rate_limit)],
)
def helveticlabs_login(request: Request) -> RedirectResponse:
    if not settings.oauth_configured:
        return _fail("Sign-in is not configured on this server")

    params = {
        "client_id": settings.helveticoauth_client_id,
        "redirect_uri": _redirect_uri(request),
        "response_type": "code",
        "scope": settings.helveticoauth_scope,
        "state": create_oauth_state(PROVIDER),
    }
    return RedirectResponse(f"{_authorize_url()}?{urlencode(params)}", status_code=302)


@router.get(
    "/oauth/helveticlabs/callback",
    summary="HelveticLabs OAuth callback",
    include_in_schema=False,
    dependencies=[Depends(rate_limit)],
)
async def helveticlabs_callback(
    request: Request, code: str = "", state: str = "", error: str = ""
) -> RedirectResponse:
    if error:
        return _fail(f"HelveticLabs returned an error: {error}")
    if not code:
        return _fail("No authorization code received")
    if not verify_oauth_state(state, PROVIDER):
        return _fail("Sign-in expired or was tampered with — please try again")
    if not settings.oauth_configured:
        return _fail("Sign-in is not configured on this server")

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            token_res = await client.post(
                _token_url(),
                data={
                    "grant_type": "authorization_code",
                    "code": code,
                    "redirect_uri": _redirect_uri(request),
                    "client_id": settings.helveticoauth_client_id,
                    "client_secret": settings.helveticoauth_client_secret,
                },
                headers={"Accept": "application/json"},
            )
            token_res.raise_for_status()
            access_token = str(token_res.json().get("access_token") or "")
            if not access_token:
                return _fail("Sign-in failed — no access token returned")

            info_res = await client.get(
                _userinfo_url(), headers={"Authorization": f"Bearer {access_token}"}
            )
            info_res.raise_for_status()
            info = info_res.json()
    except httpx.HTTPError:
        # Never surface the provider's raw response — it can carry the secret back.
        return _fail("Could not reach HelveticLabs — please try again")

    provider_user_id = str(info.get("sub") or "")
    email = str(info.get("email") or "")
    if not provider_user_id or not email:
        return _fail("HelveticLabs did not return an email address")

    display_name = str(info.get("name") or info.get("preferred_username") or "")
    user = find_or_create_user(provider_user_id, email, display_name)
    if user["is_suspended"]:
        return _fail("This account is suspended")

    response = RedirectResponse(_back_to_site(), status_code=302)
    _set_session_cookie(response, start_session(str(user["id"])))
    return response


@router.get("/me", summary="The signed-in user")
def me(
    cs_session: str | None = Cookie(default=None, alias=settings.session_cookie_name),
) -> JSONResponse:
    user = current_user(cs_session)
    if user is None:
        return JSONResponse({"detail": "Not signed in"}, status_code=401)
    return JSONResponse(user_payload(user))


@router.post("/logout", summary="End the session")
def logout(
    cs_session: str | None = Cookie(default=None, alias=settings.session_cookie_name),
) -> Response:
    if cs_session:
        end_session(cs_session)
    response = JSONResponse({"ok": True})
    response.delete_cookie(
        settings.session_cookie_name,
        domain=settings.session_cookie_domain or None,
        path="/",
    )
    return response
