"""In-process, per-IP rate limiting for the unauthenticated sign-in routes.

`GET /api/auth/oauth/helveticlabs` and its callback are the only routes here
that do real work for a caller with no session: the callback spends an outbound
token exchange and can insert a row in `users` on every hit. This caps how fast
one client can drive them.

Deliberately a dict of IP -> deque of hit timestamps rather than slowapi or a
Redis bucket: the admin console is a single process over a single SQLite file,
so shared limiter state would buy nothing. The trade-off is that the window
resets when the process restarts, which is acceptable — this blunts scripted
hammering, it is not an audit trail.
"""

from __future__ import annotations

import threading
import time
from collections import deque
from math import ceil

from fastapi import HTTPException, Request

from app.config import settings

MAX_REQUESTS = 10
WINDOW_SECONDS = 60.0

# Ceiling on how many addresses we track at once. Reaching it triggers a sweep
# of the addresses whose windows have already emptied, so a flood of one-shot
# requests from many IPs cannot grow the dict without bound.
MAX_TRACKED_IPS = 4096

# ip -> hit timestamps inside the current window, oldest first.
_hits: dict[str, deque[float]] = {}
_lock = threading.Lock()


def _now() -> float:
    """Monotonic, so a system clock change cannot widen or freeze a window."""
    return time.monotonic()


def client_ip(request: Request) -> str:
    """The caller's address, trusting `X-Forwarded-For` only as far as configured.

    Our own reverse proxy appends the peer it saw to the end of the header, so
    with one trusted hop the rightmost entry is the real client and anything
    further left was supplied by the caller and can be forged.
    `trusted_proxy_hops` therefore counts from the right; at the default of 0
    the header is ignored entirely and we key on the socket peer.
    """
    hops = settings.trusted_proxy_hops
    if hops > 0:
        chain = [part.strip() for part in request.headers.get("x-forwarded-for", "").split(",")]
        chain = [part for part in chain if part]
        if chain:
            return chain[max(0, len(chain) - hops)]
    return request.client.host if request.client else "unknown"


def _prune(hits: deque[float], now: float) -> None:
    cutoff = now - WINDOW_SECONDS
    while hits and hits[0] <= cutoff:
        hits.popleft()


def _forget_idle_ips(now: float) -> None:
    cutoff = now - WINDOW_SECONDS
    for ip in [ip for ip, hits in _hits.items() if not hits or hits[-1] <= cutoff]:
        del _hits[ip]


def rate_limit(request: Request) -> None:
    """FastAPI dependency: 429 once one IP exceeds MAX_REQUESTS in the window.

    A single budget covers both sign-in routes together — they are two halves of
    one flow, and 10/minute still leaves room for five complete sign-ins from an
    address. A blocked request is not counted, so hammering cannot extend the
    lockout past the window the caller already earned.
    """
    ip = client_ip(request)
    now = _now()
    with _lock:
        hits = _hits.setdefault(ip, deque())
        _prune(hits, now)
        if len(hits) >= MAX_REQUESTS:
            raise HTTPException(
                status_code=429,
                detail="Too many sign-in requests — please wait and try again.",
                headers={"Retry-After": str(max(1, ceil(hits[0] + WINDOW_SECONDS - now)))},
            )
        hits.append(now)
        if len(_hits) > MAX_TRACKED_IPS:
            _forget_idle_ips(now)


def reset() -> None:
    """Forget every window. Used by the tests to isolate one case from the next."""
    with _lock:
        _hits.clear()
