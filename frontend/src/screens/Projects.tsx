// Project list / grid (spec §5.3, design §06): sortable, filterable inventory
// with multi-select → pre-scoped batch runs.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { EmptyState, HealthBar, SegRadio, SeverityBadge, SevCounts } from "../components/ui";
import { strings } from "../i18n";
import { bandLabel, healthBand, healthColor, relativeTime, typeIcon } from "../lib/format";
import { ipc } from "../lib/ipc";
import type { Project } from "../lib/types";
import { useApp } from "../state/AppContext";

const t = strings.projects;

type SortKey = "severity" | "name" | "health" | "recency";

// Each key sorts one way only, so aria-sort is derived rather than stored.
const SORT_DIR: Record<SortKey, "ascending" | "descending"> = {
  severity: "descending",
  name: "ascending",
  health: "ascending",
  recency: "descending",
};

function severityWeight(p: Project): number {
  return p.open_critical * 15 + p.open_suggested * 5 + p.open_optional;
}

/** Worst open level on a project — as a word, not only as a color. */
function worstLevel(p: Project): { color: string; label: string } {
  if (p.open_critical > 0) return { color: "var(--crit)", label: t.worstCritical };
  if (p.open_suggested > 0) return { color: "var(--sugg)", label: t.worstSuggested };
  if (p.open_optional > 0) return { color: "var(--opt)", label: t.worstOptional };
  if (p.status === "analyzed") return { color: "var(--good)", label: t.noOpen };
  return { color: "var(--line)", label: t.worstNotAnalyzed };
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
  if (bandFilter) {
    const bands: Record<string, string> = { "at-risk": t.bandAtRisk, fair: t.bandFair, healthy: t.bandHealthy };
    activeFilters.push([bands[bandFilter] ?? bandFilter, () => setBandFilter(null)]);
  }
  if (techFilter) activeFilters.push([techFilter, () => setTechFilter(null)]);

  const clearAll = () => {
    setParams({});
    setTypeFilter(null);
    setBandFilter(null);
    setCritOnly(false);
    setTechFilter(null);
  };

  const toggleSelect = (id: number) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  if (projects.length === 0) {
    return (
      <div className="card">
        <EmptyState
          heading="h1"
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
          <div className="sub">{t.sub(projects.length, t.sortNames[sort])}</div>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <SegRadio
            label={t.view}
            value={view}
            onChange={setView}
            options={[
              { value: "table", label: t.tableView, content: "▤", iconOnly: true },
              { value: "grid", label: t.gridView, content: "▦", iconOnly: true },
            ]}
          />
          <button className="btn pri" onClick={() => openPicker()}>▶ {t.run}</button>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10, alignItems: "center" }}>
        <input
          className="tinput"
          style={{ width: 220 }}
          aria-label={t.filterPlaceholder}
          placeholder={t.filterPlaceholder}
          value={query}
          onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {})}
        />
        <select className="tinput" style={{ width: "auto" }} value={typeFilter ?? ""} onChange={(e) => setTypeFilter(e.target.value || null)} aria-label={t.typeFilter}>
          <option value="">{t.typeAll}</option>
          {types.map((ty) => <option key={ty} value={ty}>{ty}</option>)}
        </select>
        <select className="tinput" style={{ width: "auto" }} value={bandFilter ?? ""} onChange={(e) => setBandFilter(e.target.value || null)} aria-label={t.bandFilter}>
          <option value="">{t.bandAll}</option>
          <option value="at-risk">{t.bandAtRisk}</option>
          <option value="fair">{t.bandFair}</option>
          <option value="healthy">{t.bandHealthy}</option>
        </select>
        <button
          className={`fchip ${critOnly ? "on crit" : ""}`}
          aria-pressed={critOnly}
          onClick={() => setCritOnly((v) => !v)}
        >
          <span aria-hidden>▲</span> {t.hasCritical}
        </button>
        <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--tx3)" }}>
          {t.sortLabel}:{" "}
          <select className="tinput" style={{ width: "auto", display: "inline-block", height: 26 }} value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label={t.sortLabel}>
            <option value="severity">{t.sortOptions.severity}</option>
            <option value="health">{t.sortOptions.health}</option>
            <option value="name">{t.sortOptions.name}</option>
            <option value="recency">{t.sortOptions.recency}</option>
          </select>
        </span>
      </div>

      {activeFilters.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          {activeFilters.map(([label, clear]) => (
            <button key={label} className="chip" onClick={clear}>{label} <span aria-hidden>✕</span><span className="sr-only">{t.clearFilter}</span></button>
          ))}
          <button className="flink" onClick={clearAll}>{t.clearFilters}</button>
        </div>
      )}

      {selected.length > 0 && (
        <div className="banner warn" style={{ background: "var(--accent-wash)", borderColor: "var(--accent)" }}>
          <span>{t.selected(selected.length)}</span>
          <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button className="btn sec" onClick={() => openPicker({ projectIds: selected })}>
              {t.scanSelected(selected.length)}
            </button>
            <button className="btn ghost" onClick={() => setSelected([])}>{t.clear}</button>
          </span>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="card"><EmptyState icon="⌕" title={t.filteredEmpty} action={<button className="btn sec" onClick={clearAll}>{t.clearFilters}</button>} /></div>
      ) : view === "table" ? (
        <div className="card" style={{ overflow: "hidden" }}>
          <div style={{ overflowX: "auto" }}>
            <table className="dt">
              <caption className="sr-only">
                {t.caption(filtered.length, t.sortNames[sort])}
              </caption>
              <thead>
                <tr>
                  {/* aria-label on an empty <th> satisfies neither axe nor
                      every reader — the text has to be inside the cell. */}
                  <th style={{ width: 30 }}><span className="sr-only">{t.colSelect}</span></th>
                  <th style={{ width: 12 }}><span className="sr-only">{t.colWorst}</span></th>
                  <SortHeader column="name" sort={sort} onSort={setSort}>{t.colProject}</SortHeader>
                  <th>{t.colType}</th>
                  <th>{t.colTech}</th>
                  <SortHeader column="health" sort={sort} onSort={setSort}>{t.colHealth}</SortHeader>
                  <SortHeader column="severity" sort={sort} onSort={setSort}>{t.colFindings}</SortHeader>
                  <SortHeader column="recency" sort={sort} onSort={setSort}>{t.colAnalyzed}</SortHeader>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const worst = worstLevel(p);
                  const unreadable = p.status === "unreadable";
                  return (
                    <tr key={p.id} onClick={() => !unreadable && navigate(`/projects/${p.id}`)}>
                      <td onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={selected.includes(p.id)} onChange={() => toggleSelect(p.id)} aria-label={t.selectOne(p.name)} disabled={unreadable} />
                      </td>
                      {/* The bar restates the Findings cell for fast scanning,
                          so it is decoration; the word carries it otherwise. */}
                      <td>
                        <span className="edge" style={{ background: worst.color }} aria-hidden />
                        <span className="sr-only">{worst.label}</span>
                      </td>
                      <td style={{ color: "var(--tx)", fontWeight: 600 }}>
                        {/* Row click stays as a pointer shortcut; this button is
                            what the keyboard reaches. A focusable <tr> would
                            nest interactives around the checkbox and chips. */}
                        {unreadable ? p.name : (
                          <button
                            className="rowlink"
                            onClick={(e) => { e.stopPropagation(); navigate(`/projects/${p.id}`); }}
                          >
                            {p.name}
                          </button>
                        )}
                        {p.status === "analyzing" && <span className="chip" style={{ marginLeft: 8, color: "var(--accent)" }}>{t.analyzing}</span>}
                        {unreadable && <SeverityBadge severity="critical" label={t.unreadable} />}
                      </td>
                      <td><span className="chip"><span aria-hidden>{typeIcon(p.detected_type_id)}</span> {p.type_display}</span></td>
                      <td>
                        {p.detected_tech.slice(0, 3).map((c) => (
                          <button key={c} className="chip" style={{ marginRight: 4 }} onClick={(e) => { e.stopPropagation(); setTechFilter(c.split(" ")[0]); }}>
                            {c}
                          </button>
                        ))}
                        {p.detected_tech.length > 3 && <span className="chip">+{p.detected_tech.length - 3}</span>}
                      </td>
                      <td>
                        {p.status === "analyzed" ? <HealthBar score={p.health_score} band={bandLabel(p.health_score)} /> : (
                          <span className="mono" style={{ color: "var(--tx3)", fontSize: 12 }}>— {t.notAnalyzed}</span>
                        )}
                      </td>
                      <td>
                        {p.status === "analyzed" ? (
                          <SevCounts critical={p.open_critical} suggested={p.open_suggested} optional={p.open_optional} />
                        ) : <span className="mono" style={{ fontSize: 12 }}>—</span>}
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
          {/* A real <button> rather than role="button" + tabIndex: Space
              activates it too, and nothing interactive nests inside. */}
          {filtered.map((p) => (
            <button key={p.id} type="button" className="pcard" onClick={() => navigate(`/projects/${p.id}`)}>
              <div className="pctop">
                <span className="ptype"><span aria-hidden>{typeIcon(p.detected_type_id)}</span> {p.type_display}</span>
                <span className="hs" style={{ color: healthColor(p.health_score) }}>
                  {p.health_score ?? "—"}
                  <span className="sr-only"> {bandLabel(p.health_score)}</span>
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
      )}
    </div>
  );
}

/** Column header whose sort control is a real button — reachable by keyboard,
 *  with the current sort announced through aria-sort rather than an arrow. */
function SortHeader({
  column,
  sort,
  onSort,
  children,
}: {
  column: SortKey;
  sort: SortKey;
  onSort: (key: SortKey) => void;
  children: React.ReactNode;
}) {
  const active = sort === column;
  return (
    <th className="sortable" aria-sort={active ? SORT_DIR[column] : "none"}>
      <button type="button" onClick={() => onSort(column)}>{children}</button>
    </th>
  );
}
