// Idea Generator results (spec §5.8, design §11): category lanes of idea
// cards. Generated ideas are ephemeral (session only); favorites persist
// locally (spec Decision 8). Personal-use framing only.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EmptyState, Modal, SeverityBadge, Shimmer } from "../components/ui";
import { strings } from "../i18n";
import { ipc } from "../lib/ipc";
import type { Idea, Profile } from "../lib/types";
import { useApp } from "../state/AppContext";

const t = strings.ideas;

function loadSession(): Idea[] {
  try {
    return JSON.parse(sessionStorage.getItem("codescry.ideas") ?? "[]") as Idea[];
  } catch {
    return [];
  }
}

export function Ideas() {
  const { model, toast } = useApp();
  const navigate = useNavigate();
  const [ideas, setIdeas] = useState<Idea[]>(loadSession);
  const [favorites, setFavorites] = useState<Idea[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [domain, setDomain] = useState<string | null>(null);
  const [favOnly, setFavOnly] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [regenOpen, setRegenOpen] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [cardBusy, setCardBusy] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<"none" | "effort" | "impact">("none");

  const refreshFavorites = useCallback(() => {
    ipc.getFavorites().then(setFavorites).catch(() => setFavorites([]));
  }, []);

  useEffect(() => {
    refreshFavorites();
    ipc.getProfile().then(setProfile).catch(() => setProfile(null));
  }, [refreshFavorites]);

  const persist = (list: Idea[]) => {
    setIdeas(list);
    sessionStorage.setItem("codescry.ideas", JSON.stringify(list));
  };

  const generate = async (keepFavorites: boolean) => {
    setRegenOpen(false);
    setGenerating(true);
    setGenError(null);
    try {
      const fresh = await ipc.generateIdeas(keepFavorites);
      persist(fresh);
      if (!keepFavorites) refreshFavorites();
    } catch (e) {
      setGenError(String(e));
    } finally {
      setGenerating(false);
    }
  };

  const toggleFavorite = async (idea: Idea) => {
    const nowFav = !(idea.is_favorite || favorites.some((f) => f.id === idea.id));
    try {
      await ipc.favoriteIdea(idea, nowFav);
      persist(ideas.map((i) => (i.id === idea.id ? { ...i, is_favorite: nowFav } : i)));
      refreshFavorites();
      if (nowFav) toast({ kind: "good", text: strings.toasts.favoriteSaved });
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const regenOne = async (idea: Idea) => {
    setCardBusy(idea.id);
    try {
      const replacement = await ipc.regenerateIdea(idea, ideas.map((i) => i.title));
      persist(ideas.map((i) => (i.id === idea.id ? replacement : i)));
    } catch (e) {
      toast({ kind: "err", text: `${t.retry}: ${e}` });
    } finally {
      setCardBusy(null);
    }
  };

  const hide = (idea: Idea) => persist(ideas.filter((i) => i.id !== idea.id));

  const copy = (idea: Idea) => {
    navigator.clipboard?.writeText(`${idea.title} — ${idea.pitch}`).catch(() => {});
  };

  const favoriteIds = new Set(favorites.map((f) => f.id));
  const merged = ideas.map((i) => ({ ...i, is_favorite: favoriteIds.has(i.id) || i.is_favorite }));
  const domains = useMemo(
    () => [...new Set([...merged.map((i) => i.category), ...favorites.map((i) => i.category)])].filter(Boolean),
    [merged, favorites],
  );

  const effortRank = { S: 0, M: 1, L: 2 } as const;
  const impactRank = { high: 0, med: 1, low: 2 } as const;
  const sortLane = (list: Idea[]) => {
    if (sortBy === "effort") return [...list].sort((a, b) => effortRank[a.effort] - effortRank[b.effort]);
    if (sortBy === "impact") return [...list].sort((a, b) => impactRank[a.impact] - impactRank[b.impact]);
    return list;
  };

  const visible = merged.filter((i) => (!domain || i.category === domain) && (!favOnly || i.is_favorite));
  const lanes = [...new Set(visible.map((i) => i.category))];

  const profileReady = profile != null && profile.skills.length > 0 && profile.domains.length > 0;
  const hasContent = merged.length > 0 || favorites.length > 0;

  if (!hasContent && !generating) {
    if (!profileReady) {
      return (
        <div className="card">
          <EmptyState
            icon="✦"
            title={t.emptyProfileTitle}
            note={t.emptyProfileNote}
            action={<button className="btn pri" onClick={() => navigate("/about-me")}>{t.toProfile}</button>}
          />
        </div>
      );
    }
    return (
      <div className="card">
        <EmptyState
          icon="✦"
          title={t.neverGeneratedTitle}
          note={t.neverGeneratedNote}
          action={
            <button className="btn pri" disabled={model?.state !== "ready"} onClick={() => generate(true)}>
              ✦ {strings.aboutMe.generate}
            </button>
          }
        />
        {genError && <div className="banner" style={{ margin: 16 }}>{genError}</div>}
      </div>
    );
  }

  const profileChips = profile
    ? [...profile.skills.slice(0, 3).map((s) => s.name), ...profile.domains.slice(0, 3)]
    : [];

  return (
    <div>
      <div className="screen-h">
        <div>
          <h1>{t.title}</h1>
          <div className="sub">
            {merged.length > 0 ? t.count(merged.length) : ""}
            {profileChips.map((c) => <span key={c} className="chip" style={{ marginRight: 4 }}>{strings.aboutMe.choices[c] ?? c}</span>)}
            <button className="flink" style={{ color: "var(--accent)" }} onClick={() => navigate("/about-me")}>
              {t.refine}
            </button>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button
            className={`btn sec ${favOnly ? "on" : ""}`}
            style={favOnly ? { borderColor: "var(--sugg)", color: "var(--sugg-text)" } : undefined}
            onClick={() => setFavOnly((v) => !v)}
            aria-pressed={favOnly}
          >
            <span aria-hidden>★</span> {t.favorites}
          </button>
          <button className="btn pri" disabled={generating || model?.state !== "ready"} onClick={() => setRegenOpen(true)}>
            ↻ {t.regenerate}
          </button>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18, alignItems: "center" }}>
        <button className={`fchip ${domain === null ? "on" : ""}`} aria-pressed={domain === null} onClick={() => setDomain(null)}>{t.allDomains}</button>
        {domains.map((d) => (
          <button key={d} className={`fchip ${domain === d ? "on" : ""}`} aria-pressed={domain === d} onClick={() => setDomain(domain === d ? null : d)}>{strings.aboutMe.choices[d] ?? d}</button>
        ))}
        <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--tx3)" }}>
          {t.sort}{" "}
          <select className="tinput" style={{ width: "auto", height: 26, display: "inline-block" }} value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} aria-label={t.sortLabel}>
            <option value="none">{t.asGenerated}</option>
            <option value="effort">{t.effort}</option>
            <option value="impact">{t.impact}</option>
          </select>
        </span>
      </div>

      {genError && (
        <div className="banner" role="alert">
          {t.generationFailed}
          <button className="btn sec" style={{ marginLeft: "auto" }} onClick={() => generate(true)}>{t.retry}</button>
        </div>
      )}

      {generating && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 14, marginBottom: 24 }}>
          {[0, 1, 2].map((i) => <Shimmer key={i} height={120} style={{ borderRadius: 11 }} />)}
        </div>
      )}

      {/* Saved lane — pinned on top */}
      {favorites.length > 0 && !favOnly && (
        <>
          <div className="lab" style={{ marginBottom: 10, color: "var(--sugg-text)" }}>{t.saved}</div>
          <Lane
            ideas={sortLane(favorites.filter((i) => !domain || i.category === domain))}
            busyId={cardBusy}
            onFavorite={toggleFavorite}
            onRegen={regenOne}
            onHide={hide}
            onCopy={copy}
            favoriteIds={new Set(favorites.map((f) => f.id))}
          />
        </>
      )}
      {favOnly && favorites.length === 0 && (
        <div className="card"><EmptyState icon="★" title={t.noFavorites} /></div>
      )}

      {!favOnly &&
        lanes.map((lane) => {
          const laneIdeas = sortLane(visible.filter((i) => i.category === lane && !favoriteIds.has(i.id)));
          if (laneIdeas.length === 0) return null;
          return (
            <div key={lane}>
              <div className="lab" style={{ margin: "20px 0 10px" }}>{strings.aboutMe.choices[lane] ?? lane}</div>
              <Lane
                ideas={laneIdeas}
                busyId={cardBusy}
                onFavorite={toggleFavorite}
                onRegen={regenOne}
                onHide={hide}
                onCopy={copy}
                favoriteIds={favoriteIds}
              />
            </div>
          );
        })}
      {favOnly && favorites.length > 0 && (
        <Lane
          ideas={sortLane(favorites.filter((i) => !domain || i.category === domain))}
          busyId={cardBusy}
          onFavorite={toggleFavorite}
          onRegen={regenOne}
          onHide={hide}
          onCopy={copy}
          favoriteIds={favoriteIds}
        />
      )}

      {regenOpen && (
        <Modal
          title={t.regenerate}
          onClose={() => setRegenOpen(false)}
          footer={
            <>
              <button className="btn ghost" onClick={() => setRegenOpen(false)}>{strings.common.cancel}</button>
              <button className="btn sec" onClick={() => generate(false)}>{t.freshSet}</button>
              <button className="btn pri" onClick={() => generate(true)}>{t.keepFavorites}</button>
            </>
          }
        >
          <p style={{ margin: 0, fontSize: 13.5, color: "var(--tx2)" }}>
            {t.regenNote}
          </p>
        </Modal>
      )}
    </div>
  );
}

function Lane({
  ideas,
  busyId,
  onFavorite,
  onRegen,
  onHide,
  onCopy,
  favoriteIds,
}: {
  ideas: Idea[];
  busyId: string | null;
  onFavorite: (i: Idea) => void;
  onRegen: (i: Idea) => void;
  onHide: (i: Idea) => void;
  onCopy: (i: Idea) => void;
  favoriteIds: Set<string>;
}) {
  const [menuFor, setMenuFor] = useState<string | null>(null);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 14, marginBottom: 10 }}>
      {ideas.map((idea) => {
        const fav = idea.is_favorite || favoriteIds.has(idea.id);
        return (
          <div key={idea.id} className="card" style={{ padding: 15, position: "relative", opacity: busyId === idea.id ? 0.5 : 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <span style={{ fontWeight: 600 }}>{idea.title}</span>
              <span style={{ display: "flex", gap: 6, flex: "none" }}>
                <button
                  className="flink"
                  style={{ color: fav ? "var(--sugg)" : "var(--tx3)", fontSize: 15 }}
                  aria-label={fav ? t.unfavorite : t.favorite}
                  onClick={() => onFavorite(idea)}
                >
                  {fav ? "★" : "☆"}
                </button>
                <button className="flink" aria-label={t.more} onClick={() => setMenuFor(menuFor === idea.id ? null : idea.id)}>⋯</button>
              </span>
            </div>
            {menuFor === idea.id && (
              <div className="popover" style={{ right: 8, top: 34, width: 190, display: "grid", gap: 4 }}>
                <button className="btn ghost" onClick={() => { setMenuFor(null); onRegen(idea); }}>↻ {t.regenOne}</button>
                <button className="btn ghost" onClick={() => { setMenuFor(null); onHide(idea); }}>⊘ {t.hide}</button>
                <button className="btn ghost" onClick={() => { setMenuFor(null); onCopy(idea); }}>⧉ {t.copy}</button>
              </div>
            )}
            <p style={{ color: "var(--tx2)", fontSize: 12.5, margin: "8px 0 0" }}>{idea.pitch}</p>
            <div style={{ display: "flex", gap: 8, marginTop: 12, alignItems: "center", flexWrap: "wrap" }}>
              <SeverityBadge severity={idea.effort === "S" ? "good" : idea.effort === "M" ? "suggested" : "optional"} label={`${strings.ideas.effort} ${idea.effort}`} />
              <SeverityBadge severity={idea.impact === "high" ? "good" : idea.impact === "med" ? "suggested" : "optional"} label={`${strings.ideas.impact} ${strings.ideas.impacts[idea.impact] ?? idea.impact}`} />
            </div>
            {idea.tools_used.length > 0 && (
              <div style={{ display: "flex", gap: 4, marginTop: 10, flexWrap: "wrap" }}>
                {idea.tools_used.slice(0, 4).map((tool) => <span key={tool} className="chip">{tool}</span>)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
