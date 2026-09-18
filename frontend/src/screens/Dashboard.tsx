// Dashboard / Home (spec §5.2, design §05): portfolio pulse + one-click entry
// into any run mode.

import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EmptyState, SeverityBadge, SevCounts } from "../components/ui";
import { en } from "../i18n/en";
import { bandLabel, relativeTime, healthColor, typeIcon } from "../lib/format";
import { ipc } from "../lib/ipc";
import type { DashboardData } from "../lib/types";
import { useApp } from "../state/AppContext";

const t = en.dashboard;

export function Dashboard() {
  const { openPicker, model, run, dataVersion, webPreview } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);

  const load = useCallback(() => {
    ipc.getDashboard().then(setData).catch(() => setData(null));
  }, []);

  useEffect(load, [load, dataVersion, run?.done_projects]);

  if (!data) {
    return (
      <EmptyState
        heading="h1"
        icon="▦"
        title={webPreview ? "Web preview" : "Loading…"}
        note={webPreview ? en.onboarding.webPreview : undefined}
      />
    );
  }

  const modelReady = model?.state === "ready";
  const scanning = run?.active === true;
  const never = data.analyzed_count === 0;

  return (
    <div>
      {data.root && !data.root.reachable && (
        <div className="banner" role="alert">
          {t.rootMissing(data.root.abs_path)}
          <button className="btn sec" style={{ marginLeft: "auto" }} onClick={() => navigate("/settings")}>
            {t.relink}
          </button>
        </div>
      )}
      {!modelReady && (
        <div className="banner warn" role="alert">
          {t.modelNotReady}
          <button className="btn sec" style={{ marginLeft: "auto" }} onClick={() => navigate("/settings")}>
            {t.toSettings}
          </button>
        </div>
      )}
      <div className="screen-h">
        <div>
          <h1>{t.title}</h1>
          <div className="sub">
            <span className="mono">{data.root?.abs_path ?? "no folder"}</span>
            {" · "}Last full scan {relativeTime(data.last_full_scan_at)} · {data.projects.length} projects
          </div>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn sec" disabled={!modelReady || scanning} onClick={() => openPicker({})}>
            ↻ {t.rescanAll}
          </button>
          <button className="btn pri" disabled={!modelReady || scanning} onClick={() => openPicker()}>
            ▶ {t.run}
          </button>
        </div>
      </div>

      {never ? (
        <div className="card">
          <EmptyState
            icon="◎"
            title={t.emptyTitle(data.projects.length)}
            note={t.emptyNote}
            action={
              <button className="btn pri pulse" disabled={!modelReady || scanning} onClick={() => openPicker()}>
                ▶ {t.runFirst}
              </button>
            }
          />
        </div>
      ) : (
        <>
          <div className="statgrid">
            <div className="statcard">
              <div className="lab">{t.stats.projects}</div>
              <div className="val">{data.projects.length}</div>
              <div className="note">across 1 root folder</div>
            </div>
            <div className="statcard">
              <div className="lab">{t.stats.avgHealth}</div>
              <div className="val" style={{ color: healthColor(data.avg_health) }}>{data.avg_health ?? "—"}</div>
              <div className="note" style={{ color: (data.avg_health_delta ?? 0) >= 0 ? "var(--good)" : "var(--crit)" }}>
                {data.avg_health_delta != null
                  ? `${data.avg_health_delta >= 0 ? "▲ +" : "▼ "}${data.avg_health_delta} since last scan`
                  : " "}
              </div>
            </div>
            <div className="statcard">
              <div className="lab">{t.stats.openCriticals}</div>
              <div className="val" style={{ color: data.open_criticals > 0 ? "var(--crit)" : "var(--good)" }}>
                {data.open_criticals}
              </div>
              <div className="note">in {data.criticals_projects} projects</div>
            </div>
            <div className="statcard">
              <div className="lab">{t.stats.resolved7d}</div>
              <div className="val" style={{ color: "var(--good)" }}>+{data.resolved_7d}</div>
              <div className="note">findings closed</div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 16, marginTop: 16 }}>
            <div className="card" style={{ padding: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <div className="lab">{t.needsAttention}</div>
                <span style={{ fontSize: 12, color: "var(--tx3)" }}>{t.needsAttentionSub}</span>
              </div>
              {data.needs_attention.length === 0 && (
                <div style={{ fontSize: 12.5, color: "var(--tx3)", padding: "8px 0" }}>Nothing critical open. Nice.</div>
              )}
              {data.needs_attention.map((item) => (
                <button
                  key={item.finding_id}
                  className="attn"
                  onClick={() => navigate(`/projects/${item.project_id}?axis=${item.axis}`)}
                >
                  <SeverityBadge severity={item.severity} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontWeight: 600, display: "block" }}>{item.project_name}</span>
                    <span style={{ fontSize: 12, color: "var(--tx2)", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {item.title}
                    </span>
                  </span>
                  <span className="chip">{item.axis}</span>
                  <span style={{ color: "var(--tx3)" }}>{t.fix}</span>
                </button>
              ))}
            </div>
            <div className="card" style={{ padding: 18 }}>
              <div className="lab" style={{ marginBottom: 12 }}>{t.quickRun}</div>
              <button className="qtile" onClick={() => openPicker({})}>
                <span>
                  <span style={{ fontWeight: 600, display: "block" }}>{t.quickTiles.full.title}</span>
                  <span style={{ fontSize: 12, color: "var(--tx2)" }}>{t.quickTiles.full.sub}</span>
                </span>
                <span style={{ color: "var(--accent)" }}>▶</span>
              </button>
              <button className="qtile" onClick={() => openPicker({ axis: "outdated" })}>
                <span>
                  <span style={{ fontWeight: 600, display: "block" }}>{t.quickTiles.outdated.title}</span>
                  <span style={{ fontSize: 12, color: "var(--tx2)" }}>{t.quickTiles.outdated.sub}</span>
                </span>
                <span style={{ color: "var(--accent)" }}>▶</span>
              </button>
              <button className="qtile" onClick={() => openPicker({ projectIds: [] , axis: null})}>
                <span>
                  <span style={{ fontWeight: 600, display: "block" }}>{t.quickTiles.one.title}</span>
                  <span style={{ fontSize: 12, color: "var(--tx2)" }}>{t.quickTiles.one.sub}</span>
                </span>
                <span style={{ color: "var(--accent)" }}>▶</span>
              </button>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "22px 0 12px" }}>
            <div className="lab">{t.overview}</div>
            <button className="flink" style={{ color: "var(--accent)", fontSize: 12 }} onClick={() => navigate("/projects")}>
              {t.viewAll(data.projects.length)}
            </button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 14 }}>
            {/* A real <button>, not role="button" + tabIndex: Space activates
                it too, and nothing interactive nests inside. */}
            {data.projects.slice(0, 8).map((p) => (
              <button key={p.id} type="button" className="pcard" onClick={() => navigate(`/projects/${p.id}`)}>
                <div className="pctop">
                  <span className="ptype"><span aria-hidden>{typeIcon(p.detected_type_id)}</span> {p.type_display}</span>
                  <span className="hs" style={{ color: healthColor(p.health_score) }}>
                    {p.status === "analyzing" ? "…" : p.health_score ?? "—"}
                    <span className="sr-only"> {p.status === "analyzing" ? "analyzing" : bandLabel(p.health_score)}</span>
                  </span>
                </div>
                <div className="pcname">{p.name}</div>
                <SevCounts
                  critical={p.open_critical}
                  suggested={p.open_suggested}
                  optional={p.open_optional}
                  style={{ marginTop: 8, fontSize: 11 }}
                />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
