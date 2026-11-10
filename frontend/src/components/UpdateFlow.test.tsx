import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { en } from "../i18n/en";
import type { UpdateResume } from "../lib/types";
import { afterUpdate, UPDATE_IDLE, withProgress, type UpdateInstall } from "../state/useUpdateFlow";
import { percent, ResumeBar, UpdateDialog } from "./UpdateFlow";

const t = en.updates;
const noop = () => {};

function dialog(state: UpdateInstall, handlers: Partial<Record<"onClose" | "onRetry" | "onManual", () => void>> = {}) {
  return render(
    <UpdateDialog
      state={state}
      onClose={handlers.onClose ?? noop}
      onRetry={handlers.onRetry ?? noop}
      onManual={handlers.onManual ?? noop}
    />,
  );
}

const note = (over: Partial<UpdateResume> = {}): UpdateResume => ({
  updated: true,
  from_version: "1.5.2",
  current_version: "1.6.0",
  projects: 3,
  ...over,
});

describe("UpdateDialog", () => {
  it("shows nothing until an update is being installed", () => {
    const { container } = dialog(UPDATE_IDLE);
    expect(container.innerHTML).toBe("");
  });

  it("shows the download progress and cannot be closed half-way", () => {
    const onClose = vi.fn();
    dialog({ ...UPDATE_IDLE, phase: "downloading", downloaded: 5_000_000, total: 20_000_000 }, { onClose });

    expect(screen.getByText(t.install.downloading)).toBeTruthy();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("25");
    expect(screen.getByText(t.install.progress("5 MB", "20 MB"))).toBeTruthy();
    expect(screen.getByText(t.install.restartNote)).toBeTruthy();
    // No run was going, so nothing is said about one.
    expect(screen.queryByText(t.install.runPaused)).toBeNull();

    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("says that the run is paused when one was going", () => {
    dialog({ ...UPDATE_IDLE, phase: "downloading", pausedRun: true });
    expect(screen.getByText(t.install.runPaused)).toBeTruthy();
  });

  it("shows a full bar while installing", () => {
    dialog({ ...UPDATE_IDLE, phase: "installing", downloaded: 0, total: null });
    expect(screen.getByText(t.install.installing)).toBeTruthy();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
  });

  it("offers a retry and the manual download when the update failed", () => {
    const onClose = vi.fn();
    const onRetry = vi.fn();
    const onManual = vi.fn();
    dialog({ ...UPDATE_IDLE, phase: "failed", error: "signature mismatch" }, { onClose, onRetry, onManual });

    expect(screen.getByText(t.install.failedTitle)).toBeTruthy();
    expect(screen.getByText("signature mismatch")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(t.install.retry) }));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(t.download) }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onManual).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("percent", () => {
  it("is unknown until the server has said how big the download is", () => {
    expect(percent({ ...UPDATE_IDLE, phase: "downloading", downloaded: 100 })).toBeNull();
  });

  it("never passes 100", () => {
    expect(percent({ ...UPDATE_IDLE, phase: "downloading", downloaded: 30, total: 20 })).toBe(100);
  });
});

describe("ResumeBar", () => {
  it("says the update went in and offers the run that was paused for it", () => {
    const onResume = vi.fn();
    const onDiscard = vi.fn();
    render(<ResumeBar note={note()} busy={false} onResume={onResume} onDiscard={onDiscard} />);

    expect(screen.getByText(t.resume.installed("1.6.0", 3))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(t.resume.cta) }));
    fireEvent.click(screen.getByRole("button", { name: t.resume.discard }));
    expect(onResume).toHaveBeenCalledTimes(1);
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  it("does not claim an update that never went in", () => {
    render(<ResumeBar note={note({ updated: false, current_version: "1.5.2", projects: 1 })} busy={false} onResume={noop} onDiscard={noop} />);
    expect(screen.getByText(t.resume.notInstalled(1))).toBeTruthy();
    expect(screen.queryByText(/Update installed/)).toBeNull();
  });

  it("locks both buttons while one of them is working", () => {
    render(<ResumeBar note={note()} busy onResume={noop} onDiscard={noop} />);
    for (const button of screen.getAllByRole("button")) {
      expect((button as HTMLButtonElement).disabled).toBe(true);
    }
  });
});

describe("afterUpdate", () => {
  it("offers a run whose projects still exist, whether or not the update went in", () => {
    expect(afterUpdate(note())).toBe("offer");
    expect(afterUpdate(note({ updated: false }))).toBe("offer");
  });

  it("only confirms the update when no run is waiting", () => {
    expect(afterUpdate(note({ projects: 0 }))).toBe("installed");
  });

  it("drops a note that has nothing to say", () => {
    expect(afterUpdate(note({ updated: false, projects: 0 }))).toBe("stale");
    expect(afterUpdate(null)).toBe("nothing");
  });
});

describe("withProgress", () => {
  const event = { phase: "downloading" as const, downloaded: 10, total: 100 };

  it("follows the download and keeps the size once it is known", () => {
    const started: UpdateInstall = { ...UPDATE_IDLE, phase: "downloading", pausedRun: true };
    const next = withProgress(started, event);
    expect(next).toMatchObject({ phase: "downloading", downloaded: 10, total: 100, pausedRun: true });
    expect(withProgress(next, { phase: "installing", downloaded: 0, total: null })).toMatchObject({
      phase: "installing",
      total: 100,
    });
  });

  it("ignores late events once the dialog is closed or failed", () => {
    expect(withProgress(UPDATE_IDLE, event)).toBe(UPDATE_IDLE);
    const failed: UpdateInstall = { ...UPDATE_IDLE, phase: "failed", error: "x" };
    expect(withProgress(failed, event)).toBe(failed);
  });
});
