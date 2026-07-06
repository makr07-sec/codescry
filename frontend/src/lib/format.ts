export function relativeTime(epoch: number | null | undefined): string {
  if (!epoch) return "never";
  const secs = Math.floor(Date.now() / 1000) - epoch;
  if (secs < 60) return "just now";
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  if (secs < 7 * 86400) return `${Math.floor(secs / 86400)}d ago`;
  return `${Math.floor(secs / (7 * 86400))}w ago`;
}

export function bytes(n: number | null | undefined): string {
  if (n == null) return "—";
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} GB`;
  if (n >= 1e6) return `${Math.round(n / 1e6)} MB`;
  return `${Math.max(1, Math.round(n / 1e3))} KB`;
}

export function elapsed(startEpoch: number): string {
  const secs = Math.max(0, Math.floor(Date.now() / 1000) - startEpoch);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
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
  return band === "at-risk" ? "At risk" : band === "fair" ? "Fair" : band === "healthy" ? "Healthy" : "Not analyzed";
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
