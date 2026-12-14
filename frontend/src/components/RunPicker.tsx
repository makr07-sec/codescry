// The signature control (design doc §03): scope × axis picker. Every cell of
// the 2×2 run matrix is equally launchable — pick scope, pick axis, Run.
//
// Both pickers are single-select, so both are real radiogroups (SegRadio):
// one tab stop each, arrows to move, aria-checked for state. Focus enters and
// leaves the dialog through Modal.

import { useEffect, useState } from "react";
import { strings } from "../i18n";
import { ipc } from "../lib/ipc";
import { AXES, type Project } from "../lib/types";
import { useApp } from "../state/AppContext";
import { Modal, SegRadio, SevDot, type SegOption } from "./ui";

/** Sentinel for "all axes" — a radiogroup value has to be a string. */
const ALL_AXES = "__all__";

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

  const axisOptions: Array<SegOption<string>> = [
    {
      value: ALL_AXES,
      label: strings.picker.allAxes,
      className: "axnav",
      content: <><span aria-hidden>◎</span> {strings.picker.allAxes}</>,
    },
    ...AXES.map((a) => ({
      value: a as string,
      label: strings.axes[a],
      className: "axnav",
      content: (
        <>
          <SevDot
            severity={a === "outdated" ? "suggested" : "clean"}
            label={a === "outdated" ? strings.picker.usesNetwork : strings.picker.fullyOffline}
          />
          {strings.axes[a]}
          {a === "outdated" && <span className="axn">{strings.picker.network}</span>}
        </>
      ),
    })),
  ];

  return (
    <Modal
      title={strings.picker.title}
      onClose={closePicker}
      footer={
        <>
          <button className="btn ghost" onClick={closePicker}>{strings.common.cancel}</button>
          <button className="btn pri" disabled={!canRun} onClick={launch}>
            <span aria-hidden>▶</span> {strings.picker.start}
          </button>
        </>
      }
    >
      {!modelReady && (
        <div className="banner warn" role="alert" style={{ fontSize: 12.5 }}>
          {strings.picker.modelGate}
        </div>
      )}
      <div className="lab" style={{ marginBottom: 8 }}>{strings.picker.scope}</div>
      <SegRadio
        label={strings.picker.scope}
        value={scope}
        onChange={setScope}
        options={[
          { value: "all", label: strings.picker.allProjects },
          { value: "one", label: strings.picker.oneProject },
        ]}
      />
      {scope === "one" && (
        <div style={{ marginTop: 12 }}>
          <input
            className="tinput"
            aria-label={strings.picker.searchProject}
            placeholder={strings.picker.searchProject}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div
            role="group"
            aria-label={strings.picker.oneProject}
            style={{ maxHeight: 180, overflowY: "auto", marginTop: 8, border: "1px solid var(--line)", borderRadius: 8 }}
          >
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
              <div style={{ padding: 12, fontSize: 12.5, color: "var(--tx3)" }}>{strings.picker.noMatch}</div>
            )}
          </div>
        </div>
      )}
      <div className="lab" style={{ margin: "16px 0 8px" }}>{strings.picker.axis}</div>
      <SegRadio
        label={strings.picker.axis}
        orientation="vertical"
        className="axlist"
        style={{ display: "grid", gap: 4 }}
        value={axis ?? ALL_AXES}
        onChange={(v) => setAxis(v === ALL_AXES ? null : v)}
        options={axisOptions}
      />
    </Modal>
  );
}
