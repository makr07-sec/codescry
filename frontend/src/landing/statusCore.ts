/* Pure logic behind the status page (frontend/status.html).
 *
 * Codescry runs no servers (Spec §7, Decision E2), so there is nothing of ours
 * to be "up". What can break for a user is the handful of third-party endpoints
 * the product touches: the download host, the model host, and the three package
 * registries the `outdated` axis queries when offline_mode is off. This module
 * classifies probe results and keeps a per-browser heartbeat history — every
 * number on the page is measured in the visitor's own browser, never asserted
 * by us, because we have no vantage point to assert from.
 */

import { tr } from "./i18n";

export type CheckState = "up" | "degraded" | "down" | "unknown";

/** One measurement of one monitor, from this browser. */
export interface Beat {
  /** Unix ms at measurement time. */
  t: number;
  s: CheckState;
  /** Round-trip in ms; null when the probe never answered. */
  ms: number | null;
}

/** Outcome of a single fetch attempt, normalized for classification. */
export interface ProbeOutcome {
  /** HTTP status, or 0 for an opaque (no-cors) response that did resolve. */
  status: number;
  ms: number;
  /** Set when the request never produced a response (network error, timeout). */
  error?: string;
}

export const BEAT_CAP = 40;
export const HISTORY_KEY = "codescry.status.v1";

/** HTTP shape → state. 5xx is the host answering badly; 4xx still proves reach. */
export function classify(outcome: ProbeOutcome): CheckState {
  if (outcome.error) return "down";
  if (outcome.status === 0) return "up"; // opaque no-cors response: reachable
  if (outcome.status >= 500) return "degraded";
  if (outcome.status === 429) return "degraded"; // rate-limited, not broken
  return "up";
}

/** Worst state across monitors — drives the banner. */
export function overall(states: readonly CheckState[]): CheckState {
  if (states.length === 0 || states.every((s) => s === "unknown")) return "unknown";
  if (states.includes("down")) return "down";
  if (states.includes("degraded")) return "degraded";
  if (states.includes("unknown")) return "degraded";
  return "up";
}

const BANNERS: Record<CheckState, string> = {
  up: tr("All external endpoints reachable", "Alle fremden Adressen erreichbar"),
  degraded: tr("Some endpoints answering slowly or partially", "Einige Adressen antworten langsam oder nur teilweise"),
  down: tr("Some endpoints unreachable from this browser", "Einige Adressen sind von diesem Browser aus nicht erreichbar"),
  unknown: tr("Checking from your browser…", "Wird aus deinem Browser geprüft …"),
};

export function bannerText(state: CheckState): string {
  return BANNERS[state];
}

/** Share of beats that were `up`, over the stored window. Null under 2 samples. */
export function uptimePct(beats: readonly Beat[]): number | null {
  const scored = beats.filter((b) => b.s !== "unknown");
  if (scored.length < 2) return null;
  const up = scored.filter((b) => b.s === "up").length;
  return (up / scored.length) * 100;
}

/** Median round-trip over answered beats — median, so one stall can't skew it. */
export function medianMs(beats: readonly Beat[]): number | null {
  const times = beats
    .map((b) => b.ms)
    .filter((ms): ms is number => typeof ms === "number")
    .sort((a, b) => a - b);
  if (times.length === 0) return null;
  const mid = Math.floor(times.length / 2);
  return times.length % 2 === 1
    ? times[mid]!
    : Math.round(((times[mid - 1] ?? 0) + (times[mid] ?? 0)) / 2);
}

/** Append one beat, keeping only the newest BEAT_CAP. Never mutates input. */
export function appendBeat(beats: readonly Beat[], beat: Beat, cap = BEAT_CAP): Beat[] {
  return [...beats, beat].slice(-cap);
}

export type History = Record<string, Beat[]>;

function isBeat(value: unknown): value is Beat {
  if (typeof value !== "object" || value === null) return false;
  const b = value as Record<string, unknown>;
  const stateOk = b.s === "up" || b.s === "degraded" || b.s === "down" || b.s === "unknown";
  const msOk = b.ms === null || typeof b.ms === "number";
  return typeof b.t === "number" && stateOk && msOk;
}

/** Tolerant parse: a stale or hand-edited entry drops out instead of breaking the page. */
export function parseHistory(raw: string | null): History {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return {};
    const out: History = {};
    for (const [id, beats] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(beats)) out[id] = beats.filter(isBeat).slice(-BEAT_CAP);
    }
    return out;
  } catch {
    return {};
  }
}

export function formatMs(ms: number | null): string {
  if (ms === null) return "—";
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`;
}

export function formatPct(pct: number | null): string {
  if (pct === null) return "—";
  // Whole numbers stay whole: "100%" reads better than "100.00%".
  return pct === 100 || pct === 0 ? `${pct}%` : `${pct.toFixed(1)}%`;
}

/** Coarse "when" for beat tooltips and the last-checked line. */
export function formatAgo(from: number, now: number): string {
  const secs = Math.max(0, Math.round((now - from) / 1000));
  if (secs < 10) return tr("just now", "gerade eben");
  if (secs < 60) return tr(`${secs}s ago`, `vor ${secs} s`);
  const mins = Math.round(secs / 60);
  if (mins < 60) return tr(`${mins}m ago`, `vor ${mins} min`);
  const hours = Math.round(mins / 60);
  if (hours < 24) return tr(`${hours}h ago`, `vor ${hours} h`);
  const days = Math.round(hours / 24);
  return tr(`${days}d ago`, `vor ${days} T.`);
}
