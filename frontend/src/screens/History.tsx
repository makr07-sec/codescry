// Scan History (spec §5.9, design §12): health-score chart over scans, run
// timeline, two-scan diff → resolved / new / persisting change log.

import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { EmptyState, SeverityBadge, SevCounts } from "../components/ui";
import { en } from "../i18n/en";
import { bandLabel, healthColor, relativeTime } from "../lib/format";
import { ipc } from "../lib/ipc";
import type { ScanDiff, ScanRow } from "../lib/types";
import { useApp } from "../state/AppContext";

const t = en.history;

export function History() {
  const { id } = useParams();
  const projectId = Number(id);
  const navigate = useNavigate();
  const { dataVersion, toast, model, run } = useApp();
  const [scans, setScans] = useState<ScanRow[] | null>(null);
  const [projectName, setProjectName] = useState("");
  const [diffPair, setDiffPair] = useState<[number, number] | null>(null);
  const [diff, setDiff] = useState<ScanDiff | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    ipc.getHistory(projectId)
      .then((rows) => {
        setScans(rows);
        if (rows.length >= 2) setDiffPair([rows[1].id, rows[0].id]); // default: since last scan
      })
      .catch((e) => setError(String(e)));
    ipc.getReport(projectId).then((r) => setProjectName(r.project.name)).catch(() => {});
  }, [projectId]);
  useEffect(load, [load, dataVersion]);

  useEffect(() => {
    if (!diffPair) return;
    ipc.diffScans(projectId, diffPair[0], diffPair[1]).then(setDiff).catch((e) => setError(String(e)));
  }, [projectId, diffPair]);

  if (error) {
    return (
      <EmptyState
        heading="h1"
        icon="✕"
        title="Couldn't read history for this project"
        note={error}
        action={<button className="btn sec" onClick={() => { setError(null); load(); }}>Rebuild</button>}
      />
    );
  }
  if (!scans) return null;

  const chart = [...scans].reverse(); // oldest → newest

  const rescan = async () => {
    try {
      await ipc.startRun([projectId], []);
      navigate("/run");
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const exportHistory = async () => {
    try {
      const path = await ipc.exportReport(projectId, "json");
      if (path) toast({ kind: "good", text: en.toasts.exported(path) });
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  return (
    <div>
      <div style={{ marginBottom: 6 }}>
        <button className="flink" onClick={() => navigate(`/projects/${projectId}`)}>◂ {projectName || "Report"}</button>
      </div>
      <div className="screen-h">
        <div>
          <h1>{t.title}</h1>
          <div className="sub">{projectName} · {scans.length} scan{scans.length === 1 ? "" : "s"} · health over time</div>
        </div>
        <button className="btn sec" onClick={exportHistory}>⤓ {t.export}</button>
      </div>

      {scans.length < 2 ? (
        <div className="card">
          <EmptyState
            icon="◷"
            title={t.needTwoTitle}
            note={t.needTwoNote}
            action={
              <button className="btn pri" disabled={model?.state !== "ready" || run?.active} onClick={rescan}>
                ↻ {t.rescan}
              </button>
            }
          />
          {scans.length === 1 && (
            <div style={{ padding: "0 24px 24px" }}>
              <TimelineRow scan={scans[0]} selected={false} onSelect={() => {}} />
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="card" style={{ padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
              <div className="lab">{t.healthScore}</div>
              <span style={{ fontSize: 12, color: "var(--tx3)" }}>
                {t.diffWith}:{" "}
                <select
                  className="tinput"
                  style={{ width: "auto", height: 26, display: "inline-block" }}
                  aria-label="Diff selection"
                  value={diffPair ? `${diffPair[0]}:${diffPair[1]}` : ""}
                  onChange={(e) => {
                    const [a, b] = e.target.value.split(":").map(Number);
                    setDiffPair([a, b]);
                  }}
                >
                  {scans.slice(1).map((older) => (
                    <option key={older.id} value={`${older.id}:${scans[0].id}`}>
                      {older.id === scans[1].id ? t.sinceLast : `vs ${relativeTime(older.finished_at)}`}
                    </option>
                  ))}
                </select>
              </span>
            </div>
            {/* score bars, oldest → newest */}
            <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 130 }}>
              {chart.map((s) => {
                const score = s.health_score_at_scan ?? 0;
                const color = healthColor(s.health_score_at_scan);
                return (
                  <div
                    key={s.id}
                    style={{
                      flex: 1, minWidth: 0, height: `${Math.max(4, score)}%`, position: "relative",
                      borderRadius: "4px 4px 0 0",
                      background: `linear-gradient(180deg, ${color}, transparent 160%)`,
                      display: "flex", justifyContent: "center",
                    }}
                    title={`${relativeTime(s.finished_at)} · ${score}`}
                  >
                    <span className="mono" style={{ position: "absolute", top: -18, fontSize: 10, color }}>{score}</span>
                  </div>
                );
              })}
            </div>
            <div className="mono" style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--tx3)", marginTop: 8 }}>
              {chart.map((s) => <span key={s.id}>{relativeTime(s.finished_at)}</span>)}
            </div>
            {/* severity-count bands — glyph per level, not three plain
                numbers told apart by their color */}
            <div style={{ display: "flex", gap: 3, marginTop: 10 }}>
              {chart.map((s) => (
                <div key={s.id} style={{ flex: 1, display: "flex", justifyContent: "center" }}>
                  <SevCounts
                    critical={s.critical}
                    suggested={s.suggested}
                    optional={s.optional}
                    style={{ fontSize: 9.5, gap: 5 }}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="lab" style={{ margin: "22px 0 12px" }}>Run timeline</div>
          <div className="card" style={{ overflow: "hidden" }}>
            {scans.map((s) => (
              <TimelineRow
                key={s.id}
                scan={s}
                selected={diffPair?.[0] === s.id}
                onSelect={() => s.id !== scans[0].id && setDiffPair([s.id, scans[0].id])}
              />
            ))}
          </div>

          {diff && (
            <>
              <div className="lab" style={{ margin: "22px 0 12px" }}>
                {t.changeLog} · {diffPair?.[0] === scans[1]?.id ? t.sinceLast : "selected diff"}
              </div>
              <div className="card" style={{ overflow: "hidden" }}>
                {diff.resolved.length + diff.new_items.length + diff.persisting.length === 0 && (
                  <div style={{ padding: 16, fontSize: 13, color: "var(--tx3)" }}>No changes between these scans.</div>
                )}
                {diff.resolved.map((d) => (
                  <div key={`r-${d.fingerprint}`} className="prow">
                    <SeverityBadge severity="good" label={t.resolvedTag} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600 }}>{d.title}</div>
                      <div style={{ fontSize: 11.5, color: "var(--tx3)" }}>{d.axis}</div>
                    </div>
                  </div>
                ))}
                {diff.new_items.map((d) => (
                  <div key={`n-${d.fingerprint}`} className="prow">
                    <SeverityBadge severity="critical" label={t.newTag} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600 }}>{d.title}</div>
                      <div style={{ fontSize: 11.5, color: "var(--tx3)" }}>{d.axis} · appeared this scan</div>
                    </div>
                  </div>
                ))}
                {diff.persisting.map((d) => (
                  <div key={`p-${d.fingerprint}`} className="prow">
                    <SeverityBadge severity={d.severity === "critical" ? "critical" : "neutral"} label={t.persistingTag} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600 }}>{d.title}</div>
                      <div style={{ fontSize: 11.5, color: d.severity === "critical" && d.open_scans >= 3 ? "var(--crit)" : "var(--tx3)" }}>
                        {d.axis} · {t.openScans(d.open_scans)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

function TimelineRow({ scan, selected, onSelect }: { scan: ScanRow; selected: boolean; onSelect: () => void }) {
  return (
    // A real <button> rather than role="button" + tabIndex: Space activates it
    // too, and aria-pressed states which scan the diff is anchored on.
    <button
      type="button"
      className="prow"
      style={{ cursor: "pointer", background: selected ? "var(--accent-wash)" : undefined }}
      onClick={onSelect}
      aria-pressed={selected}
    >
      <span className="mono" style={{ color: "var(--tx3)", fontSize: 11, width: 64 }}>{relativeTime(scan.finished_at)}</span>
      <span style={{ flex: 1, fontSize: 12.5, color: "var(--tx2)", textAlign: "left" }}>{scan.run_mode_label || scan.scope}</span>
      <span className="chip">{scan.status}</span>
      <span className="mono" style={{ fontSize: 12, color: healthColor(scan.health_score_at_scan) }}>
        {scan.health_score_at_scan ?? "—"}
        <span className="sr-only"> {bandLabel(scan.health_score_at_scan)}</span>
      </span>
    </button>
  );
}
