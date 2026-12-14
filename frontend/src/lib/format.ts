import { strings } from "../i18n";
import { INTL_LOCALE, currentLang } from "../i18n/lang";
import type { RunStatus } from "./types";

/** A release date ("2026-12-07") in the language on screen: 7 December 2026 / 7. Dezember 2026. */
export function formatDay(iso: string): string {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!day) return iso;
  // Built from parts: "2026-12-07" alone would be UTC midnight, the day before west of UTC.
  const date = new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]));
  return date.toLocaleDateString(INTL_LOCALE[currentLang()], { day: "numeric", month: "long", year: "numeric" });
}

export function relativeTime(epoch: number | null | undefined): string {
  if (!epoch) return strings.time.never;
  const secs = Math.floor(Date.now() / 1000) - epoch;
  if (secs < 60) return strings.time.justNow;
  if (secs < 3600) return strings.time.minutes(Math.floor(secs / 60));
  if (secs < 86400) return strings.time.hours(Math.floor(secs / 3600));
  if (secs < 7 * 86400) return strings.time.days(Math.floor(secs / 86400));
  return strings.time.weeks(Math.floor(secs / (7 * 86400)));
}

export function bytes(n: number | null | undefined): string {
  if (n == null) return "—";
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} GB`;
  if (n >= 1e6) return `${Math.round(n / 1e6)} MB`;
  return `${Math.max(1, Math.round(n / 1e3))} KB`;
}

/** Seconds a run has actually been working: wall time since it started, minus
 *  every pause, so the clock stands still while paused and resumes without the
 *  gap. A finished run stays at the time it ended. */
export function runSeconds(
  run: Pick<RunStatus, "started_at" | "paused_secs" | "paused_since" | "ended_at">,
  nowSecs: number = Math.floor(Date.now() / 1000),
): number {
  const end = run.ended_at ?? run.paused_since ?? nowSecs;
  return Math.max(0, end - run.started_at - run.paused_secs);
}

export function clock(secs: number): string {
  const total = Math.max(0, Math.floor(secs));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function elapsed(
  run: Pick<RunStatus, "started_at" | "paused_secs" | "paused_since" | "ended_at">,
  nowSecs?: number,
): string {
  return clock(runSeconds(run, nowSecs));
}

// 0–49 At risk · 50–79 Fair · 80–100 Healthy (spec §7)
export function healthBand(score: number | null): "at-risk" | "fair" | "healthy" | "none" {
  if (score == null) return "none";
  if (score < 50) return "at-risk";
  if (score < 80) return "fair";
  return "healthy";
}

export function bandLabel(score: number | null): string {
  const band = healthBand(score);
  const b = strings.bands;
  return band === "at-risk" ? b.atRisk : band === "fair" ? b.fair : band === "healthy" ? b.healthy : b.none;
}

export function healthColor(score: number | null): string {
  const band = healthBand(score);
  if (band === "at-risk") return "var(--crit)";
  if (band === "fair") return "var(--sugg)";
  if (band === "healthy") return "var(--good)";
  return "var(--tx3)";
}

export function typeIcon(typeId: string): string {
  switch (typeId) {
    case "node": return "◆";
    case "python": return "🐍";
    case "rust": return "⬢";
    case "dotnet": return "▣";
    case "godot": return "🎮";
    case "go": return "◉";
    case "java": return "☕";
    default: return "▫";
  }
}
