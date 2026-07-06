// Portfolio / Batch Report (spec §5.5, design §08): summary band, project ×
// axis heatmap, ranked cross-project priority list.

import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EmptyState, SeverityBadge } from "../components/ui";
import { en } from "../i18n/en";
import { healthColor, relativeTime } from "../lib/format";
import { ipc } from "../lib/ipc";
import { AXES, AXIS_LABELS, type Axis, type PortfolioReport, type PriorityItem } from "../lib/types";
import { useApp } from "../state/AppContext";

const t = en.portfolio;

const AXIS_SHORT: Record<Axis, string> = {
  missing: "MISSING",
  feature: "FEATURE",
  outdated: "TECH",
  ui: "UI",
  bloat: "BLOAT",
};

function cellStyle(state: string): { className: string; style: React.CSSProperties } {
  switch (state) {
    case "critical": return { className: "hc", style: { background: "var(--crit)" } };
    case "suggested": return { className: "hc", style: { background: "var(--sugg)" } };
    case "optional": return { className: "hc", style: { background: "var(--opt-wash)", color: "var(--opt)" } };
    case "clean": return { className: "hc clean", style: {} };
    case "error": return { className: "hc error", style: {} };
    default: return { className: "hc not-run", style: {} };
  }
}

export function Portfolio() {
  const { openPicker, dataVersion, run, toast } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<PortfolioReport | null>(null);
  const [axisFilter, setAxisFilter] = useState<Axis | null>(null);
  const [sortMode, setSortMode] = useState<"worst" | "name" | "score">("worst");
  const [checked, setChecked] = useState<number[]>([]);

  const load = useCallback(() => {
    ipc.getPortfolio().then(setData).catch(() => setData(null));
  }, []);
  useEffect(load, [load, dataVersion, run?.done_projects]);

  if (!data) return null;

  if (data.analyzed === 0) {
    return (
      <div className="card">
        <EmptyState
          icon="▤"
          title={t.emptyTitle}
          note={t.emptyNote}
          action={<button className="btn pri" onClick={() => openPicker({})}>▶ {t.runAudit}</button>}
        />
      </div>
    );
  }

  const rows = [...data.heatmap];
  if (sortMode === "name") rows.sort((a, b) => a.project_name.localeCompare(b.project_name));
  else if (sortMode === "score") rows.sort((a, b) => (b.health_score ?? -1) - (a.health_score ?? -1));
  // "worst" = server order (worst-first)

  const priority = data.priority.filter((item) => !axisFilter || item.axis === axisFilter);
  const scanning = run?.active === true;

  const columnTotals = AXES.map((axis) =>
    data.heatmap.reduce((acc, r) => acc + (r.cells.find((c) => c.axis === axis)?.count ?? 0), 0),
  );

  const resolveItem = async (item: PriorityItem) => {
    try {
      await ipc.resolveFinding(item.finding_id);
      setChecked((prev) => [...prev, item.finding_id]);
      load();
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const exportList = async () => {
    try {
      const path = await ipc.exportPriorityList("md");
      if (path) toast({ kind: "good", text: en.toasts.exported(path) });
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  return (
    <div>
      <div className="screen-h">
        <div>
          <h1>{t.title}</h1>
          <div className="sub">
            {data.scope_note || "Portfolio audit"} · {relativeTime(data.last_run_at)}
            {scanning && <span className="chip" style={{ marginLeft: 8, color: "var(--accent)" }}>{t.partial}</span>}
          </div>
        </div>
        <button className="btn sec" onClick={exportList}>⤓ {t.exportList}</button>
      </div>

      <div className="statgrid">
        <div className="statcard">
          <div className="lab">{t.analyzed}</div>
          <div className="val">{data.analyzed} / {data.total}</div>
        </div>
        <div className="statcard">
          <div className="lab">{t.avgHealth}</div>
          <div className="val" style={{ color: healthColor(data.avg_health) }}>{data.avg_health ?? "—"}</div>
        </div>
        <div className="statcard">
          <div className="lab">{t.totalCriticals}</div>
          <div className="val" style={{ color: data.total_criticals > 0 ? "var(--crit)" : "var(--good)" }}>{data.total_criticals}</div>
        </div>
        <div className="statcard">
          <div className="lab">{t.mostCommon}</div>
          {data.most_common ? (
            <>
              <div style={{ fontSize: 15, fontWeight: 600, marginTop: 6 }}>{data.most_common.title}</div>
              <div className="note">{t.inProjects(data.most_common.count)}</div>
            </>
          ) : (
            <div className="val" style={{ fontSize: 18 }}>—</div>
          )}
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "22px 0 12px", flexWrap: "wrap", gap: 8 }}>
        <div className="lab">{t.heatmap}</div>
        <span style={{ fontSize: 12, color: "var(--tx3)" }}>
          <select className="tinput" style={{ width: "auto", height: 26, display: "inline-block" }} value={sortMode} onChange={(e) => setSortMode(e.target.value as typeof sortMode)} aria-label="Heatmap sort">
            <option value="worst">Worst-first</option>
            <option value="name">By name</option>
            <option value="score">By score</option>
          </select>
          {" · "}{t.heatmapHint}
        </span>
      </div>
      <div className="card" style={{ padding: 16, overflowX: "auto" }}>
        <div style={{ display: "grid", gridTemplateColumns: "150px repeat(5, 1fr) 60px", gap: 6, alignItems: "center", minWidth: 620 }}>
          <div />
          {AXES.map((axis) => (
            <button
              key={axis}
              className="hcol"
              style={{ background: "none", border: "none", cursor: "pointer", color: axisFilter === axis ? "var(--accent)" : undefined }}
              onClick={() => setAxisFilter((prev) => (prev === axis ? null : axis))}
              title={`Filter priority list to ${AXIS_LABELS[axis]}`}
            >
              {AXIS_SHORT[axis]}
            </button>
          ))}
          <div className="hcol">SCORE</div>
          {rows.map((row) => (
            <FragmentRow key={row.project_id}>
              <div className="hrow" onClick={() => navigate(`/projects/${row.project_id}`)} title={row.project_name}>
                {row.project_name}
              </div>
              {row.cells.map((cell) => {
                const { className, style } = cellStyle(cell.state);
                return (
                  <button
                    key={cell.axis}
                    className={className}
                    style={style}
                    title={`${AXIS_LABELS[cell.axis]} · ${cell.state === "not_run" ? t.legend.notRun : `${cell.count} open`}`}
                    onClick={() => navigate(`/projects/${row.project_id}?axis=${cell.axis}`)}
                  >
                    {cell.count > 0 && (cell.state === "critical" || cell.state === "suggested") ? cell.count : ""}
                  </button>
                );
              })}
              <span className="mono" style={{ color: healthColor(row.health_score), textAlign: "center", fontSize: 12 }}>
                {row.health_score ?? "—"}
              </span>
            </FragmentRow>
          ))}
          {/* column totals */}
          <div className="hrow" style={{ color: "var(--tx3)", cursor: "default" }}>open findings</div>
          {columnTotals.map((n, i) => (
            <div key={AXES[i]} className="mono" style={{ textAlign: "center", fontSize: 11, color: n > 0 ? "var(--tx2)" : "var(--tx3)" }}>{n}</div>
          ))}
          <div />
        </div>
        <div style={{ display: "flex", gap: 14, marginTop: 14, fontSize: 11, color: "var(--tx2)", flexWrap: "wrap" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span className="hc" style={{ width: 14, height: 14, background: "var(--crit)" }} />{t.legend.critical}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span className="hc" style={{ width: 14, height: 14, background: "var(--sugg)" }} />{t.legend.suggested}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span className="hc" style={{ width: 14, height: 14, background: "var(--opt-wash)" }} />{t.legend.optional}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span className="hc clean" style={{ width: 14, height: 14 }} />{t.legend.clean}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span className="hc not-run" style={{ width: 14, height: 14 }} />{t.legend.notRun}</span>
        </div>
      </div>

      <div className="lab" style={{ margin: "22px 0 12px" }}>
        {t.priority}
        {axisFilter && (
          <button className="chip" style={{ marginLeft: 8 }} onClick={() => setAxisFilter(null)}>
            {AXIS_LABELS[axisFilter]} ✕
          </button>
        )}
      </div>
      <div className="card" style={{ overflow: "hidden" }}>
        {priority.length === 0 && (
          <div style={{ padding: 16, fontSize: 13, color: "var(--tx3)" }}>Nothing open{axisFilter ? ` on ${AXIS_LABELS[axisFilter]}` : ""}. ✓</div>
        )}
        {priority.slice(0, 50).map((item) => (
          <div key={item.finding_id} className="prow">
            <span className="rank">{item.rank}</span>
            <input
              type="checkbox"
              aria-label={`Mark resolved: ${item.title}`}
              checked={checked.includes(item.finding_id)}
              onChange={() => resolveItem(item)}
            />
            <SeverityBadge severity={item.severity} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.title}</div>
              <div style={{ fontSize: 11.5, color: "var(--tx3)" }}>
                {item.occurrences > 1 ? `recurring in ${item.occurrences} projects · ` : ""}{item.project_name}
              </div>
            </div>
            <span className="chip">{item.axis}</span>
            <button className="flink" style={{ color: "var(--accent)" }} onClick={() => navigate(`/projects/${item.project_id}?axis=${item.axis}`)}>
              Fix ▸
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function FragmentRow({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
