// First-run onboarding (spec §5.1, design §04): Welcome → Folder → Model →
// Axes. Finish is blocked until the model gate reads `ready`.

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LanguageSetting } from "../components/LanguageSetting";
import { SegRadio, Stepper, Toggle } from "../components/ui";
import { strings, useI18n } from "../i18n";
import { bytes } from "../lib/format";
import { ipc, listen } from "../lib/ipc";
import { AXES, type DetectionResult, type ModelInfo, type PullProgress } from "../lib/types";
import { useApp } from "../state/AppContext";

const t = strings.onboarding;

export function Onboarding() {
  const { settings, setSettings, model, refreshModel, webPreview, toast } = useApp();
  const navigate = useNavigate();
  const { lang } = useI18n();
  const [step, setStep] = useState(0);
  const [depth, setDepth] = useState(settings.scan_depth);
  const [detection, setDetection] = useState<DetectionResult | null>(null);
  const [folderError, setFolderError] = useState<string | null>(null);
  const [axes, setAxes] = useState<string[]>(settings.axes_enabled);
  const [pull, setPull] = useState<PullProgress | null>(null);
  const [pulling, setPulling] = useState(false);
  const [models, setModels] = useState<ModelInfo[]>([]);

  useEffect(() => {
    ipc.listModels().then(setModels).catch(() => {});
  }, [lang]); // the model descriptions come in the app's language

  useEffect(() => {
    let un: (() => void) | undefined;
    listen<PullProgress>("model:pull", (p) => {
      setPull(p);
      if (p.done) {
        setPulling(false);
        if (!p.error) {
          toast({ kind: "good", text: strings.toasts.modelReady });
          refreshModel();
        }
      }
    }).then((u) => (un = u));
    return () => un?.();
  }, [refreshModel, toast]);

  const pickFolder = async () => {
    setFolderError(null);
    try {
      const path = await ipc.pickFolder();
      if (!path) return;
      const res = await ipc.setRoot(path, depth);
      setDetection(res);
    } catch (e) {
      setFolderError(webPreview ? t.webPreview : String(e));
    }
  };

  const changeDepth = async (d: number) => {
    setDepth(d);
    if (detection) {
      try {
        setDetection(await ipc.setRoot(detection.root.abs_path, d));
      } catch (e) {
        setFolderError(String(e));
      }
    }
  };

  const startPull = async () => {
    setPulling(true);
    setPull(null);
    try {
      await ipc.pullModel(settings.model);
    } catch (e) {
      setPulling(false);
      setPull({ status: "error", total: null, completed: null, done: true, error: String(e), digest: null, verified: false });
    }
  };

  const finish = async () => {
    await setSettings({ ...settings, onboarded: true, axes_enabled: axes, scan_depth: depth });
    navigate("/");
  };

  const modelReady = model?.state === "ready";
  const done = useMemo(
    () => [step > 0, detection != null, modelReady, false],
    [step, detection, modelReady],
  );
  const selectedInfo = models.find((m) => m.name === settings.model);

  const pctOf = (p: PullProgress | null) =>
    p?.total && p.completed != null ? Math.min(100, Math.round((p.completed / p.total) * 100)) : null;

  return (
    <div className="onboard-wrap">
      <div className="onboard-card">
        <div style={{ textAlign: "center", marginBottom: 22 }}>
          <div className="brand" style={{ justifyContent: "center" }}>
            <span className="glyph" aria-hidden />{strings.brand}
          </div>
          <div className="lab" style={{ color: "var(--accent)" }}>{t.kicker}</div>
        </div>
        <Stepper steps={t.steps} current={step} done={done} onJump={(i) => i < step && setStep(i)} />
        <div className="card" style={{ padding: 24, marginTop: 20 }}>
          {step === 0 && (
            <>
              <h1 style={{ fontSize: 26, fontWeight: 700, margin: "0 0 12px", letterSpacing: "-0.02em" }}>
                {t.welcomeTitle}
              </h1>
              <ul style={{ margin: 0, paddingLeft: 18, color: "var(--tx2)", fontSize: 13.5, display: "grid", gap: 6 }}>
                {t.welcomeBullets.map((b) => <li key={b}>{b}</li>)}
              </ul>
              {webPreview && (
                <div className="banner warn" style={{ marginTop: 16, fontSize: 12.5 }}>{t.webPreview}</div>
              )}
            </>
          )}
          {step === 1 && (
            <>
              <h2 style={{ fontSize: 19, margin: "0 0 6px" }}>{t.folderTitle}</h2>
              <p style={{ color: "var(--tx2)", fontSize: 13, margin: "0 0 16px" }}>{t.folderNote}</p>
              <button className="drop-target" onClick={pickFolder}>
                {detection ? (
                  <>
                    <div className="mono" style={{ color: "var(--tx)", fontSize: 12.5 }}>{detection.root.abs_path}</div>
                    <div className="mono" style={{ color: "var(--accent)", marginTop: 8, fontSize: 12 }}>
                      {t.detected(detection.projects.length)}
                    </div>
                  </>
                ) : (
                  <>⤓ {t.dropTarget}</>
                )}
              </button>
              {folderError && (
                <div className="banner" role="alert" style={{ marginTop: 12, fontSize: 12.5 }}>{folderError}</div>
              )}
              <div style={{ marginTop: 16, display: "flex", alignItems: "center", gap: 12 }}>
                <span className="flab" style={{ margin: 0 }}>{t.depthLabel}</span>
                <SegRadio
                  label={t.depthLabel}
                  value={String(depth)}
                  onChange={(v) => changeDepth(Number(v))}
                  options={t.depthOptions.map((o, i) => ({ value: String(i + 1), label: o }))}
                />
              </div>
              {detection && detection.projects.length > 0 && (
                <div style={{ marginTop: 14, display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {Object.entries(
                    detection.projects.reduce<Record<string, number>>((acc, p) => {
                      acc[p.type_id] = (acc[p.type_id] ?? 0) + 1;
                      return acc;
                    }, {}),
                  ).map(([type, n]) => (
                    <span key={type} className="chip">{type} × {n}</span>
                  ))}
                </div>
              )}
            </>
          )}
          {step === 2 && (
            <>
              <h2 style={{ fontSize: 19, margin: "0 0 6px" }}>{t.modelTitle}</h2>
              <p style={{ color: "var(--tx2)", fontSize: 13, margin: "0 0 16px" }}>{t.modelNote}</p>
              <div style={{ background: "var(--s2)", border: "1px solid var(--line)", borderRadius: 9, padding: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{settings.model}</div>
                    <div className="mono" style={{ fontSize: 11, color: "var(--tx3)", marginTop: 3 }}>
                      {selectedInfo ? t.needsRam(bytes(selectedInfo.size_bytes), selectedInfo.ram_gb) : t.localModel}
                      {" · "}
                      <span style={{ color: modelReady ? "var(--good)" : "var(--sugg)" }}>
                        {modelReady ? t.modelReady : model?.state === "engine_missing" ? t.engineNotRunning : t.modelMissing}
                      </span>
                    </div>
                  </div>
                  {!modelReady && model?.state === "not_installed" && !pulling && (
                    <button className="btn pri" onClick={startPull}>⤓ {t.downloadModel}</button>
                  )}
                  {!modelReady && (
                    <button className="btn ghost" onClick={refreshModel}>↻ {t.recheck}</button>
                  )}
                </div>
                {model?.state === "engine_missing" && (
                  <p style={{ fontSize: 12.5, color: "var(--tx2)", marginTop: 10, marginBottom: 0 }}>{t.engineMissing}</p>
                )}
                {(pulling || pull) && !pull?.done && (
                  <div style={{ marginTop: 12 }}>
                    <div className="progress-track">
                      <div style={{ width: `${pctOf(pull) ?? 8}%` }} />
                    </div>
                    <div className="mono" style={{ fontSize: 11, color: "var(--tx3)", marginTop: 6, display: "flex", justifyContent: "space-between" }}>
                      <span>{pull?.status?.includes("verifying") ? t.verifying : pull?.status ? t.pullStatus(pull.status) : t.starting}</span>
                      <span>
                        {pull?.completed != null && pull?.total ? `${bytes(pull.completed)} / ${bytes(pull.total)}` : ""}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: "var(--tx3)", marginTop: 4 }}>{t.downloadBlocksScan}</div>
                  </div>
                )}
                {pull?.error && (
                  <div className="banner" role="alert" style={{ marginTop: 12, marginBottom: 0, fontSize: 12.5 }}>
                    {pull.error} <button className="btn ghost" onClick={startPull}>{strings.common.retry}</button>
                  </div>
                )}
              </div>
            </>
          )}
          {step === 3 && (
            <>
              <h2 style={{ fontSize: 19, margin: "0 0 6px" }}>{t.axesTitle}</h2>
              <p style={{ color: "var(--tx2)", fontSize: 13, margin: "0 0 10px" }}>{t.axesNote}</p>
              {AXES.map((a) => (
                <div className="setrow" key={a}>
                  <div>
                    <div style={{ fontWeight: 500 }}>{strings.axes[a]}</div>
                    <div style={{ fontSize: 11.5, color: a === "outdated" ? "var(--sugg-text)" : "var(--tx3)" }}>
                      {a === "outdated" ? t.networkNote : strings.report.whatChecks[a]}
                    </div>
                  </div>
                  <Toggle
                    on={axes.includes(a)}
                    label={strings.axes[a]}
                    onChange={(v) => setAxes((prev) => (v ? [...prev, a] : prev.filter((x) => x !== a)))}
                  />
                </div>
              ))}
              <div className="setrow">
                <div style={{ fontWeight: 500 }}>{strings.settings.language}</div>
                <LanguageSetting />
              </div>
            </>
          )}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 16 }}>
          <button className="btn sec" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
            ◂ {t.back}
          </button>
          {step < 3 ? (
            <button
              className="btn pri"
              disabled={step === 1 && !detection && !webPreview}
              onClick={() => setStep((s) => s + 1)}
            >
              {step === 0 ? t.chooseFolder : t.next} ▸
            </button>
          ) : (
            <button className="btn pri" disabled={!modelReady} onClick={finish}>
              {t.finish}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
