// Live Scan Progress (spec §5.6, design §09): overall bar, "analyzing now"
// focus card with streaming micro-log, prunable queue. Runs continue if the
// user navigates away — the top-bar pill keeps progress visible.

import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EmptyState, Modal, Shimmer } from "../components/ui";
import { en } from "../i18n/en";
import { bandLabel, elapsed, healthColor, typeIcon } from "../lib/format";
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
  const pct = run.total_projects > 0 ? Math.round((run.done_projects / run.total_projects) * 100) : 0;
  const secsPerProject =
    run.done_projects > 0 ? (Math.floor(Date.now() / 1000) - run.started_at) / run.done_projects : null;
  const etaMins =
    secsPerProject != null
      ? Math.max(1, Math.round(((run.total_projects - run.done_projects) * secsPerProject) / 60))
      : null;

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
            <button className="btn sec" onClick={() => ipc.pauseRun(!run.paused).catch(() => {})}>
              {run.paused ? `▶ ${t.resume}` : `⏸ ${t.pause}`}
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
            {t.projectOf(Math.min(run.done_projects + 1, run.total_projects), run.total_projects)}
            {run.paused && <span className="chip" style={{ marginLeft: 8, color: "var(--sugg-text)" }}>paused</span>}
          </span>
          <span className="mono" style={{ color: "var(--tx3)" }}>
            elapsed {elapsed(run.started_at)}{active && etaMins != null ? ` · ${t.eta(etaMins)}` : ""}
          </span>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-label={t.projectOf(Math.min(run.done_projects + 1, run.total_projects), run.total_projects)}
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
              className="pulse"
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
                {run.current_axis ? `${AXIS_LABELS[run.current_axis]}…` : "starting…"}
                {stalled && <span style={{ color: "var(--sugg-text)" }}> · {t.stillWorking}</span>}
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
          <Shimmer style={{ marginTop: 14 }} />
          <div className="microlog" ref={logRef} style={{ marginTop: 12 }} aria-live="polite">
            {run.log_tail.slice(-14).map((line, i) => (
              <div key={i} style={{ color: i === Math.min(13, run.log_tail.length - 1) ? "var(--accent)" : undefined }}>{line}</div>
            ))}
          </div>
          <div style={{ marginTop: 12, fontSize: 11.5, display: "flex", gap: 16, flexWrap: "wrap" }}>
            <button className="flink" onClick={() => run.current_project_id && ipc.skipAxes(run.current_project_id).catch(() => {})}>
              ⤼ {t.skipAxes}
            </button>
            <button className="flink" onClick={() => run.current_project_id && ipc.skipProject(run.current_project_id).catch(() => {})}>
              ⤻ {t.skipProject}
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
              disabled={q.state !== "done"}
              onClick={() => navigate(`/projects/${q.project_id}`)}
            >
              {typeIcon("")} {q.name}
            </button>
            {q.state === "done" && q.health_score != null && (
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
