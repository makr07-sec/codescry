"""Read-side client for the Plausible Stats API.

The website already loads Plausible on the landing page (see PRIVACY.md
"The website"), so the admin console reports *those* numbers rather than
introducing a second collector: one tracker, one disclosure, one source of
truth. All calls happen server-side with an API key that never reaches the
browser, and every one of them is behind the admin gate.

With PLAUSIBLE_SITE_ID / PLAUSIBLE_API_KEY unset this reports
`configured: False` and the console shows an explicit "traffic analytics not
wired up" state instead of zeros that would read as "nobody visited".
"""

from __future__ import annotations

from typing import Any

import httpx

from app.config import settings

TIMEOUT_SECONDS = 10

# Plausible period strings; the console offers these three windows.
PERIODS = {7: "7d", 30: "30d", 365: "12mo"}


def is_configured() -> bool:
    return bool(settings.plausible_site_id and settings.plausible_api_key)


def _period(days: int) -> str:
    """Nearest Plausible period at or above the requested window."""
    for window in sorted(PERIODS):
        if days <= window:
            return PERIODS[window]
    return PERIODS[max(PERIODS)]


def _url(path: str) -> str:
    return f"{settings.plausible_api_base_url.rstrip('/')}/api/v1/stats/{path}"


async def traffic(days: int = 30) -> dict[str, Any]:
    """Aggregate + daily series + top pages and sources for the window."""
    if not is_configured():
        return {"configured": False, "site_id": settings.plausible_site_id}

    period = _period(days)
    common = {"site_id": settings.plausible_site_id, "period": period}
    headers = {"Authorization": f"Bearer {settings.plausible_api_key}"}

    try:
        async with httpx.AsyncClient(timeout=TIMEOUT_SECONDS, headers=headers) as client:
            aggregate = await client.get(
                _url("aggregate"),
                params={**common, "metrics": "visitors,pageviews,bounce_rate,visit_duration"},
            )
            aggregate.raise_for_status()
            timeseries = await client.get(
                _url("timeseries"), params={**common, "metrics": "visitors,pageviews"}
            )
            timeseries.raise_for_status()
            pages = await client.get(
                _url("breakdown"),
                params={**common, "property": "event:page", "metrics": "pageviews", "limit": 10},
            )
            pages.raise_for_status()
            sources = await client.get(
                _url("breakdown"),
                params={
                    **common,
                    "property": "visit:source",
                    "metrics": "visitors",
                    "limit": 10,
                },
            )
            sources.raise_for_status()
    except httpx.HTTPError as exc:
        # A dead analytics host must not take the whole console down — the
        # accounts and payments panels are still worth rendering.
        return {"configured": True, "error": f"Plausible request failed: {type(exc).__name__}"}

    results = aggregate.json().get("results", {})
    return {
        "configured": True,
        "period": period,
        "visitors": int(results.get("visitors", {}).get("value", 0)),
        "pageviews": int(results.get("pageviews", {}).get("value", 0)),
        "bounce_rate": results.get("bounce_rate", {}).get("value"),
        "visit_duration_seconds": results.get("visit_duration", {}).get("value"),
        "series": timeseries.json().get("results", []),
        "top_pages": pages.json().get("results", []),
        "top_sources": sources.json().get("results", []),
    }
