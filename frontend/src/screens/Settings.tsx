// Settings (spec §5.10, design §13): folders, axes, on-device model,
// appearance, data & privacy. Everything reinforces "local".

import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LanguageSetting } from "../components/LanguageSetting";
import { Modal, SegRadio, Toggle } from "../components/ui";
import { strings, useI18n } from "../i18n";
import { bytes } from "../lib/format";
import { appVersion, ipc, isTauri, listen } from "../lib/ipc";
import { AXES, type FeatureFlags, type ModelInfo, type PullProgress, type UpdateCheck } from "../lib/types";
import { useApp } from "../state/AppContext";

const t = strings.settings;
const a = strings.about;
const u = strings.updates;

export function Settings() {
  const { settings, flags, setSettings, refreshSettings, model, refreshModel, toast, bumpData, updateInstall, installUpdate } =
    useApp();
  const navigate = useNavigate();
  const { lang, setPreference } = useI18n();
  const [group, setGroup] = useState(0);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [pull, setPull] = useState<PullProgress | null>(null);
  const [pullTarget, setPullTarget] = useState<string | null>(null);
  // The pull events carry no model name, so remember which one we started.
  const pullTargetRef = useRef<string | null>(null);
  // A model whose last download failed or never verified stays un-activatable.
  const [pullFail, setPullFail] = useState<{ model: string; message: string; digest: string | null } | null>(null);
  const [pullOk, setPullOk] = useState<{ model: string; digest: string | null } | null>(null);
  const [testResult, setTestResult] = useState<"pass" | "fail" | "running" | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [dataDir, setDataDir] = useState(settings.results_path);
  const [logsDir, setLogsDir] = useState("");
  const [version, setVersion] = useState<string | null>(null);
  const [update, setUpdate] = useState<UpdateCheck | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const loadModels = () => ipc.listModels().then(setModels).catch(() => {});
  useEffect(() => {
    ipc.getDataDir().then(setDataDir).catch(() => {});
    ipc.getLogsDir().then(setLogsDir).catch(() => {});
    appVersion().then(setVersion).catch(() => setVersion(null));
  }, []);

  useEffect(() => {
    loadModels();
  }, [lang]); // the model descriptions come in the app's language

  useEffect(() => {
    let un: (() => void) | undefined;
    listen<PullProgress>("model:pull", (p) => {
      setPull(p);
      if (!p.done) return;
      const name = pullTargetRef.current;
      pullTargetRef.current = null;
      setPullTarget(null);
      if (!name) {
        // A pull this screen didn't start (onboarding, or we remounted
        // mid-download): nothing to attribute to a card, but the installed
        // list may have moved under us.
        if (!p.error && p.verified) {
          refreshModel();
          loadModels();
        }
        return;
      }
      // Unverified counts as failed: an incomplete pull must never activate.
      if (p.error || !p.verified) {
        setPullOk(null);
        setPullFail({ model: name, message: p.error ?? t.modelPullUnverified, digest: p.digest });
        toast({ kind: "err", text: strings.toasts.modelPullFailed });
        return;
      }
      setPullFail(null);
      setPullOk({ model: name, digest: p.digest });
      toast({ kind: "good", text: strings.toasts.modelReady });
      refreshModel();
      loadModels();
    }).then((u) => (un = u));
    return () => un?.();
  }, [refreshModel, toast]);

  // Manual re-run of the launch check (features.md §13). The check downloads
  // nothing; "Install update" below is what fetches and installs.
  const checkUpdate = async () => {
    setCheckingUpdate(true);
    try {
      setUpdate(await ipc.checkForUpdate());
    } catch {
      setUpdate(null);
      toast({ kind: "err", text: u.failed });
    } finally {
      setCheckingUpdate(false);
    }
  };

  const openRelease = (url: string) => {
    ipc.openReleasePage(url).catch((e) => toast({ kind: "err", text: String(e) }));
  };

  const updateMsg = !update
    ? null
    : update.store_managed
      ? u.store
      : update.skipped_offline
        ? u.offline
        : update.error
          ? u.failed
          : update.available && update.latest_version
            ? u.available(update.latest_version)
            : u.upToDate(update.current_version);

  const relink = async () => {
    try {
      const path = await ipc.pickFolder();
      if (!path) return;
      await ipc.setRoot(path, settings.scan_depth);
      bumpData();
      toast({ kind: "good", text: t.folderSet(path) });
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const setFlag = async (key: keyof FeatureFlags, on: boolean) => {
    await setSettings({ ...settings, flags: { ...flags, [key]: on } });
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
    if (pullFail?.model === name) {
      toast({ kind: "err", text: t.modelPullBlocked });
      return;
    }
    await setSettings({ ...settings, model: name });
    await refreshModel();
  };

  const pullModel = async (name: string) => {
    pullTargetRef.current = name;
    setPullTarget(name);
    setPull(null);
    setPullFail(null);
    setPullOk(null);
    try {
      await ipc.pullModel(name);
    } catch (e) {
      pullTargetRef.current = null;
      setPullTarget(null);
      setPullFail({ model: name, message: String(e), digest: null });
      toast({ kind: "err", text: strings.toasts.modelPullFailed });
    }
  };

  const deleteModel = async (name: string) => {
    try {
      await ipc.deleteModel(name);
      // The partial copy is gone, so clear the block that pointed at it.
      if (pullFail?.model === name) setPullFail(null);
      if (pullOk?.model === name) setPullOk(null);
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
      toast({ kind: "good", text: t.resultsCleared });
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  // Full wipe (PRIVACY.md): store + screenshots + crash logs, then onboarding.
  const resetAll = async () => {
    setConfirmReset(false);
    try {
      await ipc.resetAllData();
      // The language choice is the one thing kept outside the database.
      setPreference("system");
      // Pick up the reseeded defaults — onboarded: false sends the app to /welcome.
      await refreshSettings();
      bumpData();
      toast({ kind: "good", text: strings.toasts.resetDone });
      navigate("/welcome");
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  // Opens the local crash-log folder in the OS file manager. The path comes
  // from the Rust side, never the webview (src-tauri/src/logs.rs).
  const revealLogs = async () => {
    try {
      await ipc.revealLogs();
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const exportAll = async () => {
    try {
      const path = await ipc.exportAllData();
      if (path) toast({ kind: "good", text: strings.toasts.exported(path) });
    } catch (e) {
      toast({ kind: "err", text: String(e) });
    }
  };

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ kind: "good", text: a.copied });
    } catch {
      toast({ kind: "err", text: a.copyFailed });
    }
  };

  // Blank GitHub issue in the system browser — the user writes it, we attach nothing.
  const sendFeedback = () => {
    ipc.openFeedbackPage().catch(() => toast({ kind: "err", text: a.feedbackFailed }));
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
        <nav style={{ display: "grid", gap: 3, position: "sticky", top: 0 }} aria-label={t.groupsLabel}>
          {t.groups.map((g, i) => (
            <button
              key={g}
              className={`axnav ${group === i ? "on" : ""}`}
              onClick={() => setGroup(i)}
              aria-current={group === i ? "true" : undefined}
            >
              {g}
            </button>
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
                <SegRadio
                  label={t.scanDepth}
                  value={String(settings.scan_depth)}
                  onChange={(v) => setDepth(Number(v))}
                  options={[
                    { value: "1", label: t.depthTop },
                    { value: "2", label: t.depthTwo },
                  ]}
                />
              </div>
              {flags.multi_root && (
                <div className="setrow">
                  <div>
                    <div style={{ fontWeight: 500 }}>
                      {t.multiRootPreview}{' '}
                      <span className="chip mono" style={{ fontSize: 9, letterSpacing: "0.1em" }}>{t.previewChip}</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: "var(--tx3)" }}>{t.multiRootPreviewNote}</div>
                  </div>
                </div>
              )}
              <div className="setrow">
                <div style={{ fontWeight: 500 }}>{t.rerunOnboarding}</div>
                <button
                  className="btn ghost"
                  onClick={async () => {
                    await setSettings({ ...settings, onboarded: false });
                    navigate("/welcome");
                  }}
                >
                  ▸ {t.start}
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
                    <div style={{ fontWeight: 500 }}>{strings.axes[a]}</div>
                    {a === "outdated" && (
                      <div style={{ fontSize: 11.5, color: "var(--sugg-text)" }}>{t.outdatedNetWarn}</div>
                    )}
                  </div>
                  <Toggle
                    on={settings.axes_enabled.includes(a)}
                    label={strings.axes[a]}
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
                <div className="banner warn" style={{ marginTop: 12, fontSize: 12.5 }}>{strings.onboarding.engineMissing}</div>
              )}
              <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
                {models.map((m) => {
                  const isActive = m.name === settings.model;
                  const isPulling = pullTarget === m.name && pull && !pull.done;
                  const failed = pullFail?.model === m.name ? pullFail : null;
                  const ok = pullOk?.model === m.name ? pullOk : null;
                  return (
                    <div key={m.name} style={{ padding: 14, background: "var(--s2)", border: `1px solid ${isActive ? "var(--accent)" : "var(--line)"}`, borderRadius: 9 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                        <div>
                          <div style={{ fontWeight: 600 }}>
                            {m.name} {isActive && <span className="chip" style={{ color: "var(--accent)" }}>{t.active}</span>}
                            {m.vision && <span className="chip" title={t.visionTitle}>{t.vision}</span>}
                          </div>
                          <div className="mono" style={{ fontSize: 11, color: "var(--tx3)", marginTop: 3 }}>
                            {bytes(m.size_bytes)} · {t.needsRam(m.ram_gb)} ·{" "}
                            <span style={{ color: m.installed ? "var(--good)" : "var(--tx3)" }}>
                              {m.installed ? t.installed : t.notInstalled}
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
                            <button
                              className="btn sec"
                              disabled={failed != null}
                              title={failed ? t.modelPullBlocked : undefined}
                              onClick={() => switchModel(m.name)}
                            >
                              {t.switchModel}
                            </button>
                          )}
                          {(!m.installed || failed) && (
                            <button className="btn sec" disabled={pullTarget != null || model?.state === "engine_missing"} onClick={() => pullModel(m.name)}>
                              ⤓ {failed ? t.retryDownload : t.download}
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
                            {pull?.status?.includes("verifying")
                              ? strings.onboarding.verifying
                              : pull?.status
                                ? strings.onboarding.pullStatus(pull.status)
                                : ""}
                            {pullPct != null ? ` · ${pullPct}%` : ""}
                          </div>
                          {pull?.digest && (
                            <div className="mono" style={{ fontSize: 10.5, color: "var(--tx3)", marginTop: 2 }} title={pull.digest}>
                              {t.modelDigest} {shortDigest(pull.digest)}
                            </div>
                          )}
                        </div>
                      )}
                      {ok && (
                        <div style={{ marginTop: 10, fontSize: 12, color: "var(--good)" }}>
                          ✓ {t.modelVerified}
                          {ok.digest && (
                            <div className="mono" style={{ fontSize: 10.5, color: "var(--tx3)", marginTop: 2 }} title={ok.digest}>
                              {t.modelDigest} {shortDigest(ok.digest)}
                            </div>
                          )}
                        </div>
                      )}
                      {failed && (
                        <div className="banner" role="alert" style={{ marginTop: 10, marginBottom: 0, display: "block", fontSize: 12.5 }}>
                          <strong>{t.modelPullFailed}</strong>
                          <div style={{ color: "var(--tx2)", marginTop: 3 }}>{failed.message}</div>
                          {failed.digest && (
                            <div className="mono" style={{ fontSize: 10.5, color: "var(--tx3)", marginTop: 3 }} title={failed.digest}>
                              {t.modelDigest} {shortDigest(failed.digest)}
                            </div>
                          )}
                          <div style={{ color: "var(--tx2)", marginTop: 5 }}>{t.modelPullBlocked}</div>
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
                <SegRadio
                  label={t.theme}
                  value={settings.theme}
                  onChange={(theme) => setSettings({ ...settings, theme })}
                  options={(["dark", "light", "system"] as const).map((th, i) => ({ value: th, label: t.themes[i] }))}
                />
              </div>
              <div className="setrow">
                <div style={{ fontWeight: 500 }}>{t.density}</div>
                <SegRadio
                  label={t.density}
                  value={settings.density}
                  onChange={(density) => setSettings({ ...settings, density })}
                  options={(["compact", "comfortable"] as const).map((d, i) => ({ value: d, label: t.densities[i] }))}
                />
              </div>
              <div className="setrow">
                <div style={{ fontWeight: 500 }}>{t.language}</div>
                <LanguageSetting />
              </div>
            </div>
          )}

          {group === 4 && (
            <div className="card" style={{ padding: 20 }}>
              <div className="lab">{t.groups[4]}</div>
              <div style={{ fontSize: 13, color: "var(--tx2)", marginTop: 10 }}>
                {t.resultsAt} <span className="mono" style={{ color: "var(--tx)" }}>{dataDir || settings.results_path}</span>
              </div>
              <div style={{ fontSize: 13, color: "var(--tx2)", marginTop: 6 }}>
                {t.logsAt} <span className="mono" style={{ color: "var(--tx)" }}>{logsDir || "—"}</span>
              </div>
              <div style={{ display: "flex", gap: 10, marginTop: 14, flexWrap: "wrap" }}>
                <button className="btn sec" onClick={exportAll}>{t.exportAll}</button>
                <button className="btn sec" onClick={revealLogs} disabled={!isTauri}>{t.revealLogs}</button>
                <button className="btn danger" onClick={() => setConfirmClear(true)}>{t.clearResults}</button>
                <button className="btn danger" onClick={() => setConfirmReset(true)}>{t.resetAll}</button>
                <button className="btn pri" onClick={toggleOffline}>
                  {settings.offline_mode ? `⚡ ${t.goOnline}` : `✈ ${t.goOffline}`}
                </button>
              </div>
              <p style={{ fontSize: 12, color: "var(--tx3)", marginTop: 12, marginBottom: 0 }}>{t.resetFootprint}</p>
              <p style={{ fontSize: 12, color: "var(--tx3)", marginTop: 8, marginBottom: 0 }}>{t.logsNote}</p>
              <p style={{ fontSize: 12, color: "var(--tx3)", marginTop: 8, marginBottom: 0 }}>{t.privacyLine}</p>
            </div>
          )}

          {group === 5 && (
            <div className="card" style={{ padding: 20 }}>
              <div className="lab">{t.groups[5]}</div>
              <p style={{ fontSize: 12.5, color: "var(--tx3)", margin: "8px 0 4px" }}>{t.flagsNote}</p>
              <div className="setrow">
                <div>
                  <div style={{ fontWeight: 500 }}>{t.flagMultiRoot}</div>
                  <div style={{ fontSize: 11.5, color: "var(--tx3)" }}>{t.flagMultiRootNote}</div>
                </div>
                <Toggle on={flags.multi_root} label={t.flagMultiRoot} onChange={(v) => setFlag("multi_root", v)} />
              </div>
              <div className="setrow">
                <div>
                  <div style={{ fontWeight: 500 }}>{t.flagAutoCapture}</div>
                  <div style={{ fontSize: 11.5, color: "var(--tx3)" }}>{t.flagAutoCaptureNote}</div>
                </div>
                <Toggle on={flags.auto_capture} label={t.flagAutoCapture} onChange={(v) => setFlag("auto_capture", v)} />
              </div>
            </div>
          )}

          {group === 6 && (
            <div className="card" style={{ padding: 20 }}>
              <div className="lab">{t.groups[6]}</div>
              <div style={{ fontWeight: 600, fontSize: 15, marginTop: 10 }}>{a.title}</div>
              <div style={{ fontSize: 12.5, color: "var(--tx3)", marginTop: 3 }}>{a.tagline}</div>

              <dl style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "8px 16px", margin: "18px 0 0", fontSize: 13 }}>
                <dt style={{ color: "var(--tx3)" }}>{a.version}</dt>
                <dd className="mono" style={{ margin: 0, color: "var(--tx)" }}>
                  {version ?? a.versionUnknown}
                  {!isTauri && <span className="chip" style={{ marginLeft: 8 }}>{a.devBuild}</span>}
                </dd>

                <dt style={{ color: "var(--tx3)" }}>{a.activeModel}</dt>
                <dd className="mono" style={{ margin: 0, color: "var(--tx)" }}>
                  {settings.model || a.noModel}
                  {model && (
                    <span style={{ color: model.state === "ready" ? "var(--good)" : "var(--tx3)" }}> · {model.state === "ready" ? t.ready : model.state === "engine_missing" ? t.engineOff : t.notInstalled}</span>
                  )}
                </dd>

                <dt style={{ color: "var(--tx3)" }}>{a.engineLabel}</dt>
                <dd className="mono" style={{ margin: 0, color: "var(--tx2)" }}>
                  {settings.engine_url}
                  {model?.engine_version ? ` · v${model.engine_version}` : model ? ` · ${a.engineOff}` : ""}
                </dd>

                <dt style={{ color: "var(--tx3)" }}>{a.license}</dt>
                <dd style={{ margin: 0, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", color: "var(--tx2)" }}>
                  <span>{a.licenseLine}</span>
                  <button className="btn ghost" onClick={() => copyLink(a.licenseUrl)}>⧉ {a.copyRepo}</button>
                </dd>

                <dt style={{ color: "var(--tx3)" }}>{a.terms}</dt>
                <dd style={{ margin: 0, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", color: "var(--tx2)" }}>
                  <span>{a.termsLine}</span>
                  <button className="btn ghost" onClick={() => copyLink(a.termsUrl)}>⧉ {a.copyRepo}</button>
                </dd>

                <dt style={{ color: "var(--tx3)" }}>{a.feedback}</dt>
                <dd style={{ margin: 0, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <button className="btn sec" onClick={sendFeedback}>↗ {a.feedbackCta}</button>
                  <button className="btn ghost" onClick={() => copyLink(a.feedbackUrl)}>⧉ {a.copyRepo}</button>
                  <span style={{ flexBasis: "100%", fontSize: 12, color: "var(--tx3)" }}>{a.feedbackLine}</span>
                </dd>

                <dt style={{ color: "var(--tx3)" }}>{u.label}</dt>
                <dd style={{ margin: 0, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <button className="btn ghost" onClick={checkUpdate} disabled={checkingUpdate || !isTauri}>
                    ⟳ {checkingUpdate ? u.checking : u.check}
                  </button>
                  {updateMsg && <span style={{ color: "var(--tx2)" }}>{updateMsg}</span>}
                  {update?.available && (
                    <button className="btn pri" onClick={installUpdate} disabled={updateInstall.phase !== "idle" || settings.offline_mode}>
                      ↓ {u.installCta}
                    </button>
                  )}
                  {update?.available && update.release_url && (
                    <button className="btn ghost" onClick={() => openRelease(update.release_url as string)}>↗ {u.download}</button>
                  )}
                </dd>
              </dl>

              <p style={{ fontSize: 12, color: "var(--tx3)", marginTop: 14, marginBottom: 0 }}>{update?.store_managed ? u.storeNote : u.note}</p>

              <p style={{ fontSize: 12, color: "var(--tx3)", marginTop: 16, marginBottom: 0 }}>{a.localLine}</p>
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
              <button className="btn ghost" onClick={() => setConfirmClear(false)}>{strings.common.cancel}</button>
              <button className="btn danger" onClick={clearResults}>{t.clearResults}</button>
            </>
          }
        >
          <p style={{ margin: 0, fontSize: 13.5, color: "var(--tx2)" }}>{t.clearConfirm}</p>
        </Modal>
      )}

      {confirmReset && (
        <Modal
          title={t.resetAll}
          onClose={() => setConfirmReset(false)}
          footer={
            <>
              <button className="btn ghost" onClick={() => setConfirmReset(false)}>{strings.common.cancel}</button>
              <button className="btn danger" onClick={resetAll}>{t.resetConfirmCta}</button>
            </>
          }
        >
          <p style={{ margin: 0, fontSize: 13.5, color: "var(--tx2)" }}>{t.resetConfirm}</p>
          <p style={{ margin: "10px 0 0", fontSize: 13.5, color: "var(--crit)" }}>{t.resetIrreversible}</p>
          <p style={{ margin: "10px 0 0", fontSize: 12.5, color: "var(--tx3)" }}>
            {t.resultsAt} <span className="mono" style={{ color: "var(--tx2)" }}>{dataDir || settings.results_path}</span>
          </p>
        </Modal>
      )}
    </div>
  );
}

// sha256:<64 hex> is unreadable in a card — show the head, full value on hover.
function shortDigest(digest: string) {
  const hex = digest.startsWith("sha256:") ? digest.slice(7) : digest;
  return hex.length > 20 ? `${hex.slice(0, 12)}…${hex.slice(-6)}` : hex;
}

function RootPath() {
  const [path, setPath] = useState<string>("—");
  useEffect(() => {
    ipc.getBootstrap().then((b) => setPath(b.root?.abs_path ?? t.noFolderConfigured)).catch(() => {});
  }, []);
  return <>{path}</>;
}
