// Project list / grid (spec §5.3, design §06): sortable, filterable inventory
// with multi-select → pre-scoped batch runs.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { EmptyState, HealthBar, SeverityBadge } from "../components/ui";
import { en } from "../i18n/en";
import { healthBand, healthColor, relativeTime, typeIcon } from "../lib/format";
import { ipc } from "../lib/ipc";
import type { Project } from "../lib/types";
import { useApp } from "../state/AppContext";

const t = en.projects;

type SortKey = "severity" | "name" | "health" | "recency";

function severityWeight(p: Project): number {
  return p.open_critical * 15 + p.open_suggested * 5 + p.open_optional;
}

export function Projects() {
  const { openPicker, dataVersion, run } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [projects, setProjects] = useState<Project[]>([]);
  const [view, setView] = useState<"table" | "grid">("table");
  const [sort, setSort] = useState<SortKey>("severity");
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [bandFilter, setBandFilter] = useState<string | null>(null);
  const [critOnly, setCritOnly] = useState(false);
  const [techFilter, setTechFilter] = useState<string | null>(null);
  const [selected, setSelected] = useState<number[]>([]);

  const query = params.get("q") ?? "";

  const load = useCallback(() => {
    ipc.getProjects().then(setProjects).catch(() => setProjects([]));
  }, []);
  useEffect(load, [load, dataVersion, run?.done_projects]);

  const types = useMemo(() => [...new Set(projects.map((p) => p.detected_type_id))], [projects]);

  const filtered = useMemo(() => {
    let list = projects.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));
    if (typeFilter) list = list.filter((p) => p.detected_type_id === typeFilter);
    if (bandFilter) list = list.filter((p) => healthBand(p.health_score) === bandFilter);
    if (critOnly) list = list.filter((p) => p.open_critical > 0);
    if (techFilter) list = list.filter((p) => p.detected_tech.some((c) => c.startsWith(techFilter)));
    const sorted = [...list];
    switch (sort) {
      case "severity":
        sorted.sort((a, b) => severityWeight(b) - severityWeight(a));
        break;
      case "name":
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case "health":
        sorted.sort((a, b) => (a.health_score ?? 101) - (b.health_score ?? 101));
        break;
      case "recency":
        sorted.sort((a, b) => (b.last_analyzed_at ?? 0) - (a.last_analyzed_at ?? 0));
        break;
    }
    return sorted;
  }, [projects, query, typeFilter, bandFilter, critOnly, techFilter, sort]);

  const activeFilters: Array<[string, () => void]> = [];
  if (query) activeFilters.push([`“${query}”`, () => setParams({})]);
  if (typeFilter) activeFilters.push([typeFilter, () => setTypeFilter(null)]);
  if (bandFilter) activeFilters.push([bandFilter, () => setBandFilter(null)]);
  if (techFilter) activeFilters.push([techFilter, () => setTechFilter(null)]);

  const toggleSelect = (id: number) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  if (projects.length === 0) {
    return (
      <div className="card">
        <EmptyState
          icon="◫"
          title={t.emptyTitle}
          note={t.emptyNote}
          action={<button className="btn sec" onClick={() => navigate("/settings")}>{t.changeFolder}</button>}
        />
      </div>
    );
  }

  return (
    <div>
      <div className="screen-h">
        <div>
          <h1>{t.title}</h1>
          <div className="sub">{projects.length} detected · sorted by {sort}</div>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <div className="seg" role="radiogroup" aria-label="View">
            <button className={view === "table" ? "on" : ""} onClick={() => setView("table")} aria-label="Table view">▤</button>
            <button className={view === "grid" ? "on" : ""} onClick={() => setView("grid")} aria-label="Grid view">▦</button>
          </div>
          <button className="btn pri" onClick={() => openPicker()}>▶ Run</button>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10, alignItems: "center" }}>
        <input
          className="tinput"
          style={{ width: 220 }}
          placeholder={t.filterPlaceholder}
          value={query}
          onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {})}
        />
        <select className="tinput" style={{ width: "auto" }} value={typeFilter ?? ""} onChange={(e) => setTypeFilter(e.target.value || null)} aria-label="Type filter">
          <option value="">Type: all</option>
          {types.map((ty) => <option key={ty} value={ty}>{ty}</option>)}
        </select>
        <select className="tinput" style={{ width: "auto" }} value={bandFilter ?? ""} onChange={(e) => setBandFilter(e.target.value || null)} aria-label="Score band filter">
          <option value="">Score band: all</option>
          <option value="at-risk">At risk (0–49)</option>
          <option value="fair">Fair (50–79)</option>
          <option value="healthy">Healthy (80–100)</option>
        </select>
        <button className={`fchip ${critOnly ? "on crit" : ""}`} onClick={() => setCritOnly((v) => !v)}>
          ● {t.hasCritical}
        </button>
        <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--tx3)" }}>
          Sort:{" "}
          <select className="tinput" style={{ width: "auto", display: "inline-block", height: 26 }} value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Sort">
            <option value="severity">Severity</option>
            <option value="health">Score</option>
            <option value="name">Name</option>
            <option value="recency">Recency</option>
          </select>
        </span>
      </div>

      {activeFilters.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          {activeFilters.map(([label, clear]) => (
            <button key={label} className="chip" onClick={clear}>{label} ✕</button>
          ))}
          <button className="flink" onClick={() => { setParams({}); setTypeFilter(null); setBandFilter(null); setCritOnly(false); setTechFilter(null); }}>
            {t.clearFilters}
          </button>
        </div>
      )}

      {selected.length > 0 && (
        <div className="banner warn" style={{ background: "var(--accent-wash)", borderColor: "var(--accent)" }}>
          <span>{selected.length} selected</span>
          <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button className="btn sec" onClick={() => openPicker({ projectIds: selected })}>
              {t.scanSelected(selected.length)}
            </button>
            <button className="btn ghost" onClick={() => setSelected([])}>Clear</button>
          </span>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="card"><EmptyState icon="⌕" title={t.filteredEmpty} action={<button className="btn sec" onClick={() => { setParams({}); setTypeFilter(null); setBandFilter(null); setCritOnly(false); setTechFilter(null); }}>{t.clearFilters}</button>} /></div>
      ) : view === "table" ? (
        <div className="card" style={{ overflow: "hidden" }}>
          <div style={{ overflowX: "auto" }}>
            <table className="dt">
              <thead>
                <tr>
                  <th style={{ width: 30 }} aria-label="Select" />
                  <th style={{ width: 12 }} aria-label="Severity" />
                  <th onClick={() => setSort("name")}>Project</th>
                  <th>Type</th>
                  <th>Tech</th>
                  <th onClick={() => setSort("health")}>Health</th>
                  <th onClick={() => setSort("severity")}>Findings</th>
                  <th onClick={() => setSort("recency")}>Last analyzed</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const worst = p.open_critical > 0 ? "var(--crit)" : p.open_suggested > 0 ? "var(--sugg)" : p.open_optional > 0 ? "var(--opt)" : p.status === "analyzed" ? "var(--good)" : "var(--line)";
                  const unreadable = p.status === "unreadable";
                  return (
                    <tr key={p.id} onClick={() => !unreadable && navigate(`/projects/${p.id}`)}>
                      <td onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={selected.includes(p.id)} onChange={() => toggleSelect(p.id)} aria-label={`Select ${p.name}`} disabled={unreadable} />
                      </td>
                      <td><span className="edge" style={{ background: worst }} /></td>
                      <td style={{ color: "var(--tx)", fontWeight: 600 }}>
                        {p.name}
                        {p.status === "analyzing" && <span className="chip" style={{ marginLeft: 8, color: "var(--accent)" }}>analyzing…</span>}
                        {unreadable && <SeverityBadge severity="critical" label={t.unreadable} />}
                      </td>
                      <td><span className="chip">{typeIcon(p.detected_type_id)} {p.type_display}</span></td>
                      <td>
                        {p.detected_tech.slice(0, 3).map((c) => (
                          <button key={c} className="chip" style={{ marginRight: 4 }} onClick={(e) => { e.stopPropagation(); setTechFilter(c.split(" ")[0]); }}>
                            {c}
                          </button>
                        ))}
                        {p.detected_tech.length > 3 && <span className="chip">+{p.detected_tech.length - 3}</span>}
                      </td>
                      <td>
                        {p.status === "analyzed" ? <HealthBar score={p.health_score} /> : (
                          <span className="mono" style={{ color: "var(--tx3)", fontSize: 12 }}>— {t.notAnalyzed}</span>
                        )}
                      </td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        {p.status === "analyzed" ? (
                          <>
                            <span style={{ color: p.open_critical ? "var(--crit)" : "var(--tx3)" }}>{p.open_critical}</span>{" · "}
                            <span style={{ color: p.open_suggested ? "var(--sugg-text)" : "var(--tx3)" }}>{p.open_suggested}</span>{" · "}
                            <span style={{ color: p.open_optional ? "var(--opt)" : "var(--tx3)" }}>{p.open_optional}</span>
                          </>
                        ) : "—"}
                      </td>
                      <td className="mono" style={{ color: "var(--tx3)", fontSize: 12 }}>{relativeTime(p.last_analyzed_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 14 }}>
          {filtered.map((p) => (
            <div key={p.id} className="pcard" onClick={() => navigate(`/projects/${p.id}`)} role="button" tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && navigate(`/projects/${p.id}`)}>
              <div className="pctop">
                <span className="ptype">{typeIcon(p.detected_type_id)} {p.type_display}</span>
                <span className="hs" style={{ color: healthColor(p.health_score) }}>{p.health_score ?? "—"}</span>
              </div>
              <div className="pcname">{p.name}</div>
              <div className="pcsev">
                <span style={{ color: p.open_critical ? "var(--crit)" : "var(--tx3)" }}>● {p.open_critical}</span>
                <span style={{ color: p.open_suggested ? "var(--sugg-text)" : "var(--tx3)" }}>● {p.open_suggested}</span>
                <span style={{ color: p.open_optional ? "var(--opt)" : "var(--tx3)" }}>● {p.open_optional}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
