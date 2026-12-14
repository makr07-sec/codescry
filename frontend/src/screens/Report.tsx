// Single Project Report (spec §5.4, design §07): sticky axis sub-nav, health
// header, five axis sections with per-axis treatments, resolve/snooze.

import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { EmptyState, HealthRing, SevCounts, SevDot, SeverityBadge, Shimmer } from "../components/ui";
import { strings } from "../i18n";
import { bandLabel, healthBand, relativeTime, typeIcon } from "../lib/format";
import { assetUrl, ipc } from "../lib/ipc";
import {
  type Axis,
  type AxisResult,
  type Finding,
  type ProjectReport,
} from "../lib/types";
import { useApp } from "../state/AppContext";

const t = strings.report;

const AXIS_ICONS: Record<Axis, string> = {
  missing: "◈",
  feature: "✦",
  outdated: "⟳",
  ui: "▣",
  bloat: "⊟",
};

function worstSeverity(findings: Finding[]): "critical" | "suggested" | "optional" | "clean" {
  const open = findings.filter((f) => f.user_state === "open");
  if (open.some((f) => f.severity === "critical")) return "critical";
  if (open.some((f) => f.severity === "suggested")) return "suggested";
  if (open.length > 0) return "optional";
  return "clean";
}


export function Report() {
  const { id } = useParams();
  const projectId = Number(id);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { model, run, dataVersion, toast, bumpData } = useApp();
  const [report, setReport] = useState<ProjectReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [screenshotSrc, setScreenshotSrc] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const [activeAxis, setActiveAxis] = useState<Axis>("missing");

  const load = useCallback(() => {
    ipc.getReport(projectId).then((r) => {
      setReport(r);
      setError(null);
      if (r.screenshot) assetUrl(r.screenshot.image_ref).then(setScreenshotSrc);
      else setScreenshotSrc(null);
    }).catch((e) => setError(String(e)));
  }, [projectId]);

  useEffect(load, [load, dataVersion, run?.done_projects, run?.current_axis]);

  // Deep-link ?axis=… scrolls to that section (dashboard "Fix ▸").
  useEffect(() => {
    const axis = params.get("axis");
    if (axis && report) {
      window.setTimeout(() => {
        sectionRefs.current[axis]?.scrollIntoView({ block: "start" });
        setActiveAxis(axis as Axis);
      }, 60);
    }
  }, [params, report != null]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <EmptyState heading="h1" icon="✕" title={t.loadFailed} note={error} />;
  if (!report) return <Shimmer height={120} style={{ borderRadius: 12 }} />;

  const p = report.project;
  const modelReady = model?.state === "ready";
  const scanningThis = run?.active && run.current_project_id === p.id;
  const axisInFlight = scanningThis ? run?.current_axis : null;

  const jump = (axis: Axis) => {
    setActiveAxis(axis);
    sectionRefs.current[axis]?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const runAxis = async (axis: Axis | null) => {
    try {
      await ipc.startRun([p.id], axis ? [axis] : []);
      navigate("/run");
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const setState = async (f: Finding, state: "resolved" | "snoozed" | "open") => {
    try {
      if (state === "resolved") await ipc.resolveFinding(f.id);
      else if (state === "snoozed") await ipc.snoozeFinding(f.id, Math.floor(Date.now() / 1000) + 30 * 86400);
      else await ipc.reopenFinding(f.id);
      bumpData();
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const attach = async () => {
    try {
      const path = await ipc.attachScreenshot(p.id);
      if (!path) return;
      await ipc.startRun([p.id], ["ui"]);
      load();
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const doExport = async (format: "md" | "json") => {
    setExportOpen(false);
    try {
      const path = await ipc.exportReport(p.id, format);
      if (path) toast({ kind: "good", text: strings.toasts.exported(path) });
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const delta = report.previous_health != null && p.health_score != null ? p.health_score - report.previous_health : null;

  return (
    <div>
      <div style={{ marginBottom: 6 }}>
        <button className="flink" onClick={() => navigate("/projects")}>{t.back}</button>
      </div>

      {/* report header */}
      <div className="card" style={{ padding: 20, display: "flex", alignItems: "center", gap: 22, flexWrap: "wrap" }}>
        <HealthRing score={p.health_score} size={66} />
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {/* The report had no top-level heading — the project name is it. */}
            <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0, letterSpacing: "-0.01em" }}>{p.name}</h1>
            <span className="chip"><span aria-hidden>{typeIcon(p.detected_type_id)}</span> {p.type_display}</span>
            {p.health_score != null && (
              <SeverityBadge
                severity={healthBand(p.health_score) === "at-risk" ? "critical" : healthBand(p.health_score) === "fair" ? "suggested" : "good"}
                label={bandLabel(p.health_score).toLowerCase()}
              />
            )}
          </div>
          <div className="mono" style={{ fontSize: 11, color: "var(--tx3)", marginTop: 5 }}>{p.abs_path}</div>
          <div style={{ display: "flex", gap: 12, marginTop: 10, fontSize: 12, flexWrap: "wrap", alignItems: "center" }}>
            <SevCounts
              critical={p.open_critical}
              suggested={p.open_suggested}
              optional={p.open_optional}
              labels="visible"
            />
            {delta != null && (
              <button className="flink" style={{ color: delta >= 0 ? "var(--good)" : "var(--crit)" }}
                onClick={() => navigate(`/projects/${p.id}/history`)}>
                {t.sinceLast(delta)}
              </button>
            )}
            {p.detected_tech.map((c) => <span key={c} className="chip">{c}</span>)}
          </div>
        </div>
        <div style={{ display: "flex", gap: 9, position: "relative" }}>
          <button className="btn ghost" onClick={() => navigate(`/projects/${p.id}/history`)}>◷ {t.history}</button>
          <button className="btn sec" onClick={() => setExportOpen((v) => !v)} aria-expanded={exportOpen}>
            <span aria-hidden>⤓</span> {t.export}
          </button>
          {exportOpen && (
            <div className="popover" style={{ right: 0, top: "110%", width: 180, display: "grid", gap: 4 }}>
              <button className="btn ghost" onClick={() => doExport("md")}>{t.markdown}</button>
              <button className="btn ghost" onClick={() => doExport("json")}>{t.json}</button>
            </div>
          )}
          <button className="btn pri" disabled={!modelReady || run?.active} onClick={() => runAxis(null)}>↻ {t.rescan}</button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "190px 1fr", gap: 20, marginTop: 18, alignItems: "start" }}>
        {/* sticky axis sub-nav */}
        <nav style={{ position: "sticky", top: 0, display: "grid", gap: 3 }} aria-label={t.axesNav}>
          {report.axes.map((ax) => {
            const worst = ax.status === "complete" ? worstSeverity(ax.findings) : null;
            const openCount = ax.findings.filter((f) => f.user_state === "open").length;
            return (
              <button
                key={ax.axis}
                className={`axnav ${activeAxis === ax.axis ? "on" : ""}`}
                onClick={() => jump(ax.axis)}
                aria-current={activeAxis === ax.axis ? "true" : undefined}
              >
                {/* Was a dot whose color was the only signal. */}
                <SevDot severity={worst ?? "neutral"} label={worst ? t.worst(strings.severity[worst]) : t.srNotAnalyzed} />
                {strings.axes[ax.axis]}
                <span className="axn">
                  {axisInFlight === ax.axis ? <><span aria-hidden>⟳</span><span className="sr-only">{t.srAnalyzing}</span></>
                    : ax.status === "not_run" ? <><span aria-hidden>—</span><span className="sr-only">{t.srNotRun}</span></>
                    : ax.status === "failed" ? <><span aria-hidden>!</span><span className="sr-only">{t.srFailed}</span></>
                    : <>{openCount}<span className="sr-only"> {t.srOpen}</span></>}
                </span>
              </button>
            );
          })}
        </nav>

        {/* axis sections */}
        <div style={{ display: "grid", gap: 26 }}>
          {report.axes.map((ax) => (
            <section
              key={ax.axis}
              ref={(el) => { sectionRefs.current[ax.axis] = el; }}
              aria-label={strings.axes[ax.axis]}
            >
              <div className="axhead">
                <span className="axic" aria-hidden>{AXIS_ICONS[ax.axis]}</span>
                {/* h2 under the project-name h1 — h3 here skipped a level. */}
                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{strings.axes[ax.axis]}</h2>
                {ax.status === "complete" && (() => {
                  const w = worstSeverity(ax.findings);
                  return w === "clean"
                    ? <SeverityBadge severity="good" label={t.clean} />
                    : <SeverityBadge severity={w} />;
                })()}
                {ax.status === "complete" && (
                  <button className="flink" style={{ marginLeft: "auto" }} disabled={!modelReady || run?.active} onClick={() => runAxis(ax.axis)}>
                    ↻ {t.rerun}
                  </button>
                )}
              </div>
              <p style={{ color: "var(--tx3)", fontSize: 12.5, margin: "4px 0 8px" }}>{t.whatChecks[ax.axis]}</p>

              {axisInFlight === ax.axis ? (
                <div className="card" style={{ padding: 16 }}>
                  <Shimmer />
                  <div className="mono" style={{ fontSize: 11.5, color: "var(--tx2)", marginTop: 10 }}>
                    {ax.axis === "ui" ? t.analyzingImage : t.analyzingAxis(strings.axes[ax.axis])}
                  </div>
                </div>
              ) : ax.status === "not_run" ? (
                ax.axis === "ui" ? (
                  <UiEmptyState onAttach={attach} disabled={!modelReady || run?.active === true} />
                ) : (
                  <div className="card" style={{ padding: 16, display: "flex", alignItems: "center", gap: 12 }}>
                    <span style={{ fontSize: 13, color: "var(--tx2)" }}>{t.notAnalyzedAxis}</span>
                    <button className="btn sec" style={{ marginLeft: "auto" }} disabled={!modelReady || run?.active} onClick={() => runAxis(ax.axis)}>
                      ▶ {t.runAxis}
                    </button>
                  </div>
                )
              ) : ax.status === "failed" ? (
                <div className="card" style={{ padding: 16, borderColor: "var(--crit)" }}>
                  <div style={{ fontWeight: 600, color: "var(--crit)" }}>{t.axisFailed}</div>
                  <p style={{ fontSize: 12.5, color: "var(--tx2)", margin: "6px 0 10px" }}>{ax.error}</p>
                  <button className="btn sec" disabled={!modelReady || run?.active} onClick={() => runAxis(ax.axis)}>↻ {t.retryAxis}</button>
                </div>
              ) : (
                <AxisBody
                  ax={ax}
                  report={report}
                  screenshotSrc={screenshotSrc}
                  onAttach={attach}
                  onSetState={setState}
                  attachDisabled={!modelReady || run?.active === true}
                />
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

// The auto-capture line is a Post-MVP (P3) surface: the local `auto_capture`
// flag decides whether it reads as "coming soon" or as an opted-in preview.
// Capture itself is not implemented in either state.
function UiEmptyState({ onAttach, disabled }: { onAttach: () => void; disabled: boolean }) {
  const { flags } = useApp();
  return (
    <div className="card" style={{ padding: 28, textAlign: "center", borderStyle: "dashed" }}>
      <div className="eicon" style={{ margin: "0 auto" }} aria-hidden>▣</div>
      <div style={{ fontWeight: 600, marginTop: 12 }}>{t.uiEmptyTitle}</div>
      <p style={{ color: "var(--tx2)", fontSize: 13, margin: "6px auto 0", maxWidth: 380 }}>{t.uiEmptyNote}</p>
      <button className="btn pri" style={{ marginTop: 14 }} onClick={onAttach} disabled={disabled}>
        ⤢ {t.attachScreenshot}
      </button>
      <div style={{ marginTop: 14, fontSize: 11.5, color: "var(--tx3)", opacity: 0.7, display: "inline-flex", alignItems: "center", gap: 8, border: "1px solid var(--line)", borderRadius: 8, padding: "7px 12px" }}>
        <span className="mono" style={{ fontSize: 9, letterSpacing: "0.1em" }}>
          {flags.auto_capture ? t.preview : t.comingSoon}
        </span>{' '}
        {flags.auto_capture ? t.autoCapturePreview : t.autoCapture}
      </div>
    </div>
  );
}

function AxisBody({
  ax,
  report,
  screenshotSrc,
  onAttach,
  onSetState,
  attachDisabled,
}: {
  ax: AxisResult;
  report: ProjectReport;
  screenshotSrc: string | null;
  onAttach: () => void;
  onSetState: (f: Finding, s: "resolved" | "snoozed" | "open") => void;
  attachDisabled: boolean;
}) {
  const payload = (ax.payload ?? {}) as Record<string, unknown>;

  return (
    <div>
      {/* Axis 3 — deterministic current-vs-recommended rows */}
      {ax.axis === "outdated" && (
        <OutdatedTable ax={ax} report={report} />
      )}

      {/* Axis 4 — image beside structured critique */}
      {ax.axis === "ui" && (payload.needs_screenshot === true ? (
        <UiEmptyState onAttach={onAttach} disabled={attachDisabled} />
      ) : (
        <UiCritique payload={payload} screenshotSrc={screenshotSrc} onAttach={onAttach} attachDisabled={attachDisabled} />
      ))}

      {/* Axis 5 — reclaimable size summary */}
      {ax.axis === "bloat" && typeof payload.reclaimable_human === "string" && (payload.reclaimable_bytes as number) > 0 && (
        <div className="chip" style={{ marginBottom: 4 }}>
          {t.reclaimable} <span style={{ color: "var(--good)" }}>{payload.reclaimable_human as string}</span>
        </div>
      )}

      {/* finding cards */}
      {ax.findings.length === 0 && ax.axis !== "ui" && ax.axis !== "outdated" && (
        <div className="fcard" style={{ borderLeftColor: "var(--good)" }}>
          <span style={{ fontSize: 13, color: "var(--tx2)" }}>{t.noFindings} ✓</span>
        </div>
      )}
      {ax.findings.map((f) => (
        <FindingCard key={f.id} f={f} onSetState={onSetState} />
      ))}

      {/* Axis 1 — collapsed present artifacts */}
      {ax.axis === "missing" && Array.isArray(payload.present) && (payload.present as string[]).length > 0 && (
        <div style={{ fontSize: 12, color: "var(--good)", marginTop: 8 }}>
          {t.present((payload.present as string[]).length)} — {(payload.present as string[]).join(", ")}
        </div>
      )}
    </div>
  );
}

function FindingCard({ f, onSetState }: { f: Finding; onSetState: (f: Finding, s: "resolved" | "snoozed" | "open") => void }) {
  const cls = f.severity === "critical" ? "crit" : f.severity === "suggested" ? "sugg" : "opt";
  const inactive = f.user_state !== "open";
  return (
    <div className={`fcard ${cls} ${inactive ? "dim" : ""}`}>
      <div className="fctop">
        <span style={{ fontWeight: 600 }}>{f.title}</span>
        <span style={{ display: "flex", gap: 6 }}>
          {f.reopened && f.user_state === "open" && <SeverityBadge severity="critical" label={t.reopened} />}
          {f.user_state === "resolved" && <SeverityBadge severity="good" label={t.resolved} />}
          {f.user_state === "snoozed" && <SeverityBadge severity="neutral" label={t.snoozed} />}
          <SeverityBadge severity={f.severity} />
        </span>
      </div>
      <p>{f.explanation}</p>
      <p className="rec">→ {f.recommendation}</p>
      {f.file_refs.length > 0 && (
        <p className="mono" style={{ fontSize: 11, color: "var(--tx3)" }}>{f.file_refs.join(" · ")}</p>
      )}
      <div className="factions">
        {f.user_state === "open" ? (
          <>
            <button className="flink" onClick={() => onSetState(f, "resolved")}>✓ {t.markResolved}</button>
            <button className="flink" onClick={() => onSetState(f, "snoozed")}>◷ {t.snooze}</button>
          </>
        ) : (
          <button className="flink" onClick={() => onSetState(f, "open")}>↩ {t.unresolve}</button>
        )}
      </div>
    </div>
  );
}

function OutdatedTable({ ax, report }: { ax: AxisResult; report: ProjectReport }) {
  const payload = (ax.payload ?? {}) as Record<string, unknown>;
  const source = payload.source as string | undefined;
  const skipped = payload.skipped === true;
  const checks = report.dependency_checks;

  if (skipped) {
    return (
      <div className="fcard" style={{ borderLeftColor: "var(--opt)" }}>
        <span style={{ fontSize: 13, color: "var(--tx2)" }}>
          {t.noManifest}
        </span>
      </div>
    );
  }

  const offline = source === "offline";
  const allCurrent = !offline && checks.length > 0 && checks.every((c) => c.gap === "current" || c.gap == null);

  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ fontSize: 11.5, color: "var(--tx3)", margin: "4px 0 10px", display: "flex", alignItems: "center", gap: 7 }}>
        <span style={{ width: 6, height: 6, borderRadius: "50%", background: offline ? "var(--tx3)" : "var(--sugg)" }} aria-hidden />
        {offline ? t.offlineNote : t.registryNote}
        {offline && <span className="chip">{t.retryOnline}</span>}
      </div>
      {allCurrent && (
        <div className="fcard" style={{ borderLeftColor: "var(--good)" }}>
          <span style={{ fontSize: 13, color: "var(--good)", fontWeight: 600 }}>{t.allCurrent}</span>
          <p style={{ margin: "4px 0 0" }}>
            {t.depsChecked(checks.length, relativeTime(checks[0]?.checked_at))}
          </p>
        </div>
      )}
      {checks.length > 0 && !allCurrent && (
        <div className="card" style={{ overflow: "hidden" }}>
          <div style={{ overflowX: "auto" }}>
            <table className="dt">
              <thead>
                <tr><th>{t.thDependency}</th><th>{t.thInstalled}</th><th>{t.thLatest}</th><th>{t.thGap}</th><th>{t.thSeverity}</th></tr>
              </thead>
              <tbody>
                {checks.map((c) => (
                  <tr key={`${c.ecosystem}:${c.name}`} style={{ cursor: "default" }}>
                    <td className="mono" style={{ color: "var(--tx)" }}>{c.name} <span style={{ color: "var(--tx3)", fontSize: 10 }}>{c.ecosystem}</span></td>
                    <td className="mono">{c.installed_version}</td>
                    <td className="mono" style={{ color: c.latest_version ? "var(--good)" : "var(--tx3)" }}>
                      {c.latest_version ?? "—"}
                    </td>
                    <td>
                      {c.gap && c.gap !== "current" ? (
                        <span className="chip" style={{ color: c.gap === "major" ? "var(--crit)" : undefined }}>
                          {t.gaps[c.gap] ?? c.gap}{c.gap_count > 1 ? ` ×${c.gap_count}` : ""}
                        </span>
                      ) : c.gap === "current" ? <span className="chip" style={{ color: "var(--good)" }}>{t.current}</span> : <span className="mono" style={{ color: "var(--tx3)" }}>—</span>}
                    </td>
                    <td>{c.severity ? <SeverityBadge severity={c.severity} /> : <span className="mono" style={{ color: "var(--tx3)" }}>—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function UiCritique({
  payload,
  screenshotSrc,
  onAttach,
  attachDisabled,
}: {
  payload: Record<string, unknown>;
  screenshotSrc: string | null;
  onAttach: () => void;
  attachDisabled: boolean;
}) {
  const verdict = payload.verdict as string | undefined;
  const summary = payload.summary as string | undefined;
  const aspects = (payload.aspects ?? []) as Array<{ aspect: string; note: string; severity: string }>;
  if (!verdict && !screenshotSrc) return null;
  return (
    <div className="card" style={{ padding: 16, marginBottom: 10, display: "flex", gap: 16, flexWrap: "wrap" }}>
      {screenshotSrc && (
        <img
          src={screenshotSrc}
          alt={t.screenshotAlt}
          style={{ width: 220, maxHeight: 160, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }}
        />
      )}
      <div style={{ flex: 1, minWidth: 220 }}>
        {verdict && (
          <SeverityBadge
            severity={verdict === "dated" ? "critical" : verdict === "acceptable" ? "suggested" : "good"}
            label={t.verdicts[verdict] ?? verdict}
          />
        )}
        {summary && <p style={{ fontSize: 13, color: "var(--tx2)", margin: "8px 0" }}>{summary}</p>}
        <div style={{ display: "grid", gap: 4 }}>
          {aspects.map((a) => (
            <div key={a.aspect} style={{ fontSize: 12.5, display: "flex", gap: 8 }}>
              <span className="mono" style={{ color: "var(--tx3)", width: 84, flex: "none", textTransform: "uppercase", fontSize: 10, paddingTop: 2 }}>{t.aspects[a.aspect] ?? a.aspect}</span>
              <span style={{ color: "var(--tx2)" }}>{a.note}</span>
            </div>
          ))}
        </div>
        <button className="flink" style={{ marginTop: 10 }} onClick={onAttach} disabled={attachDisabled}>
          ⤢ {t.replaceScreenshot}
        </button>
      </div>
    </div>
  );
}
