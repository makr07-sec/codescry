import { describe, expect, it } from "vitest";
import {
  BEAT_CAP,
  type Beat,
  appendBeat,
  bannerText,
  classify,
  formatAgo,
  formatMs,
  formatPct,
  medianMs,
  overall,
  parseHistory,
  uptimePct,
} from "./statusCore";

const beat = (s: Beat["s"], ms: number | null = 100, t = 0): Beat => ({ t, s, ms });

describe("classify", () => {
  it("treats any answer under 500 as reachable, 4xx included", () => {
    expect(classify({ status: 200, ms: 30 })).toBe("up");
    expect(classify({ status: 404, ms: 30 })).toBe("up");
  });

  it("treats an opaque no-cors response as reachable", () => {
    // mode: "no-cors" always reports status 0 — resolving at all proves reach.
    expect(classify({ status: 0, ms: 30 })).toBe("up");
  });

  it("calls 5xx and rate-limiting degraded, not down", () => {
    expect(classify({ status: 503, ms: 30 })).toBe("degraded");
    expect(classify({ status: 429, ms: 30 })).toBe("degraded");
  });

  it("only a failed request is down", () => {
    expect(classify({ status: 0, ms: 8000, error: "aborted" })).toBe("down");
  });
});

describe("overall", () => {
  it("is unknown before any check has answered", () => {
    expect(overall([])).toBe("unknown");
    expect(overall(["unknown", "unknown"])).toBe("unknown");
  });

  it("reports the worst state present", () => {
    expect(overall(["up", "up"])).toBe("up");
    expect(overall(["up", "degraded"])).toBe("degraded");
    expect(overall(["up", "degraded", "down"])).toBe("down");
  });

  it("does not claim all-clear while one monitor is still pending", () => {
    expect(overall(["up", "unknown"])).toBe("degraded");
  });

  it("has banner copy for every state", () => {
    for (const state of ["up", "degraded", "down", "unknown"] as const) {
      expect(bannerText(state)).not.toHaveLength(0);
    }
  });
});

describe("uptimePct", () => {
  it("withholds a percentage under two samples — one check is not history", () => {
    expect(uptimePct([])).toBeNull();
    expect(uptimePct([beat("up")])).toBeNull();
  });

  it("counts only up beats as reachable", () => {
    expect(uptimePct([beat("up"), beat("up"), beat("down"), beat("degraded")])).toBe(50);
  });

  it("ignores pending beats instead of scoring them as failures", () => {
    expect(uptimePct([beat("up"), beat("up"), beat("unknown")])).toBe(100);
  });
});

describe("medianMs", () => {
  it("is null when nothing ever answered", () => {
    expect(medianMs([beat("down", null), beat("down", null)])).toBeNull();
  });

  it("takes the middle of an odd sample and the mean of the middle pair", () => {
    expect(medianMs([beat("up", 10), beat("up", 500), beat("up", 30)])).toBe(30);
    expect(medianMs([beat("up", 10), beat("up", 30)])).toBe(20);
  });
});

describe("appendBeat", () => {
  it("keeps the newest BEAT_CAP beats and leaves the input untouched", () => {
    const start: Beat[] = Array.from({ length: BEAT_CAP }, (_, i) => beat("up", 10, i));
    const next = appendBeat(start, beat("down", null, 999));
    expect(next).toHaveLength(BEAT_CAP);
    expect(next[next.length - 1]?.t).toBe(999);
    expect(next[0]?.t).toBe(1);
    expect(start).toHaveLength(BEAT_CAP);
    expect(start[start.length - 1]?.t).toBe(BEAT_CAP - 1);
  });
});

describe("parseHistory", () => {
  it("returns an empty history for missing or unparseable storage", () => {
    expect(parseHistory(null)).toEqual({});
    expect(parseHistory("not json")).toEqual({});
    expect(parseHistory("[1,2,3]")).toEqual({});
  });

  it("drops malformed beats rather than failing the whole page", () => {
    const raw = JSON.stringify({
      npm: [{ t: 1, s: "up", ms: 20 }, { t: 2, s: "sideways", ms: 20 }, { nope: true }],
      pypi: "not an array",
    });
    expect(parseHistory(raw)).toEqual({ npm: [{ t: 1, s: "up", ms: 20 }] });
  });

  it("trims a stored series that outgrew the cap", () => {
    const raw = JSON.stringify({
      npm: Array.from({ length: BEAT_CAP + 5 }, (_, i) => ({ t: i, s: "up", ms: 5 })),
    });
    expect(parseHistory(raw).npm).toHaveLength(BEAT_CAP);
  });
});

describe("formatting", () => {
  it("switches from ms to seconds past a second", () => {
    expect(formatMs(null)).toBe("—");
    expect(formatMs(87.4)).toBe("87 ms");
    expect(formatMs(1500)).toBe("1.5 s");
  });

  it("keeps whole percentages whole", () => {
    expect(formatPct(null)).toBe("—");
    expect(formatPct(100)).toBe("100%");
    expect(formatPct(0)).toBe("0%");
    expect(formatPct(99.75)).toBe("99.8%");
  });

  it("coarsens age the further back it goes", () => {
    const now = 1_000_000_000;
    expect(formatAgo(now, now)).toBe("just now");
    expect(formatAgo(now - 30_000, now)).toBe("30s ago");
    expect(formatAgo(now - 5 * 60_000, now)).toBe("5m ago");
    expect(formatAgo(now - 3 * 3_600_000, now)).toBe("3h ago");
    expect(formatAgo(now - 2 * 86_400_000, now)).toBe("2d ago");
  });
});
