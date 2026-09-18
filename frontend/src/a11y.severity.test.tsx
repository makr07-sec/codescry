// WCAG 1.4.1: severity must survive the loss of color. Every place a level is
// shown, three channels have to be present — the badge/chip shape, a glyph
// that differs per level, and the level's word as text (visible, or
// screen-reader-only where a cell has no room for it).
//
// These specs read the accessible name and the glyph, never the color, so a
// regression that swaps a word for a tint fails here.

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SEV_GLYPH, SevCounts, SeverityBadge } from "./components/ui";
import { renderScreen } from "./test/renderScreen";

vi.mock("./lib/ipc", () => import("./test/ipcMock"));

const { resetIpcState, state } = await import("./test/ipcMock");
const fx = await import("./test/fixtures");

beforeEach(() => {
  resetIpcState();
});

describe("severity encoding", () => {
  it("gives each level its own glyph", () => {
    const glyphs = [SEV_GLYPH.critical, SEV_GLYPH.suggested, SEV_GLYPH.optional];
    expect(new Set(glyphs).size).toBe(3);
    expect(glyphs.every((g) => g.trim().length > 0)).toBe(true);
  });

  it("renders a badge as shape + glyph + word", () => {
    const { container } = render(<SeverityBadge severity="critical" />);
    const badge = container.querySelector(".badge-sev");
    expect(badge).not.toBeNull();
    // Shape.
    expect(badge).toHaveClass("sv-crit");
    // Glyph, hidden from readers because the word beside it says the same.
    const glyph = badge!.querySelector("[aria-hidden]");
    expect(glyph).toHaveTextContent(SEV_GLYPH.critical);
    // Word — read as text, not implied by the fill color.
    expect(badge!.textContent).toContain("critical");
  });

  it("spells out all three levels in a count triple", () => {
    render(<SevCounts critical={3} suggested={2} optional={1} />);
    for (const [level, n] of [["critical", "3"], ["suggested", "2"], ["optional", "1"]] as const) {
      const cell = screen.getByText(level).closest(".sevcount");
      expect(cell).not.toBeNull();
      expect(cell!.textContent).toContain(n);
      expect(cell!.querySelector("[aria-hidden]")).toHaveTextContent(SEV_GLYPH[level]);
    }
  });

  it("keeps the words for readers when they are not drawn", () => {
    const { container } = render(<SevCounts critical={1} suggested={0} optional={0} labels="sr" />);
    expect(container.querySelectorAll(".sr-only")).toHaveLength(3);
    expect(screen.getByText("critical").className).toContain("sr-only");
  });

  it("draws the words when there is room", () => {
    render(<SevCounts critical={1} suggested={0} optional={0} labels="visible" />);
    expect(screen.getByText("critical").className).not.toContain("sr-only");
  });
});

describe("severity in the projects table", () => {
  it("labels the worst-severity column instead of leaving a bare color bar", async () => {
    renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());

    // The colored edge is decoration...
    const edges = document.querySelectorAll(".edge");
    expect(edges.length).toBeGreaterThan(0);
    edges.forEach((e) => expect(e).toHaveAttribute("aria-hidden"));
    // ...and the word is what carries it.
    expect(screen.getAllByText("worst: critical").length).toBeGreaterThan(0);
    expect(screen.getAllByText("worst: suggested").length).toBeGreaterThan(0);
    expect(screen.getByText("no open findings")).toBeDefined();
  });

  it("reads the findings cell as glyph, count and level word", async () => {
    renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());

    const row = screen.getByRole("button", { name: "orbit-api" }).closest("tr")!;
    const counts = row.querySelector(".sevcounts")!;
    // orbit-api: 3 critical, 2 suggested, 1 optional.
    expect(counts.textContent).toContain("critical");
    expect(counts.textContent).toContain("suggested");
    expect(counts.textContent).toContain("optional");
    expect(within(counts as HTMLElement).getByText("3")).toBeDefined();
    expect(counts.querySelectorAll(".sevcount [aria-hidden]")).toHaveLength(3);
  });

  it("states the health band, not only the bar's tint", async () => {
    renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());
    expect(document.querySelector(".bar")).toHaveAttribute("aria-hidden");
    expect(screen.getByText("At risk")).toBeDefined();
    expect(screen.getByText("Healthy")).toBeDefined();
  });

  it("carries the levels into the grid view too", async () => {
    const user = userEvent.setup();
    renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());
    await user.click(screen.getByRole("radio", { name: /grid view/i }));

    const card = screen.getByRole("button", { name: /orbit-api/i });
    expect(card.textContent).toContain("critical");
    expect(card.querySelector(".sevcounts")).not.toBeNull();
  });
});

describe("severity in the portfolio heatmap", () => {
  it("names every cell and gives it a glyph", async () => {
    renderScreen("/portfolio");
    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1, name: /portfolio report/i })).toBeDefined();
    });

    // Two fixture rows whose fills differ only by hue.
    const crit = screen.getByRole("button", { name: /orbit-api · Missing pieces · 3 open critical/i });
    const sugg = screen.getByRole("button", { name: /pixel-forge · Missing pieces · 4 open suggested/i });
    expect(crit.querySelector(".hglyph")).toHaveTextContent(SEV_GLYPH.critical);
    expect(sugg.querySelector(".hglyph")).toHaveTextContent(SEV_GLYPH.suggested);
    // Different glyphs, not the same dot twice.
    expect(crit.querySelector(".hglyph")!.textContent).not.toBe(sugg.querySelector(".hglyph")!.textContent);

    // The not-run and clean states are distinguishable as well.
    expect(screen.getByRole("button", { name: /orbit-api · UI assessment · not in this run/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /pixel-forge · Feature suggestions · clean/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /orbit-api · Bloat · errored/i })).toBeDefined();
  });
});

describe("severity in the report", () => {
  it("spells the counts out in the header", async () => {
    renderScreen("/projects/1");
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "orbit-api" })).toBeDefined());

    const counts = document.querySelector(".sevcounts")!;
    expect(within(counts as HTMLElement).getByText("critical").className).not.toContain("sr-only");
    expect(counts.querySelectorAll(".sevcount [aria-hidden]")).toHaveLength(3);
  });

  it("names the worst level on each axis in the sub-nav", async () => {
    renderScreen("/projects/1");
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "orbit-api" })).toBeDefined());

    const nav = screen.getByRole("navigation", { name: /axes/i });
    // Missing pieces has an open critical; feature only an optional.
    expect(within(nav).getByRole("button", { name: /worst: critical.*Missing pieces/i })).toBeDefined();
    expect(within(nav).getByRole("button", { name: /worst: optional.*Feature suggestions/i })).toBeDefined();
    // Statuses are words, not glyph-only.
    expect(within(nav).getByRole("button", { name: /UI assessment.*not run/i })).toBeDefined();
    expect(within(nav).getByRole("button", { name: /Bloat.*failed/i })).toBeDefined();
  });

  it("marks a finding's level with a badge that reads as text", async () => {
    renderScreen("/projects/1");
    await waitFor(() => expect(screen.getByText("No test suite")).toBeDefined());

    const card = screen.getByText("No test suite").closest(".fcard")!;
    const badge = card.querySelector(".badge-sev")!;
    expect(badge.textContent).toContain("critical");
    expect(badge.className).toContain("sv-crit");
  });
});

describe("severity in the live run", () => {
  it("gives the running queue row a state word like every other row", async () => {
    state.run = { ...fx.runActive };
    renderScreen("/run");
    await waitFor(() => {
      expect(screen.getByRole("progressbar", { name: /project 2 of 4/i })).toBeDefined();
    });

    for (const word of ["done", "running", "queued", "failed"]) {
      expect(screen.getAllByText(word).length).toBeGreaterThan(0);
    }
  });
});
