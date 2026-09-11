import { describe, expect, it } from "vitest";

import {
  SPARK_HEIGHT,
  SPARK_WIDTH,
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

describe("esc", () => {
  it("neutralises every HTML metacharacter", () => {
    expect(esc(`<script>alert("x")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;",
    );
    expect(esc("O'Brien & Co")).toBe("O&#39;Brien &amp; Co");
  });

  it("renders null and undefined as empty, not as the word", () => {
    expect(esc(null)).toBe("");
    expect(esc(undefined)).toBe("");
  });
});

describe("num", () => {
  it("groups thousands", () => {
    expect(num(1904)).toBe("1,904");
    expect(num(0)).toBe("0");
  });

  it("shows a dash for anything that is not a real number", () => {
    expect(num(undefined)).toBe("—");
    expect(num(null)).toBe("—");
    expect(num(Number.NaN)).toBe("—");
  });
});

describe("money", () => {
  it("renders cents as a currency amount", () => {
    expect(money(2900, "EUR")).toBe("€29.00");
    expect(money(0, "EUR")).toBe("€0.00");
  });

  it("falls back to EUR when the row carries no currency", () => {
    expect(money(1900, "")).toBe("€19.00");
  });
});

describe("duration", () => {
  it("splits minutes from seconds", () => {
    expect(duration(96)).toBe("1m 36s");
    expect(duration(45)).toBe("45s");
    expect(duration(0)).toBe("0s");
  });

  it("shows a dash when Plausible reports nothing", () => {
    expect(duration(null)).toBe("—");
    expect(duration(undefined)).toBe("—");
  });
});

describe("day", () => {
  it("trims an ISO timestamp to its date", () => {
    expect(day("2026-09-04 10:12:33")).toBe("2026-09-04");
    expect(day("2026-09-04T10:12:33+00:00")).toBe("2026-09-04");
  });

  it("does not invent a date for an account that never signed in", () => {
    expect(day(null)).toBe("—");
    expect(day("")).toBe("—");
  });
});

describe("stat", () => {
  it("omits the note element entirely when there is no note", () => {
    expect(stat("visitors", "812")).not.toContain("ad-stat-n");
    expect(stat("new", "3", "last 30d")).toContain("last 30d");
  });

  it("escapes values coming from the API", () => {
    expect(stat("product", "<b>x</b>")).toContain("&lt;b&gt;x&lt;/b&gt;");
  });
});

describe("notConfigured", () => {
  it("states the integration is unwired rather than reporting zero", () => {
    const html = notConfigured("Payments", "Set PAYMENTS_PROVIDER.");
    expect(html).toContain("Payments is not wired up.");
    expect(html).toContain("Set PAYMENTS_PROVIDER.");
  });
});

describe("sparkline", () => {
  it("draws nothing when there is no trend to draw", () => {
    expect(sparkline([])).toBe("");
    expect(sparkline([5])).toBe("");
  });

  it("spans the full viewBox width and puts the peak at the top", () => {
    const svg = sparkline([0, 10]);
    expect(svg).toContain(`viewBox="0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}"`);
    expect(svg).toContain(`points="0.0,${SPARK_HEIGHT.toFixed(1)} ${SPARK_WIDTH.toFixed(1)},0.0"`);
  });

  it("draws a flat baseline for an all-zero window instead of dividing by zero", () => {
    const svg = sparkline([0, 0, 0]);
    expect(svg).toContain(`points="0.0,90.0 320.0,90.0 640.0,90.0"`);
    expect(svg).not.toContain("NaN");
  });

  it("labels the peak for screen readers", () => {
    expect(sparkline([3, 42, 7])).toContain('aria-label="Daily trend, peak 42"');
  });
});

describe("table", () => {
  it("renders the empty state instead of a headless table", () => {
    const html = table(["Product"], [], "Nothing sold yet.");
    expect(html).toContain("Nothing sold yet.");
    expect(html).not.toContain("<table");
  });

  it("escapes headers but leaves pre-built cell markup alone", () => {
    const html = table(["A & B"], [[`<span class="mono">ok</span>`]], "empty");
    expect(html).toContain("A &amp; B");
    expect(html).toContain(`<td><span class="mono">ok</span></td>`);
  });

  it("keeps one row per record", () => {
    const html = table(["N"], [["1"], ["2"], ["3"]], "empty");
    expect(html.match(/<tr>/g)).toHaveLength(4); // 3 body rows + the header row
  });
});
