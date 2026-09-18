import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary, reportError } from "./ErrorBoundary";
import { en } from "../i18n/en";
import { ipc } from "../lib/ipc";

function Boom(): never {
  throw new Error("render exploded");
}

describe("ErrorBoundary", () => {
  beforeEach(() => {
    // React logs the caught error to the console; keep the test output clean.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders children when nothing throws", () => {
    render(
      <ErrorBoundary>
        <p>all good</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText("all good")).toBeDefined();
  });

  it("shows the fallback instead of a blank screen and offers recovery actions", async () => {
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toBeDefined();
    expect(screen.getByText(en.crash.title)).toBeDefined();
    expect(screen.getByRole("button", { name: new RegExp(en.crash.reload, "i") })).toBeDefined();
    expect(screen.getByRole("button", { name: new RegExp(en.crash.toDashboard, "i") })).toBeDefined();
    expect(screen.getByRole("button", { name: new RegExp(en.crash.revealLogs, "i") })).toBeDefined();
    // The message is shown up front, not only inside the details pane.
    await waitFor(() => expect(screen.getAllByText(/render exploded/).length).toBeGreaterThan(0));
  });

  it("recovers to the dashboard without a reload", async () => {
    // Stands in for the routed tree: the crashed route throws, the dashboard
    // the reset navigates to does not.
    let onBadRoute = true;
    function Routed() {
      if (onBadRoute) throw new Error("render exploded");
      return <p>dashboard</p>;
    }
    window.location.hash = "#/projects/7";
    render(
      <ErrorBoundary>
        <Routed />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toBeDefined();

    onBadRoute = false;
    fireEvent.click(screen.getByRole("button", { name: new RegExp(en.crash.toDashboard, "i") }));

    await waitFor(() => expect(screen.getByText("dashboard")).toBeDefined());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(window.location.hash).toBe("#/");
  });

  it("writes the crash to the local log with a component stack", async () => {
    const log = vi.spyOn(ipc, "logClientError").mockResolvedValue(undefined);
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    await waitFor(() => expect(log).toHaveBeenCalled());
    const entry = log.mock.calls[0][0];
    expect(entry.kind).toBe("render");
    expect(entry.message).toContain("render exploded");
    expect(entry.component_stack).toContain("Boom");
    expect(entry.at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

describe("reportError", () => {
  // Spying on the same method twice keeps one shared mock, so the calls have to
  // be cleared between cases or `calls[0]` belongs to the previous test.
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("swallows IPC failures so logging can never cause a second crash", async () => {
    vi.spyOn(ipc, "logClientError").mockRejectedValue(new Error("no shell"));
    await expect(reportError("uncaught", new Error("boom"))).resolves.toBeUndefined();
  });

  it("handles a non-Error rejection value", async () => {
    const log = vi.spyOn(ipc, "logClientError").mockResolvedValue(undefined);
    await reportError("unhandled_rejection", "just a string");
    expect(log.mock.calls[0][0].message).toBe("just a string");
    expect(log.mock.calls[0][0].stack).toBe("");
  });
});
