// The signature control (design doc §03): scope × axis picker. Every cell of
// the 2×2 run matrix is equally launchable — pick scope, pick axis, Run.

import { useEffect, useState } from "react";
import { en } from "../i18n/en";
import { ipc } from "../lib/ipc";
import { AXES, AXIS_LABELS, type Project } from "../lib/types";
import { useApp } from "../state/AppContext";
import { Modal, SevDot } from "./ui";

export function RunPicker() {
  const { picker, closePicker, model, toast, refreshRun } = useApp();
  const [projects, setProjects] = useState<Project[]>([]);
  const [scope, setScope] = useState<"all" | "one">("all");
  const [selected, setSelected] = useState<number[]>([]);
  const [axis, setAxis] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [launching, setLaunching] = useState(false);

  useEffect(() => {
    if (!picker) return;
    // projectIds present (even empty) = "one project" scope pre-selected.
    setScope(picker.projectIds !== undefined ? "one" : "all");
    setSelected(picker.projectIds ?? []);
    setAxis(picker.axis ?? null);
    setSearch("");
    ipc.getProjects().then(setProjects).catch(() => setProjects([]));
  }, [picker]);

  if (!picker) return null;

  const modelReady = model?.state === "ready";
  const canRun = modelReady && (scope === "all" || selected.length > 0) && !launching;

  const launch = async () => {
    setLaunching(true);
    try {
      await ipc.startRun(scope === "all" ? [] : selected, axis ? [axis] : []);
      await refreshRun();
      closePicker();
      window.location.hash = "#/run";
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    } finally {
      setLaunching(false);
    }
  };

  const filtered = projects.filter(
    (p) => p.status !== "unreadable" && p.name.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <Modal
      title={en.picker.title}
      onClose={closePicker}
      footer={
        <>
          <button className="btn ghost" onClick={closePicker}>Cancel</button>
          <button className="btn pri" disabled={!canRun} onClick={launch}>
            ▶ {en.picker.start}
          </button>
        </>
      }
    >
      {!modelReady && (
        <div className="banner warn" role="alert" style={{ fontSize: 12.5 }}>
          {en.picker.modelGate}
        </div>
      )}
      <div className="lab" style={{ marginBottom: 8 }}>{en.picker.scope}</div>
      <div className="seg" role="radiogroup" aria-label={en.picker.scope}>
        <button className={scope === "all" ? "on" : ""} onClick={() => setScope("all")}>
          {en.picker.allProjects}
        </button>
        <button className={scope === "one" ? "on" : ""} onClick={() => setScope("one")}>
          {en.picker.oneProject}
        </button>
      </div>
      {scope === "one" && (
        <div style={{ marginTop: 12 }}>
          <input
            className="tinput"
            placeholder={en.picker.searchProject}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div style={{ maxHeight: 180, overflowY: "auto", marginTop: 8, border: "1px solid var(--line)", borderRadius: 8 }}>
            {filtered.map((p) => {
              const on = selected.includes(p.id);
              return (
                <label
                  key={p.id}
                  style={{
                    display: "flex", alignItems: "center", gap: 10, padding: "8px 12px",
                    borderTop: "1px solid var(--line2)", cursor: "pointer", fontSize: 13,
                    background: on ? "var(--accent-wash)" : undefined,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() =>
                      setSelected((prev) => (on ? prev.filter((x) => x !== p.id) : [...prev, p.id]))
                    }
                  />
                  <span style={{ flex: 1 }}>{p.name}</span>
                  <span className="chip">{p.type_display}</span>
                </label>
              );
            })}
            {filtered.length === 0 && (
              <div style={{ padding: 12, fontSize: 12.5, color: "var(--tx3)" }}>No matching projects.</div>
            )}
          </div>
        </div>
      )}
      <div className="lab" style={{ margin: "16px 0 8px" }}>{en.picker.axis}</div>
      <div style={{ display: "grid", gap: 4 }}>
        <button className={`axnav ${axis === null ? "on" : ""}`} onClick={() => setAxis(null)}>
          ◎ {en.picker.allAxes}
        </button>
        {AXES.map((a) => (
          <button key={a} className={`axnav ${axis === a ? "on" : ""}`} onClick={() => setAxis(a)}>
            <SevDot severity={a === "outdated" ? "suggested" : "clean"} />
            {AXIS_LABELS[a]}
            {a === "outdated" && <span className="axn">network · opt-in</span>}
          </button>
        ))}
      </div>
    </Modal>
  );
}
