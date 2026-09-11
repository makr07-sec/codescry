/* Pure rendering helpers for admin.html.
 *
 * Split out of admin.ts so the formatting and markup rules are testable without
 * a DOM, a network or a session — same split as statusCore.ts. Nothing here
 * touches `document`, `fetch` or `window`.
 *
 * Every string that can carry API data goes through `esc`: the admin console
 * renders values written by other people (an OAuth display name, a payment
 * product label), so the markup builders below must never interpolate raw.
 */

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ENTITIES[c] as string);
}

export function num(value: number | undefined | null): string {
  return typeof value === "number" && Number.isFinite(value) ? value.toLocaleString("en-US") : "—";
}

export function money(cents: number, currency: string): string {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: currency || "EUR" });
}

export function duration(seconds: number | null | undefined): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return "—";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

/** ISO timestamp -> YYYY-MM-DD, without pretending an empty value is a date. */
export function day(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : "—";
}

export function stat(label: string, value: string, note = ""): string {
  return `<div class="ad-stat">
    <span class="ad-stat-v disp">${esc(value)}</span>
    <span class="ad-stat-l mono">${esc(label)}</span>
    ${note ? `<span class="ad-stat-n">${esc(note)}</span>` : ""}
  </div>`;
}

/** An integration nobody has set up yet — never rendered as an error or a zero. */
export function notConfigured(what: string, how: string): string {
  return `<div class="ad-nc"><b>${esc(what)} is not wired up.</b><p>${esc(how)}</p></div>`;
}

export const SPARK_WIDTH = 640;
export const SPARK_HEIGHT = 90;

/**
 * Inline sparkline over a daily series.
 *
 * Fewer than two points cannot be a trend, so nothing is drawn. An all-zero
 * window draws a flat baseline rather than dividing by zero — a quiet week must
 * look quiet, not broken.
 */
export function sparkline(points: number[]): string {
  if (points.length < 2) return "";
  const max = Math.max(...points, 1);
  const step = SPARK_WIDTH / (points.length - 1);
  const coords = points.map(
    (p, i) => `${(i * step).toFixed(1)},${(SPARK_HEIGHT - (p / max) * SPARK_HEIGHT).toFixed(1)}`,
  );
  return `<svg class="ad-spark" viewBox="0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}" preserveAspectRatio="none" role="img" aria-label="Daily trend, peak ${max}"><polyline points="${coords.join(" ")}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" /></svg>`;
}

/**
 * Table with an explicit empty state.
 *
 * Cells are inserted verbatim — callers pass already-escaped HTML so a cell can
 * carry a `<span class="mono">` wrapper. Headers are plain text and escaped here.
 */
export function table(headers: string[], rows: string[][], empty: string): string {
  if (rows.length === 0) return `<p class="ad-empty mono">${esc(empty)}</p>`;
  return `<div class="ad-tw"><table class="ad-table"><thead><tr>${headers
    .map((h) => `<th class="mono">${esc(h)}</th>`)
    .join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
    .join("")}</tbody></table></div>`;
}
