// Live Scan Progress (spec §5.6, design §09): overall bar, "analyzing now"
// focus card with streaming micro-log, prunable queue. Runs continue if the
// user navigates away — the top-bar pill keeps progress visible.

import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EmptyState, Modal, Shimmer } from "../components/ui";
import { en } from "../i18n/en";
import { bandLabel, elapsed, healthColor, runSeconds, typeIcon } from "../lib/format";
import { ipc } from "../lib/ipc";
import { AXES, type Axis, AXIS_LABELS } from "../lib/types";
import { useApp } from "../state/AppContext";

const t = en.run;

const AXIS_SHORT: Record<Axis, string> = {
  missing: "missing", feature: "feature", outdated: "tech", ui: "ui", bloat: "bloat",
};

export function Run() {
  const { run, refreshRun, openPicker, toast } = useApp();
  const navigate = useNavigate();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [tick, setTick] = useState(0);
  const [stalled, setStalled] = useState(false);
  // What the user just asked for, shown at once while the backend catches up.
  // Pause is the wanted state; a skip is tied to the project and the run it was
  // asked for, so it lapses on its own when the queue moves on or a new run
  // starts (a new run can reuse the project id, never the start time).
  const [wantPaused, setWantPaused] = useState<boolean | null>(null);
  const [skipAsked, setSkipAsked] = useState<
    { kind: "axes" | "project"; projectId: number; startedAt: number } | null
  >(null);
  const lastLogAt = useRef(Date.now());
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    refreshRun();
    const timer = window.setInterval(() => setTick((v) => v + 1), 1000);
    return () => window.clearInterval(timer);
  }, [refreshRun]);

  useEffect(() => {
    lastLogAt.current = Date.now();
    setStalled(false);
  }, [run?.log_tail.length, run?.current_axis]);

  useEffect(() => {
    if (run?.active && Date.now() - lastLogAt.current > 30_000) setStalled(true);
  }, [tick, run?.active]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [run?.log_tail.length]);

  if (!run || (!run.active && !run.finished && run.total_projects === 0)) {
    return (
      <div className="card">
        <EmptyState
          heading="h1"
          icon="▶"
          title={t.idleTitle}
          note={t.idleNote}
          action={<button className="btn pri" onClick={() => openPicker()}>▶ {en.nav.run}</button>}
        />
      </div>
    );
  }

  const active = run.active;
  // A skipped project is as far along the queue as a finished one.
  const handled = run.done_projects + run.skipped_projects;
  const position = t.projectOf(Math.min(handled + 1, run.total_projects), run.total_projects);
  const pct = run.total_projects > 0 ? Math.round((handled / run.total_projects) * 100) : 0;
  // Working time only: paused time is neither elapsed nor part of the pace.
  const secsPerProject = run.done_projects > 0 ? runSeconds(run) / run.done_projects : null;
  const etaMins =
    secsPerProject != null
      ? Math.max(1, Math.round(((run.total_projects - handled) * secsPerProject) / 60))
      : null;
  const pausing = wantPaused !== null && wantPaused !== run.paused;
  const skipping =
    skipAsked !== null &&
    skipAsked.projectId === run.current_project_id &&
    skipAsked.startedAt === run.started_at
      ? skipAsked
      : null;

  const togglePause = async () => {
    const want = !run.paused;
    setWantPaused(want);
    try {
      try {
        await ipc.pauseRun(want);
      } catch (e) {
        // Only the command itself reports an error; the refresh below handles
        // its own failures. Either way, resync with what the backend says.
        toast({ kind: "err", text: String(e) });
      }
      await refreshRun();
    } finally {
      setWantPaused(null);
    }
  };

  const skip = async (kind: "axes" | "project") => {
    const projectId = run.current_project_id;
    if (projectId == null || skipping) return;
    setSkipAsked({ kind, projectId, startedAt: run.started_at });
    try {
      await (kind === "axes" ? ipc.skipAxes(projectId) : ipc.skipProject(projectId));
    } catch (e) {
      setSkipAsked(null);
      toast({ kind: "err", text: String(e) });
    }
  };

  const cancel = async (mode: "soft" | "hard") => {
    setConfirmCancel(false);
    try {
      await ipc.cancelRun(mode);
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const currentEntry = run.queue.find((q) => q.project_id === run.current_project_id);

  return (
    <div>
      <div className="screen-h">
        <div>
          <h1>{active ? "Scanning portfolio…" : t.complete(run.done_projects, run.failed_projects)}</h1>
          <div className="sub">{run.run_label}</div>
        </div>
        {active ? (
          <div style={{ display: "flex", gap: 10 }}>
            <button className="btn sec" onClick={togglePause} disabled={pausing} aria-busy={pausing}>
              {pausing
                ? (wantPaused ? t.pausing : t.resuming)
                : run.paused ? `▶ ${t.resume}` : `⏸ ${t.pause}`}
            </button>
            <button className="btn danger" onClick={() => setConfirmCancel(true)}>✕ {t.cancel}</button>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 10 }}>
            <button className="btn sec" onClick={() => navigate("/portfolio")}>{t.viewPortfolio}</button>
            <button className="btn pri" onClick={() => openPicker()}>↻ {t.runAgain}</button>
          </div>
        )}
      </div>

      {/* overall */}
      <div className="card" style={{ padding: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 8, flexWrap: "wrap", gap: 6 }}>
          <span style={{ color: "var(--tx2)" }}>
            {position}
            {run.paused && <span className="chip" style={{ marginLeft: 8, color: "var(--sugg-text)" }}>{t.paused}</span>}
          </span>
          <span className="mono" style={{ color: "var(--tx3)" }}>
            elapsed {elapsed(run)}{active && !run.paused && etaMins != null ? ` · ${t.eta(etaMins)}` : ""}
          </span>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-label={position}
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuetext={`${pct}%`}
        >
          <div style={{ width: `${pct}%` }} />
        </div>
      </div>

      {/* analyzing-now focus card */}
      {active && run.current_project_name != null && (
        <div className="card" style={{ padding: 20, marginTop: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              className={run.paused ? undefined : "pulse"}
              style={{ width: 40, height: 40, borderRadius: 10, background: "var(--s2)", border: "1px solid var(--accent)", display: "grid", placeItems: "center", fontSize: 18 }}
              aria-hidden
            >
              ◆
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontWeight: 600, fontSize: 15 }}>{run.current_project_name}</span>
                <span className="lab" style={{ color: "var(--accent)" }}>{t.analyzingNow}</span>
              </div>
              <div style={{ fontSize: 12, color: "var(--tx2)", marginTop: 3 }}>
                {skipping
                  ? (skipping.kind === "axes" ? t.skippingAxesNote : t.skippingProjectNote)
                  : run.paused
                    ? t.pausedNote(run.current_axis ? AXIS_LABELS[run.current_axis] : "the analysis")
                    : run.current_axis ? `${AXIS_LABELS[run.current_axis]}…` : "starting…"}
                {stalled && !run.paused && !skipping && <span style={{ color: "var(--sugg-text)" }}> · {t.stillWorking}</span>}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
            {AXES.filter((a) => run.axes.includes(a)).map((a) => {
              const done = currentEntry?.axes_done.includes(a);
              const inFlight = run.current_axis === a;
              return (
                <span key={a} className={`axseg ${done ? "done" : inFlight ? "run" : ""}`}>
                  {AXIS_SHORT[a]} {done ? "✓" : inFlight ? "⟳" : ""}
                </span>
              );
            })}
          </div>
          {!run.paused && <Shimmer style={{ marginTop: 14 }} />}
          <div className="microlog" ref={logRef} style={{ marginTop: 12 }} aria-live="polite">
            {run.log_tail.slice(-14).map((line, i) => (
              <div key={i} style={{ color: i === Math.min(13, run.log_tail.length - 1) ? "var(--accent)" : undefined }}>{line}</div>
            ))}
          </div>
          <div style={{ marginTop: 12, fontSize: 11.5, display: "flex", gap: 16, flexWrap: "wrap" }}>
            <button className="flink skipbtn" onClick={() => skip("axes")} disabled={skipping != null} aria-busy={skipping?.kind === "axes"}>
              ⤼ {skipping?.kind === "axes" ? t.skipping : t.skipAxes}
            </button>
            <button className="flink skipbtn" onClick={() => skip("project")} disabled={skipping != null} aria-busy={skipping?.kind === "project"}>
              ⤻ {skipping?.kind === "project" ? t.skipping : t.skipProject}
            </button>
          </div>
        </div>
      )}

      {/* queue */}
      <div className="lab" style={{ margin: "20px 0 10px" }}>{t.queue}</div>
      <div className="card" style={{ overflow: "hidden" }}>
        {run.queue.map((q) => (
          <div key={q.project_id} className="qrow" style={q.state === "running" ? { background: "var(--s2)" } : undefined}>
            {/* Glyph is decoration; the state word at the end of the row is the
                signal, so "running" gets one too instead of an empty cell. */}
            <span aria-hidden style={{ color: q.state === "done" ? "var(--good)" : q.state === "running" ? "var(--accent)" : q.state === "failed" ? "var(--crit)" : "var(--tx3)" }}>
              {q.state === "done" ? "✓" : q.state === "running" ? "⟳" : q.state === "failed" ? "✕" : q.state === "skipped" ? "⤻" : "○"}
            </span>
            <button
              className="flink"
              style={{ flex: 1, textAlign: "left", color: q.state === "queued" ? "var(--tx2)" : "var(--tx)", fontWeight: q.state === "running" ? 600 : 500, fontSize: 13 }}
              disabled={q.state !== "done" && !(q.state === "skipped" && q.axes_done.length > 0)}
              onClick={() => navigate(`/projects/${q.project_id}`)}
            >
              {typeIcon("")} {q.name}
            </button>
            {(q.state === "done" || (q.state === "skipped" && q.axes_done.length > 0)) && q.health_score != null && (
              <>
                <span className="mono" style={{ color: healthColor(q.health_score), fontSize: 12 }}>
                  {q.health_score}
                  <span className="sr-only"> {bandLabel(q.health_score)}</span>
                </span>
                {q.health_delta != null && q.health_delta !== 0 && (
                  <span className="mono" style={{ fontSize: 11, color: q.health_delta > 0 ? "var(--good)" : "var(--crit)" }}>
                    {q.health_delta > 0 ? `+${q.health_delta}` : q.health_delta}
                    <span className="sr-only"> since last scan</span>
                  </span>
                )}
              </>
            )}
            {q.state === "running" && (
              <span
                className="bar"
                style={{ width: 80 }}
                role="progressbar"
                aria-label={`${q.name} axes complete`}
                aria-valuenow={q.axes_done.length}
                aria-valuemin={0}
                aria-valuemax={Math.max(1, run.axes.length)}
              >
                <div style={{ width: `${(q.axes_done.length / Math.max(1, run.axes.length)) * 100}%`, background: "var(--accent)" }} />
              </span>
            )}
            <span className="mono" style={{ color: "var(--tx3)", fontSize: 11 }}>
              {q.state === "queued" ? t.queued
                : q.state === "failed" ? t.failed
                : q.state === "skipped" ? t.skipped
                : q.state === "done" ? t.done
                : t.running}
            </span>
          </div>
        ))}
      </div>

      {confirmCancel && (
        <Modal
          title={t.cancel}
          onClose={() => setConfirmCancel(false)}
          footer={
            <>
              <button className="btn ghost" onClick={() => setConfirmCancel(false)}>Keep scanning</button>
              <button className="btn sec" onClick={() => cancel("soft")}>{t.cancelSoft}</button>
              <button className="btn danger" onClick={() => cancel("hard")}>{t.cancelHard}</button>
            </>
          }
        >
          <p style={{ margin: 0, fontSize: 13.5, color: "var(--tx2)" }}>{t.cancelNote}</p>
        </Modal>
      )}
    </div>
  );
}
