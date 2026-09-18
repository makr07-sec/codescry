"""Payment reporting for the admin console.

Codescry sells nothing yet (see pricing-idea.md — proposal, not a decision), so
there is deliberately no provider SDK here. The `payments` table is the single
shape the console reads; whichever provider gets wired up later (Stripe,
Paddle, Lemon Squeezy) writes into it from its webhook handler and every screen
below keeps working unchanged.

Until `PAYMENTS_PROVIDER` is set, `summary()` reports `configured: False` and
the console shows a "no payments wired up" state rather than zeros that could
be mistaken for "no sales".
"""

from __future__ import annotations

from typing import Any

from app.config import settings
from app.db import query, query_one


def is_configured() -> bool:
    return bool(settings.payments_provider)


def summary() -> dict[str, Any]:
    """Totals + per-product breakdown over every recorded payment."""
    totals = query_one(
        "SELECT COUNT(*) AS n,"
        " COALESCE(SUM(CASE WHEN status = 'paid' THEN amount_cents ELSE 0 END), 0) AS gross,"
        " COALESCE(SUM(CASE WHEN status = 'refunded' THEN amount_cents ELSE 0 END), 0) AS refunded"
        " FROM payments"
    )
    by_product = query(
        "SELECT product, COUNT(*) AS n, COALESCE(SUM(amount_cents), 0) AS gross"
        " FROM payments WHERE status = 'paid'"
        " GROUP BY product ORDER BY gross DESC"
    )
    currency_row = query_one(
        "SELECT currency FROM payments GROUP BY currency ORDER BY COUNT(*) DESC LIMIT 1"
    )
    return {
        "configured": is_configured(),
        "provider": settings.payments_provider,
        "currency": str(currency_row["currency"]) if currency_row else "EUR",
        "count": int(totals["n"]) if totals else 0,
        "gross_cents": int(totals["gross"]) if totals else 0,
        "refunded_cents": int(totals["refunded"]) if totals else 0,
        "by_product": [
            {"product": r["product"], "count": int(r["n"]), "gross_cents": int(r["gross"])}
            for r in by_product
        ],
    }


def recent(limit: int = 50) -> list[dict[str, Any]]:
    rows = query(
        "SELECT id, provider, email, product, amount_cents, currency, status, created_at"
        " FROM payments ORDER BY created_at DESC LIMIT ?",
        (limit,),
    )
    return [dict(r) for r in rows]
