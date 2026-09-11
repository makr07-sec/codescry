/* admin.html behavior — the private console for whoever runs codescry.app.
 *
 * SCOPE: website only. Everything on this page describes the *site* (visits,
 * accounts, payments); none of it can describe the desktop app, which has no
 * account and reports nothing anywhere. Do not import this module from the app
 * entry (src/main.tsx) — see PRIVACY.md.
 *
 * Auth is HelveticLabs SSO, handled entirely by the backend: the browser only
 * ever follows a redirect and then carries an HttpOnly session cookie it cannot
 * read. There is no token in localStorage and no token in this file.
 *
 * Every panel renders whatever the API reports, including "not configured" —
 * an unwired integration must never look like a quiet week.
 */

import "@fontsource-variable/bricolage-grotesque";
import "@fontsource/familjen-grotesk/400.css";
import "@fontsource/familjen-grotesk/500.css";
import "@fontsource/familjen-grotesk/600.css";
import "@fontsource/familjen-grotesk/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/700.css";
import "./landing.css";
import "./admin.css";
import { wireNav } from "./chrome";
import {
  day,
  duration,
  esc,
  money,
  notConfigured,
  num,
  sparkline,
  stat,
  table,
} from "./adminCore";

// Where the API lives. Same-origin by default so a reverse-proxied deployment
// needs no build-time config; set VITE_API_BASE_URL when the API is on its own
// host (production: https://api.codescry.app).
const API = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "").replace(/\/$/, "");

type View = "login" | "denied" | "console";

interface Me {
  id: string;
  email: string;
  display_name: string;
  is_admin: boolean;
  created_at: string;
  last_login_at: string | null;
}

interface SeriesPoint {
  date: string;
  visitors?: number;
  pageviews?: number;
}

interface Traffic {
  configured: boolean;
  error?: string;
  period?: string;
  visitors?: number;
  pageviews?: number;
  bounce_rate?: number | null;
  visit_duration_seconds?: number | null;
  series?: SeriesPoint[];
  top_pages?: Record<string, unknown>[];
  top_sources?: Record<string, unknown>[];
}

interface PaymentsSummary {
  configured: boolean;
  provider: string;
  currency: string;
  count: number;
  gross_cents: number;
  refunded_cents: number;
  by_product: { product: string; count: number; gross_cents: number }[];
}

interface PaymentItem {
  id: string;
  provider: string;
  email: string;
  product: string;
  amount_cents: number;
  currency: string;
  status: string;
  created_at: string;
}

interface Stats {
  window_days: number;
  generated_at: string;
  accounts: {
    total: number;
    admins: number;
    new_in_window: number;
    active_in_window: number;
    logins_in_window: number;
  };
  traffic: Traffic;
  payments: PaymentsSummary;
}

// ── DOM helpers ──────────────────────────────────────────────────────────────

const $ = <T extends HTMLElement>(sel: string): T | null => document.querySelector<T>(sel);

function show(view: View): void {
  (["login", "denied", "console"] as View[]).forEach((v) => {
    const el = $(`[data-view="${v}"]`);
    if (el) el.hidden = v !== view;
  });
}

function setHtml(sel: string, html: string): void {
  const el = $(sel);
  if (el) el.innerHTML = html;
}

// ── API ──────────────────────────────────────────────────────────────────────

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

async function api<T>(path: string): Promise<T> {
  // credentials: "include" is what carries the HttpOnly session cookie to the
  // API origin; without it every call reads as signed out.
  const res = await fetch(`${API}${path}`, {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new HttpError(res.status);
  return (await res.json()) as T;
}

// ── Rendering ────────────────────────────────────────────────────────────────

function renderTraffic(t: Traffic, days: number): void {
  const src = $("[data-traffic-src]");
  if (src) src.textContent = t.configured ? `plausible · ${t.period ?? `${days}d`}` : "not configured";

  if (!t.configured) {
    setHtml(
      "[data-traffic]",
      notConfigured(
        "Traffic analytics",
        "The landing page already sends its visits to Plausible. Set PLAUSIBLE_SITE_ID and PLAUSIBLE_API_KEY on the API server to read those numbers here.",
      ),
    );
    return;
  }
  if (t.error) {
    setHtml("[data-traffic]", `<div class="ad-nc ad-nc-bad"><b>${esc(t.error)}</b>
      <p>The other panels are unaffected — this one retries on the next refresh.</p></div>`);
    return;
  }

  const series = t.series ?? [];
  const visitors = series.map((p) => Number(p.visitors ?? 0));
  const pages = (t.top_pages ?? []).map((p) => [
    `<span class="mono">${esc(p.page)}</span>`,
    num(Number(p.pageviews ?? 0)),
  ]);
  const sources = (t.top_sources ?? []).map((s) => [
    esc(s.source || "Direct / none"),
    num(Number(s.visitors ?? 0)),
  ]);

  setHtml(
    "[data-traffic]",
    `<div class="ad-stats">
      ${stat("visitors", num(t.visitors))}
      ${stat("pageviews", num(t.pageviews))}
      ${stat("bounce rate", typeof t.bounce_rate === "number" ? `${t.bounce_rate}%` : "—")}
      ${stat("avg. visit", duration(t.visit_duration_seconds))}
    </div>
    ${visitors.length > 1 ? `<div class="ad-sparkwrap">${sparkline(visitors)}<span class="ad-fine mono">daily visitors · peak ${num(Math.max(...visitors))}</span></div>` : ""}
    <div class="ad-cols">
      <div>${table(["Top pages", "Views"], pages, "No page data in this window.")}</div>
      <div>${table(["Top sources", "Visitors"], sources, "No referrer data in this window.")}</div>
    </div>`,
  );
}

function renderAccounts(a: Stats["accounts"], days: number): void {
  setHtml(
    "[data-accounts]",
    `<div class="ad-stats">
      ${stat("accounts", num(a.total), `${a.admins} admin${a.admins === 1 ? "" : "s"}`)}
      ${stat("new", num(a.new_in_window), `last ${days}d`)}
      ${stat("active", num(a.active_in_window), `last ${days}d`)}
      ${stat("sign-ins", num(a.logins_in_window), `last ${days}d`)}
    </div>
    <p class="ad-fine">These are website accounts — people who signed in here with HelveticLabs.
    They are not app users: the desktop build has no account and is never counted.</p>`,
  );
}

function renderPayments(summary: PaymentsSummary, items: PaymentItem[]): void {
  const src = $("[data-pay-src]");
  if (src) src.textContent = summary.configured ? summary.provider : "not configured";

  if (!summary.configured && summary.count === 0) {
    setHtml(
      "[data-payments]",
      notConfigured(
        "Payments",
        "Codescry sells nothing yet (see pricing-idea.md). When a provider is wired up, set PAYMENTS_PROVIDER and have its webhook write into the payments table — this panel then fills itself.",
      ),
    );
    return;
  }

  const currency = summary.currency;
  const rows = items.map((p) => [
    `<span class="mono">${esc(day(p.created_at))}</span>`,
    esc(p.product || "—"),
    esc(p.email || "—"),
    `<span class="mono">${esc(money(p.amount_cents, p.currency || currency))}</span>`,
    `<span class="ad-pill" data-status="${esc(p.status)}">${esc(p.status)}</span>`,
  ]);

  setHtml(
    "[data-payments]",
    `<div class="ad-stats">
      ${stat("gross", money(summary.gross_cents, currency), "paid only")}
      ${stat("refunded", money(summary.refunded_cents, currency))}
      ${stat("payments", num(summary.count))}
      ${stat("products", num(summary.by_product.length))}
    </div>
    ${table(
      ["Product", "Sold", "Gross"],
      summary.by_product.map((p) => [
        esc(p.product || "—"),
        num(p.count),
        `<span class="mono">${esc(money(p.gross_cents, currency))}</span>`,
      ]),
      "Nothing sold yet.",
    )}
    ${table(["Date", "Product", "Buyer", "Amount", "Status"], rows, "No payments recorded.")}`,
  );
}

function renderUsers(users: Me[]): void {
  const src = $("[data-users-src]");
  if (src) src.textContent = `${users.length} account${users.length === 1 ? "" : "s"}`;
  setHtml(
    "[data-users]",
    table(
      ["Email", "Name", "Role", "First seen", "Last sign-in"],
      users.map((u) => [
        `<span class="mono">${esc(u.email)}</span>`,
        esc(u.display_name || "—"),
        u.is_admin ? `<span class="ad-pill" data-status="admin">admin</span>` : "user",
        `<span class="mono">${esc(day(u.created_at))}</span>`,
        `<span class="mono">${esc(day(u.last_login_at))}</span>`,
      ]),
      "No accounts yet.",
    ),
  );
}

// ── Flow ─────────────────────────────────────────────────────────────────────

let days = 30;
let loading = false;

async function loadConsole(): Promise<void> {
  if (loading) return;
  loading = true;
  const err = $("[data-console-error]");
  if (err) err.hidden = true;

  try {
    const [stats, pay, users] = await Promise.all([
      api<Stats>(`/api/admin/stats?days=${days}`),
      api<{ summary: PaymentsSummary; items: PaymentItem[] }>("/api/admin/payments?limit=50"),
      api<{ items: Me[] }>("/api/admin/users?limit=100"),
    ]);

    renderTraffic(stats.traffic, days);
    renderAccounts(stats.accounts, days);
    renderPayments(pay.summary, pay.items);
    renderUsers(users.items);

    const gen = $("[data-generated]");
    if (gen) gen.textContent = `Generated ${new Date(stats.generated_at).toLocaleString()}`;
  } catch (e) {
    if (e instanceof HttpError && (e.status === 401 || e.status === 403)) {
      // The session died between the /me check and now.
      show(e.status === 403 ? "denied" : "login");
      return;
    }
    if (err) {
      err.hidden = false;
      err.textContent = "Could not reach the API. It may be down, or CORS may not allow this origin.";
    }
  } finally {
    loading = false;
  }
}

function wireConsole(): void {
  document.querySelectorAll<HTMLButtonElement>("[data-days]").forEach((btn) => {
    btn.addEventListener("click", () => {
      days = Number(btn.dataset.days ?? 30);
      document
        .querySelectorAll<HTMLButtonElement>("[data-days]")
        .forEach((b) => b.setAttribute("data-on", b === btn ? "1" : "0"));
      void loadConsole();
    });
  });
  $("[data-refresh]")?.addEventListener("click", () => void loadConsole());

  const signOut = async (): Promise<void> => {
    try {
      await fetch(`${API}/api/auth/logout`, { method: "POST", credentials: "include" });
    } catch {
      /* signing out locally is still the right outcome */
    }
    window.location.replace("/admin");
  };
  $("[data-signout]")?.addEventListener("click", () => void signOut());
  $("[data-signout-2]")?.addEventListener("click", () => void signOut());
}

/** Show the `?error=` the backend redirects back with, then drop it from the URL. */
function showLoginError(): void {
  const message = new URLSearchParams(window.location.search).get("error");
  if (!message) return;
  const box = $("[data-login-error]");
  if (box) {
    box.hidden = false;
    box.textContent = message;
  }
  window.history.replaceState(null, "", window.location.pathname);
}

async function main(): Promise<void> {
  wireNav();
  wireConsole();
  showLoginError();

  const link = $<HTMLAnchorElement>("[data-login-link]");
  if (link) link.href = `${API}/api/auth/oauth/helveticlabs`;

  // Tell the visitor up front when the server has no SSO credentials, rather
  // than bouncing them through a redirect that only fails at the far end.
  api<{ providers: string[] }>("/api/auth/config")
    .then((cfg) => {
      if (cfg.providers.includes("helveticlabs")) return;
      const note = $("[data-login-note]");
      if (note) note.textContent = "This server has no HelveticLabs credentials configured yet.";
      if (link) link.setAttribute("aria-disabled", "true");
    })
    .catch(() => {
      /* offline API — the sign-in button still points somewhere sensible */
    });

  let me: Me;
  try {
    me = await api<Me>("/api/auth/me");
  } catch {
    show("login");
    return;
  }

  if (!me.is_admin) {
    show("denied");
    return;
  }

  const who = $("[data-who]");
  if (who) {
    who.hidden = false;
    who.textContent = me.email;
  }
  const out = $("[data-signout]");
  if (out) out.hidden = false;

  show("console");
  void loadConsole();
}

void main();
