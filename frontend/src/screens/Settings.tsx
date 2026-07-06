// Settings (spec §5.10, design §13): folders, axes, on-device model,
// appearance, data & privacy. Everything reinforces "local".

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Modal, Toggle } from "../components/ui";
import { en } from "../i18n/en";
import { bytes } from "../lib/format";
import { ipc, listen } from "../lib/ipc";
import { AXES, AXIS_LABELS, type ModelInfo, type PullProgress } from "../lib/types";
import { useApp } from "../state/AppContext";

const t = en.settings;

export function Settings() {
  const { settings, setSettings, model, refreshModel, toast, bumpData } = useApp();
  const navigate = useNavigate();
  const [group, setGroup] = useState(0);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [pull, setPull] = useState<PullProgress | null>(null);
  const [pullTarget, setPullTarget] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<"pass" | "fail" | "running" | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [dataDir, setDataDir] = useState(settings.results_path);

  const loadModels = () => ipc.listModels().then(setModels).catch(() => {});
  useEffect(() => {
    loadModels();
    ipc.getDataDir().then(setDataDir).catch(() => {});
  }, []);

  useEffect(() => {
    let un: (() => void) | undefined;
    listen<PullProgress>("model:pull", (p) => {
      setPull(p);
      if (p.done) {
        setPullTarget(null);
        if (!p.error) {
          toast({ kind: "good", text: en.toasts.modelReady });
          refreshModel();
          loadModels();
        }
      }
    }).then((u) => (un = u));
    return () => un?.();
  }, [refreshModel, toast]);

  const relink = async () => {
    try {
      const path = await ipc.pickFolder();
      if (!path) return;
      await ipc.setRoot(path, settings.scan_depth);
      bumpData();
      toast({ kind: "good", text: `Folder set to ${path}` });
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const setDepth = async (depth: number) => {
    await setSettings({ ...settings, scan_depth: depth });
    try {
      await ipc.redetect();
      bumpData();
    } catch {
      // no root yet
    }
  };

  const switchModel = async (name: string) => {
    await setSettings({ ...settings, model: name });
    await refreshModel();
  };

  const pullModel = async (name: string) => {
    setPullTarget(name);
    setPull(null);
    try {
      await ipc.pullModel(name);
    } catch (e) {
      setPullTarget(null);
      toast({ kind: "err", text: String(e) });
    }
  };

  const deleteModel = async (name: string) => {
    try {
      await ipc.deleteModel(name);
      if (name === settings.model) toast({ kind: "info", text: t.deleteWarn });
      await refreshModel();
      loadModels();
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const testModel = async () => {
    setTestResult("running");
    try {
      await ipc.testModel();
      setTestResult("pass");
    } catch {
      setTestResult("fail");
    }
  };

  const toggleOffline = async () => {
    try {
      const next = await ipc.setOfflineMode(!settings.offline_mode);
      await setSettings(next);
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const clearResults = async () => {
    setConfirmClear(false);
    try {
      await ipc.clearResults();
      bumpData();
      toast({ kind: "good", text: "Results cleared" });
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const exportAll = async () => {
    try {
      const path = await ipc.exportAllData();
      if (path) toast({ kind: "good", text: en.toasts.exported(path) });
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const pullPct = pull?.total && pull.completed != null ? Math.round((pull.completed / pull.total) * 100) : null;

  return (
    <div>
      <div className="screen-h">
        <div>
          <h1>{t.title}</h1>
          <div className="sub">{t.sub}</div>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "190px 1fr", gap: 24, alignItems: "start" }}>
        <nav style={{ display: "grid", gap: 3, position: "sticky", top: 0 }} aria-label="Settings groups">
          {t.groups.map((g, i) => (
            <button key={g} className={`axnav ${group === i ? "on" : ""}`} onClick={() => setGroup(i)}>{g}</button>
          ))}
        </nav>
        <div style={{ display: "grid", gap: 16, maxWidth: 720 }}>
          {group === 0 && (
            <div className="card" style={{ padding: 20 }}>
              <div className="lab">{t.groups[0]}</div>
              <div className="setrow">
                <div>
                  <div style={{ fontWeight: 500 }}>{t.rootFolder}</div>
                  <div className="mono" style={{ fontSize: 11.5, color: "var(--tx3)", marginTop: 3 }}>
                    <RootPath />
                  </div>
                </div>
                <button className="btn sec" onClick={relink}>{t.relink}</button>
              </div>
              <div className="setrow">
                <div style={{ fontWeight: 500 }}>{t.scanDepth}</div>
                <div className="seg" role="radiogroup" aria-label={t.scanDepth}>
                  <button className={settings.scan_depth === 1 ? "on" : ""} onClick={() => setDepth(1)}>Top-level</button>
                  <button className={settings.scan_depth === 2 ? "on" : ""} onClick={() => setDepth(2)}>2 levels</button>
                </div>
              </div>
              <div className="setrow">
                <div style={{ fontWeight: 500 }}>{t.rerunOnboarding}</div>
                <button
                  className="btn ghost"
                  onClick={async () => {
                    await setSettings({ ...settings, onboarded: false });
                    navigate("/welcome");
                  }}
                >
                  ▸ Start
                </button>
              </div>
            </div>
          )}

          {group === 1 && (
            <div className="card" style={{ padding: 20 }}>
              <div className="lab">{t.groups[1]}</div>
              <p style={{ fontSize: 12.5, color: "var(--tx3)", margin: "8px 0 4px" }}>{t.axesNote}</p>
              {AXES.map((a) => (
                <div className="setrow" key={a}>
                  <div>
                    <div style={{ fontWeight: 500 }}>{AXIS_LABELS[a]}</div>
                    {a === "outdated" && (
                      <div style={{ fontSize: 11.5, color: "var(--sugg-text)" }}>{t.outdatedNetWarn}</div>
                    )}
                  </div>
                  <Toggle
                    on={settings.axes_enabled.includes(a)}
                    label={AXIS_LABELS[a]}
                    onChange={(v) =>
                      setSettings({
                        ...settings,
                        axes_enabled: v ? [...settings.axes_enabled, a] : settings.axes_enabled.filter((x) => x !== a),
                      })
                    }
                  />
                </div>
              ))}
            </div>
          )}

          {group === 2 && (
            <div className="card" style={{ padding: 20 }}>
              <div className="lab">{t.groups[2]}</div>
              {model?.state === "engine_missing" && (
                <div className="banner warn" style={{ marginTop: 12, fontSize: 12.5 }}>{en.onboarding.engineMissing}</div>
              )}
              <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
                {models.map((m) => {
                  const isActive = m.name === settings.model;
                  const isPulling = pullTarget === m.name && pull && !pull.done;
                  return (
                    <div key={m.name} style={{ padding: 14, background: "var(--s2)", border: `1px solid ${isActive ? "var(--accent)" : "var(--line)"}`, borderRadius: 9 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                        <div>
                          <div style={{ fontWeight: 600 }}>
                            {m.name} {isActive && <span className="chip" style={{ color: "var(--accent)" }}>active</span>}
                            {m.vision && <span className="chip" title="Can critique screenshots">vision</span>}
                          </div>
                          <div className="mono" style={{ fontSize: 11, color: "var(--tx3)", marginTop: 3 }}>
                            {bytes(m.size_bytes)} · needs {m.ram_gb} GB RAM ·{" "}
                            <span style={{ color: m.installed ? "var(--good)" : "var(--tx3)" }}>
                              {m.installed ? "installed" : "not installed"}
                            </span>
                          </div>
                          <div style={{ fontSize: 12, color: "var(--tx2)", marginTop: 4 }}>{m.description}</div>
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                          {m.installed && isActive && (
                            <button className="btn ghost" onClick={testModel}>
                              {testResult === "running" ? "…" : t.testModel}
                              {testResult === "pass" && <span style={{ color: "var(--good)" }}> ✓ {t.testPass}</span>}
                              {testResult === "fail" && <span style={{ color: "var(--crit)" }}> ✕ {t.testFail}</span>}
                            </button>
                          )}
                          {m.installed && !isActive && (
                            <button className="btn sec" onClick={() => switchModel(m.name)}>{t.switchModel}</button>
                          )}
                          {!m.installed && (
                            <button className="btn sec" disabled={pullTarget != null || model?.state === "engine_missing"} onClick={() => pullModel(m.name)}>
                              ⤓ Download
                            </button>
                          )}
                          {m.installed && (
                            <button className="btn danger" onClick={() => deleteModel(m.name)}>{t.deleteModel}</button>
                          )}
                        </div>
                      </div>
                      {isPulling && (
                        <div style={{ marginTop: 10 }}>
                          <div className="progress-track"><div style={{ width: `${pullPct ?? 6}%` }} /></div>
                          <div className="mono" style={{ fontSize: 11, color: "var(--tx3)", marginTop: 4 }}>
                            {pull?.status}{pullPct != null ? ` · ${pullPct}%` : ""}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <p style={{ fontSize: 12, color: "var(--tx3)", marginTop: 12, marginBottom: 0 }}>{t.modelRuns}</p>
            </div>
          )}

          {group === 3 && (
            <div className="card" style={{ padding: 20 }}>
              <div className="lab">{t.groups[3]}</div>
              <div className="setrow">
                <div style={{ fontWeight: 500 }}>{t.theme}</div>
                <div className="seg" role="radiogroup" aria-label={t.theme}>
                  {(["dark", "light", "system"] as const).map((th, i) => (
                    <button key={th} className={settings.theme === th ? "on" : ""} onClick={() => setSettings({ ...settings, theme: th })}>
                      {t.themes[i]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="setrow">
                <div style={{ fontWeight: 500 }}>{t.density}</div>
                <div className="seg" role="radiogroup" aria-label={t.density}>
                  {(["compact", "comfortable"] as const).map((d, i) => (
                    <button key={d} className={settings.density === d ? "on" : ""} onClick={() => setSettings({ ...settings, density: d })}>
                      {t.densities[i]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {group === 4 && (
            <div className="card" style={{ padding: 20 }}>
              <div className="lab">{t.groups[4]}</div>
              <div style={{ fontSize: 13, color: "var(--tx2)", marginTop: 10 }}>
                {t.resultsAt} <span className="mono" style={{ color: "var(--tx)" }}>{dataDir || settings.results_path}</span>
              </div>
              <div style={{ display: "flex", gap: 10, marginTop: 14, flexWrap: "wrap" }}>
                <button className="btn sec" onClick={exportAll}>{t.exportAll}</button>
                <button className="btn danger" onClick={() => setConfirmClear(true)}>{t.clearResults}</button>
                <button className="btn pri" onClick={toggleOffline}>
                  {settings.offline_mode ? `⚡ ${t.goOnline}` : `✈ ${t.goOffline}`}
                </button>
              </div>
              <p style={{ fontSize: 12, color: "var(--tx3)", marginTop: 12, marginBottom: 0 }}>{t.privacyLine}</p>
            </div>
          )}
        </div>
      </div>

      {confirmClear && (
        <Modal
          title={t.clearResults}
          onClose={() => setConfirmClear(false)}
          footer={
            <>
              <button className="btn ghost" onClick={() => setConfirmClear(false)}>Cancel</button>
              <button className="btn danger" onClick={clearResults}>{t.clearResults}</button>
            </>
          }
        >
          <p style={{ margin: 0, fontSize: 13.5, color: "var(--tx2)" }}>{t.clearConfirm}</p>
        </Modal>
      )}
    </div>
  );
}

function RootPath() {
  const [path, setPath] = useState<string>("—");
  useEffect(() => {
    ipc.getBootstrap().then((b) => setPath(b.root?.abs_path ?? "no folder configured")).catch(() => {});
  }, []);
  return <>{path}</>;
}
