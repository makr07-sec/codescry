// The live-run screen reacts to Pause, Resume and the two Skip links at once,
// and its clock stands still while the run is paused.

import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RunStatus } from "./lib/types";
import { renderScreen } from "./test/renderScreen";

vi.mock("./lib/ipc", () => import("./test/ipcMock"));

const { resetIpcState, state, ipc } = await import("./test/ipcMock");
const fx = await import("./test/fixtures");

const NOW = 1_800_000_000;

beforeEach(() => {
  resetIpcState();
  vi.spyOn(Date, "now").mockReturnValue(NOW * 1000);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function live(over: Partial<RunStatus> = {}): RunStatus {
  return { ...fx.runActive, started_at: NOW - 125, ...over };
}

/** A promise the test settles by hand, to look at the state in between. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe("pause", () => {
  it("answers the click at once and settles on Resume", async () => {
    state.run = live();
    const gate = deferred<RunStatus>();
    vi.spyOn(ipc, "pauseRun").mockImplementation(() => gate.promise);
    const user = userEvent.setup();
    renderScreen("/run");

    await user.click(await screen.findByRole("button", { name: /^⏸ Pause$/ }));
    const busy = screen.getByRole("button", { name: "Pausing…" });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute("aria-busy", "true");

    state.run = live({ paused: true, paused_since: NOW - 5 });
    await act(async () => gate.resolve(state.run));

    expect(await screen.findByRole("button", { name: /Resume/ })).toBeEnabled();
    expect(screen.getByText("paused")).toBeInTheDocument();
    expect(screen.getByText(/Paused — Outdated tech restarts when you resume/)).toBeInTheDocument();
  });

  it("goes back to Pause and says why when the command fails", async () => {
    state.run = live();
    vi.spyOn(ipc, "pauseRun").mockRejectedValue(new Error("no run"));
    const user = userEvent.setup();
    renderScreen("/run");

    await user.click(await screen.findByRole("button", { name: /^⏸ Pause$/ }));

    expect(await screen.findByText(/no run/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^⏸ Pause$/ })).toBeEnabled();
  });
});

describe("pause: errors", () => {
  it("does not blame the pause when only the refresh afterwards fails", async () => {
    state.run = live();
    vi.spyOn(ipc, "pauseRun").mockResolvedValue(live({ paused: true, paused_since: NOW }));
    vi.spyOn(ipc, "getRunStatus").mockRejectedValue(new Error("status read failed"));
    const user = userEvent.setup();
    renderScreen("/run");
    vi.mocked(ipc.getRunStatus).mockResolvedValueOnce(state.run);

    await user.click(await screen.findByRole("button", { name: /^⏸ Pause$/ }));

    await waitFor(() => expect(ipc.pauseRun).toHaveBeenCalledWith(true));
    expect(screen.queryByText(/status read failed/)).not.toBeInTheDocument();
  });
});

describe("queue rows of skipped projects", () => {
  it("shows the score and change of the axes that finished before the skip", async () => {
    state.run = live({
      queue: fx.runActive.queue.map((q) =>
        q.project_id === 3
          ? { ...q, state: "skipped" as const, health_score: 65, health_delta: -15, axes_done: ["missing"] }
          : q,
      ),
    });
    renderScreen("/run");

    expect(await screen.findByText("-15")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /tidy-notes/ })).toBeEnabled();
  });
});

describe("elapsed time and ETA", () => {
  it("freezes while paused and carries on without the pause after Resume", async () => {
    // 125 s since start, paused for the last 20 s: the clock reads 105 s.
    state.run = live({ paused: true, paused_since: NOW - 20, done_projects: 1 });
    const user = userEvent.setup();
    renderScreen("/run");
    expect(await screen.findByText(/elapsed 1:45/)).toBeInTheDocument();
    // No ETA is promised while nothing is moving.
    expect(screen.queryByText(/min left/)).not.toBeInTheDocument();

    // A minute passes; the display must not move.
    vi.spyOn(Date, "now").mockReturnValue((NOW + 60) * 1000);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1_100));
    });
    expect(screen.getByText(/elapsed 1:45/)).toBeInTheDocument();

    // Resume: the 80 s pause (20 s + the minute) is subtracted for good.
    vi.spyOn(ipc, "pauseRun").mockImplementation(async () => {
      state.run = live({ paused: false, paused_since: null, paused_secs: 80, done_projects: 1 });
      return state.run;
    });
    await user.click(screen.getByRole("button", { name: /Resume/ }));
    // 185 s since start - 80 s paused = 105 s: still 1:45, not 3:05.
    await waitFor(() => expect(screen.getByRole("button", { name: /^⏸ Pause$/ })).toBeInTheDocument());
    expect(screen.getByText(/elapsed 1:45/)).toBeInTheDocument();
    expect(screen.getByText(/min left/)).toBeInTheDocument();
  });

  it("derives the ETA from working time, not wall time", async () => {
    // 1 of 4 done after 120 s of work although 600 s of wall time passed.
    state.run = live({ started_at: NOW - 720, paused_secs: 600, done_projects: 1 });
    renderScreen("/run");
    // 3 left at 120 s each = 6 min.
    expect(await screen.findByText(/~6 min left/)).toBeInTheDocument();
  });

  it("stops the clock once the run has finished", async () => {
    state.run = live({ active: false, finished: true, outcome: "complete", ended_at: NOW - 30 });
    renderScreen("/run");
    expect(await screen.findByText(/elapsed 1:35/)).toBeInTheDocument();
  });
});

describe("skip", () => {
  it("shows Skipping… on the clicked link and dims both", async () => {
    state.run = live();
    const skipProject = vi.spyOn(ipc, "skipProject");
    const user = userEvent.setup();
    renderScreen("/run");

    await user.click(await screen.findByRole("button", { name: /Skip project/ }));

    expect(skipProject).toHaveBeenCalledWith(2);
    const busy = screen.getByRole("button", { name: /Skipping…/ });
    expect(busy).toBeDisabled();
    expect(screen.getByRole("button", { name: /Skip remaining axes/ })).toBeDisabled();
    expect(screen.getByText("Skipping this project…")).toBeInTheDocument();
  });

  it("says what is being skipped for the axes link", async () => {
    state.run = live();
    const user = userEvent.setup();
    renderScreen("/run");

    await user.click(await screen.findByRole("button", { name: /Skip remaining axes/ }));

    expect(screen.getByText("Skipping the remaining axes…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Skip project/ })).toBeDisabled();
  });

  it("lets go once the queue has moved on to the next project", async () => {
    state.run = live();
    const user = userEvent.setup();
    renderScreen("/run");
    await user.click(await screen.findByRole("button", { name: /Skip project/ }));
    expect(screen.getByRole("button", { name: /Skipping…/ })).toBeDisabled();

    // The backend marked project 2 skipped and moved to project 3.
    state.run = live({
      current_project_id: 3,
      current_project_name: "tidy-notes",
      skipped_projects: 1,
      queue: fx.runActive.queue.map((q) => (q.project_id === 2 ? { ...q, state: "skipped" as const } : q)),
    });
    await user.click(screen.getByRole("button", { name: /^⏸ Pause$/ }));

    expect(await screen.findByRole("button", { name: /Skip project/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Skip remaining axes/ })).toBeEnabled();
    // A skipped project counts as handled: project 1 done + 1 skipped = on the 3rd.
    expect(screen.getAllByText(/Project 3 of 4/).length).toBeGreaterThan(0);
  });

  it("does not carry a skip over into a new run that reuses the project id", async () => {
    state.run = live();
    const user = userEvent.setup();
    renderScreen("/run");
    await user.click(await screen.findByRole("button", { name: /Skip project/ }));
    expect(screen.getByRole("button", { name: /Skipping…/ })).toBeDisabled();

    // A new run starts later and works on the same project id first.
    state.run = live({ started_at: NOW - 3, skipped_projects: 0 });
    await user.click(screen.getByRole("button", { name: /^⏸ Pause$/ }));

    expect(await screen.findByRole("button", { name: /Skip project/ })).toBeEnabled();
    expect(screen.queryByText("Skipping this project…")).not.toBeInTheDocument();
  });

  it("re-enables the links and reports the error when the command fails", async () => {
    state.run = live();
    vi.spyOn(ipc, "skipAxes").mockRejectedValue(new Error("engine busy"));
    const user = userEvent.setup();
    renderScreen("/run");

    await user.click(await screen.findByRole("button", { name: /Skip remaining axes/ }));

    expect(await screen.findByText(/engine busy/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Skip remaining axes/ })).toBeEnabled();
  });
});
