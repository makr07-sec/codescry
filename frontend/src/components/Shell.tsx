// Persistent app shell: left rail (nav groups, Run launcher, model chip) +
// top bar (breadcrumb, search, run-status pill) — design doc §02.

import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { en } from "../i18n/en";
import { useApp } from "../state/AppContext";
import { RunPicker } from "./RunPicker";
import { UpdateInstaller, UpdateResumeBar } from "./UpdateFlow";
import { WhatsNew } from "./WhatsNew";

const TITLES: Array<[RegExp, string]> = [
  [/^\/projects\/\d+\/history/, en.history.title],
  [/^\/projects\/\d+/, "Project Report"],
  [/^\/projects/, en.nav.projects],
  [/^\/portfolio/, en.nav.portfolio],
  [/^\/run/, "Live Scan"],
  [/^\/about-me/, en.nav.aboutMe],
  [/^\/ideas/, en.nav.ideas],
  [/^\/settings/, en.nav.settings],
  [/^\/$/, en.nav.dashboard],
  // Catch-all: every real route is matched above, so anything left is NotFound.
  [/.*/, en.notFound.title],
];

export function Shell() {
  const { model, run, settings, toasts, dismissToast, openPicker, toast } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [search, setSearch] = useState("");
  const prevFinished = useRef<boolean>(true);

  const title = TITLES.find(([re]) => re.test(location.pathname))?.[1] ?? en.brand;

  // Completion toast fires wherever the user is (runs continue across navigation).
  useEffect(() => {
    if (!run) return;
    if (prevFinished.current === false && run.finished) {
      toast({
        kind: run.outcome === "complete" ? "good" : "info",
        text: run.outcome === "canceled" ? en.toasts.scanCanceled : en.run.complete(run.done_projects, run.failed_projects),
        actionLabel: en.run.viewPortfolio,
        onAction: () => navigate("/portfolio"),
      });
    }
    prevFinished.current = run.finished || !run.active;
    if (run.active) prevFinished.current = false;
  }, [run, toast, navigate]);

  const modelReady = model?.state === "ready";
  const runActive = run?.active === true;
  // Skipped projects are as finished as done ones for the position in the queue.
  const handled = (run?.done_projects ?? 0) + (run?.skipped_projects ?? 0);

  return (
    <div className="app">
      <aside className="rail">
        <div className="brand"><span className="glyph" aria-hidden />{en.brand}</div>
        <div style={{ position: "relative" }}>
          <button
            className="offbadge"
            onClick={() => setPrivacyOpen((v) => !v)}
            aria-expanded={privacyOpen}
            aria-controls="privacy-popover"
          >
            <span className="dot" aria-hidden />
            <span aria-hidden>⦿</span> {settings.offline_mode ? "Fully offline" : "Local"} · <span className="mono" style={{ color: "var(--tx)" }}>on-device</span>
          </button>
          {privacyOpen && (
            // Pointer users leave by moving away; keyboard users need Escape.
            <div
              id="privacy-popover"
              className="popover"
              style={{ left: 4, top: "100%" }}
              onMouseLeave={() => setPrivacyOpen(false)}
              onKeyDown={(e) => e.key === "Escape" && setPrivacyOpen(false)}
            >
              {en.privacyPopover}
            </div>
          )}
        </div>
        <nav className="navgrp" aria-label={en.nav.auditor}>
          <div className="glabel">{en.nav.auditor}</div>
          <NavLink to="/" end className={({ isActive }) => `navitem ${isActive ? "on" : ""}`}>
            <span className="ic" aria-hidden>▦</span>{en.nav.dashboard}
          </NavLink>
          <NavLink to="/projects" className={({ isActive }) => `navitem ${isActive ? "on" : ""}`}>
            <span className="ic" aria-hidden>◫</span>{en.nav.projects}
          </NavLink>
          <NavLink to="/portfolio" className={({ isActive }) => `navitem ${isActive ? "on" : ""}`}>
            <span className="ic" aria-hidden>▤</span>{en.nav.portfolio}
          </NavLink>
        </nav>
        <nav className="navgrp" aria-label={en.nav.ideagen}>
          <div className="glabel">{en.nav.ideagen}</div>
          <NavLink to="/about-me" className={({ isActive }) => `navitem ${isActive ? "on" : ""}`}>
            <span className="ic" aria-hidden>☰</span>{en.nav.aboutMe}
          </NavLink>
          <NavLink to="/ideas" className={({ isActive }) => `navitem ${isActive ? "on" : ""}`}>
            <span className="ic" aria-hidden>✦</span>{en.nav.ideas}
          </NavLink>
        </nav>
        <div className="railbtm">
          <button className="runbtn" onClick={() => openPicker()} disabled={runActive}>
            <span aria-hidden>▶</span> {en.nav.run}
          </button>
          <NavLink to="/settings" className={({ isActive }) => `navitem ${isActive ? "on" : ""}`}>
            <span className="ic" aria-hidden>⚙</span>{en.nav.settings}
          </NavLink>
          <div className="modelchip">
            <span
              className="dot"
              style={{ background: modelReady ? "var(--good)" : "var(--sugg)" }}
              aria-hidden
            />
            model: <span className="mono" style={{ color: "var(--tx)", overflowWrap: "anywhere" }}>{settings.model}</span>
            · {modelReady ? "ready" : model?.state === "engine_missing" ? "engine off" : "not installed"}
          </div>
        </div>
      </aside>
      <main className="main">
        <div className="topbar">
          <span className="crumb">{en.brand} /</span>
          <span className="ttl">{title}</span>
          <div className="topsearch">
            <span aria-hidden>⌕</span>
            <input
              aria-label="Search projects"
              placeholder="Search projects…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && search.trim()) {
                  navigate(`/projects?q=${encodeURIComponent(search.trim())}`);
                  setSearch("");
                }
              }}
            />
          </div>
          <button
            className={`statuspill ${runActive ? "live" : ""}`}
            onClick={() => navigate("/run")}
            aria-label={
              runActive
                ? `Scan in progress: ${handled} of ${run?.total_projects ?? 0} projects processed. Open live scan.`
                : "No scan running. Open live scan."
            }
          >
            <span
              style={{
                width: 6, height: 6, borderRadius: "50%",
                background: runActive ? "var(--accent)" : "var(--tx3)",
              }}
              className={runActive ? "pulse" : ""}
              aria-hidden
            />
            {runActive
              ? `${handled}/${run?.total_projects ?? 0} · ${run?.current_project_name ?? "scanning"}${run?.paused ? ` · ${en.run.paused}` : ""}`
              : "Idle"}
          </button>
        </div>
        <div className="content">
          <UpdateResumeBar />
          <Outlet />
        </div>
      </main>
      <RunPicker />
      <WhatsNew />
      <UpdateInstaller />
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind === "err" ? "err" : t.kind === "good" ? "good" : ""}`}>
            <span>{t.text}</span>
            {t.actionLabel && (
              <button style={{ color: "var(--accent)" }} onClick={() => { t.onAction?.(); dismissToast(t.id); }}>
                {t.actionLabel}
              </button>
            )}
            <button onClick={() => dismissToast(t.id)} aria-label="Dismiss">✕</button>
          </div>
        ))}
      </div>
    </div>
  );
}
