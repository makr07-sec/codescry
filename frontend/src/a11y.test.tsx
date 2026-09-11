// axe-core pass over every app screen, mounted in the real Shell.
// See src/test/a11y.ts for which rules run and why two are off.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkA11y, summarize } from "./test/a11y";
import { renderOnboarding, renderScreen } from "./test/renderScreen";

vi.mock("./lib/ipc", () => import("./test/ipcMock"));

const { resetIpcState, state } = await import("./test/ipcMock");
const fx = await import("./test/fixtures");

beforeEach(() => {
  resetIpcState();
});

async function auditRoute(route: string, settled: () => void) {
  const { container } = renderScreen(route);
  await waitFor(settled);
  const results = await checkA11y(container);
  expect(summarize(results)).toBe("");
  expect(results).toHaveNoViolations();
}

describe("screen accessibility", () => {
  it("dashboard has no violations", async () => {
    await auditRoute("/", () => {
      expect(screen.getByRole("heading", { level: 1, name: /your portfolio/i })).toBeDefined();
    });
  });

  it("projects table has no violations", async () => {
    await auditRoute("/projects", () => {
      expect(screen.getByRole("table")).toBeDefined();
    });
  });

  it("projects grid has no violations", async () => {
    const { container } = renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());
    await userEvent.click(screen.getByRole("radio", { name: /grid view/i }));
    const results = await checkA11y(container);
    expect(summarize(results)).toBe("");
    expect(results).toHaveNoViolations();
  });

  it("project report has no violations", async () => {
    await auditRoute("/projects/1", () => {
      expect(screen.getByText("orbit-api")).toBeDefined();
      expect(screen.getByText("No test suite")).toBeDefined();
    });
  });

  it("portfolio report has no violations", async () => {
    await auditRoute("/portfolio", () => {
      expect(screen.getByRole("heading", { level: 1, name: /portfolio report/i })).toBeDefined();
    });
  });

  it("scan history has no violations", async () => {
    await auditRoute("/projects/1/history", () => {
      expect(screen.getByRole("heading", { level: 1, name: /scan history/i })).toBeDefined();
    });
  });

  it("live run has no violations", async () => {
    state.run = { ...fx.runActive };
    await auditRoute("/run", () => {
      expect(screen.getByRole("progressbar", { name: /project 2 of 4/i })).toBeDefined();
    });
  });

  it("idle run has no violations", async () => {
    await auditRoute("/run", () => {
      expect(screen.getByText(/no run in progress/i)).toBeDefined();
    });
  });

  // Each step swaps in a different control set (tag inputs, a slider, switches),
  // so one audit per step rather than one for the screen.
  it.each([0, 1, 2, 3, 4, 5])("about-me step %i has no violations", async (step) => {
    const { container } = renderScreen("/about-me");
    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1, name: /about me/i })).toBeDefined();
    });
    await userEvent.click(screen.getByRole("button", { name: new RegExp(`^Step ${step + 1}:`) }));
    const results = await checkA11y(container);
    expect(summarize(results)).toBe("");
    expect(results).toHaveNoViolations();
  });

  it("ideas has no violations", async () => {
    await auditRoute("/ideas", () => {
      expect(screen.getByText("Pi-hosted backup warden")).toBeDefined();
    });
  });

  it("onboarding has no violations", async () => {
    const { container } = renderOnboarding();
    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1 })).toBeDefined();
    });
    const results = await checkA11y(container);
    expect(summarize(results)).toBe("");
    expect(results).toHaveNoViolations();
  });

  it("settings has no violations", async () => {
    await auditRoute("/settings", () => {
      expect(screen.getByRole("heading", { level: 1, name: /settings/i })).toBeDefined();
    });
  });

  it("not-found has no violations", async () => {
    await auditRoute("/nope", () => {
      expect(screen.getByRole("heading", { level: 1, name: /this screen doesn't exist/i })).toBeDefined();
    });
  });

  it("run picker modal has no violations", async () => {
    const { container } = renderScreen("/projects");
    await waitFor(() => expect(screen.getByRole("table")).toBeDefined());
    await userEvent.click(within(screen.getByRole("complementary")).getByRole("button", { name: /run/i }));
    const dialog = await screen.findByRole("dialog");
    // Scope to the dialog too: a modal's own tree must be clean on its own.
    for (const node of [container, dialog]) {
      const results = await checkA11y(node);
      expect(summarize(results)).toBe("");
      expect(results).toHaveNoViolations();
    }
  });

  it("model-gate banner keeps the dashboard clean", async () => {
    state.model = { ...state.model, state: "engine_missing", installed: false, engine_reachable: false };
    await auditRoute("/", () => {
      expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
    });
  });
});
