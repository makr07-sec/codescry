// UI of the in-app update (features.md §13): the progress dialog while an
// update is downloaded and installed, and the bar that offers the interrupted
// run again after the restart.

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { strings } from "../i18n";
import { bytes } from "../lib/format";
import { ipc } from "../lib/ipc";
import type { UpdateResume } from "../lib/types";
import { useApp } from "../state/AppContext";
import type { UpdateInstall } from "../state/useUpdateFlow";
import { Modal } from "./ui";

const t = strings.updates;
// Stable, so the locked dialog does not re-register its key handler on every progress event.
const noop = () => {};

/** Share of the download that is done, or `null` while the size is unknown. */
export function percent(state: UpdateInstall): number | null {
  if (state.phase === "installing") return 100;
  if (!state.total) return null;
  return Math.min(100, Math.round((state.downloaded / state.total) * 100));
}

export function UpdateDialog({
  state,
  onClose,
  onRetry,
  onManual,
}: {
  state: UpdateInstall;
  onClose: () => void;
  onRetry: () => void;
  onManual: () => void;
}) {
  if (state.phase === "idle") return null;

  if (state.phase === "failed") {
    return (
      <Modal
        title={t.install.failedTitle}
        onClose={onClose}
        footer={
          <>
            <button className="btn ghost" onClick={onManual}>↗ {t.download}</button>
            <button className="btn pri" onClick={onRetry}>⟳ {t.install.retry}</button>
          </>
        }
      >
        <p style={{ marginTop: 0 }}>{t.install.failedHint}</p>
        {state.error && (
          <p style={{ marginBottom: 0, fontSize: 12, color: "var(--tx3)", overflowWrap: "anywhere" }}>{state.error}</p>
        )}
      </Modal>
    );
  }

  const pct = percent(state);
  const size =
    state.phase === "installing"
      ? null
      : state.total
        ? t.install.progress(bytes(state.downloaded), bytes(state.total))
        : state.downloaded > 0
          ? bytes(state.downloaded)
          : null;

  return (
    // Locked: the download cannot be cancelled half-way, and the app closes on
    // its own when it is done.
    <Modal title={t.install.title} onClose={noop} locked>
      <p style={{ marginTop: 0 }}>{state.phase === "installing" ? t.install.installing : t.install.downloading}</p>
      <div
        className="progress-track"
        role="progressbar"
        aria-label={t.install.title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct ?? undefined}
      >
        <div style={{ width: `${pct ?? 0}%` }} />
      </div>
      {size && <p style={{ fontSize: 12, color: "var(--tx3)", marginBottom: 0 }}>{size}</p>}
      <p style={{ color: "var(--tx2)", marginBottom: 0 }}>{t.install.restartNote}</p>
      {state.pausedRun && <p style={{ color: "var(--tx2)", marginBottom: 0 }}>{t.install.runPaused}</p>}
    </Modal>
  );
}

export function ResumeBar({
  note,
  busy,
  onResume,
  onDiscard,
}: {
  note: UpdateResume;
  busy: boolean;
  onResume: () => void;
  onDiscard: () => void;
}) {
  return (
    <div className="banner info" role="status" style={{ flexWrap: "wrap" }}>
      <span style={{ flex: "1 1 240px", overflowWrap: "anywhere" }}>
        {note.updated ? t.resume.installed(note.current_version, note.projects) : t.resume.notInstalled(note.projects)}
      </span>
      <button className="btn pri" onClick={onResume} disabled={busy}>▶ {t.resume.cta}</button>
      <button className="btn ghost" onClick={onDiscard} disabled={busy}>{t.resume.discard}</button>
    </div>
  );
}

/** The progress dialog, wired to the app state. */
export function UpdateInstaller() {
  const { updateInstall, installUpdate, closeUpdate, toast } = useApp();
  return (
    <UpdateDialog
      state={updateInstall}
      onClose={closeUpdate}
      onRetry={installUpdate}
      onManual={() => {
        ipc.openReleasePage(strings.updates.downloadPage).catch((e) => toast({ kind: "err", text: String(e) }));
      }}
    />
  );
}

/** The "continue the run?" bar, wired to the app state. */
export function UpdateResumeBar() {
  const { updateResume, resumeRun, discardRun } = useApp();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  if (!updateResume) return null;
  return (
    <ResumeBar
      note={updateResume}
      busy={busy}
      onResume={async () => {
        setBusy(true);
        const started = await resumeRun();
        setBusy(false);
        if (started) navigate("/run");
      }}
      onDiscard={async () => {
        setBusy(true);
        await discardRun();
        setBusy(false);
      }}
    />
  );
}
