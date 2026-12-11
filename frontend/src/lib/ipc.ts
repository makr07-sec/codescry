// Thin runtime adapter over the Tauri IPC boundary (docs/ARCHITECTURE.md:
// platform differences stay behind this file so the React tree is shared).
// In the plain web preview (npm run dev / e2e) there is no Rust shell — calls
// reject with IpcUnavailable and screens fall back to their empty states.

import { strings } from "../i18n";
import type * as T from "./types";

export class IpcUnavailable extends Error {
  constructor() {
    super(strings.common.noShell);
    this.name = "IpcUnavailable";
  }
}

export const isTauri: boolean =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri) throw new IpcUnavailable();
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export type Unlisten = () => void;

export async function listen<P>(
  event: string,
  handler: (payload: P) => void,
): Promise<Unlisten> {
  if (!isTauri) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen<P>(event, (e) => handler(e.payload));
}

// Shell version via the core `app` plugin (app::getVersion — i.e. the version in
// src-tauri/tauri.conf.json). Outside the shell there is no such value, so the
// About panel falls back to package.json baked in at build time.
export async function appVersion(): Promise<string> {
  if (!isTauri) return __APP_VERSION__;
  const { getVersion } = await import("@tauri-apps/api/app");
  return getVersion();
}

export async function assetUrl(path: string): Promise<string> {
  if (!isTauri) return path;
  const { convertFileSrc } = await import("@tauri-apps/api/core");
  return convertFileSrc(path);
}

export const ipc = {
  // the language the Rust side writes findings, logs, exports and errors in
  setLanguage: (lang: string) => call<void>("set_language", { lang }),

  // bootstrap & settings
  getBootstrap: () => call<T.Bootstrap>("get_bootstrap"),
  getSettings: () => call<T.AppSettings>("get_settings"),
  updateSettings: (settings: T.AppSettings) =>
    call<T.AppSettings>("update_settings", { settings }),
  setOfflineMode: (offline: boolean) => call<T.AppSettings>("set_offline_mode", { offline }),

  // folder & detection
  pickFolder: () => call<string | null>("pick_folder"),
  setRoot: (path: string, depth: number) =>
    call<T.DetectionResult>("set_root", { path, depth }),
  redetect: () => call<T.DetectionResult>("redetect"),

  // reads
  getDashboard: () => call<T.DashboardData>("get_dashboard"),
  getProjects: () => call<T.Project[]>("get_projects"),
  getReport: (projectId: number) => call<T.ProjectReport>("get_report", { projectId }),
  getPortfolio: () => call<T.PortfolioReport>("get_portfolio"),
  getPriorityList: (filterAxis?: string) =>
    call<T.PriorityItem[]>("get_priority_list", { filterAxis: filterAxis ?? null }),

  // findings
  resolveFinding: (findingId: number) => call<void>("resolve_finding", { findingId }),
  snoozeFinding: (findingId: number, until: number) =>
    call<void>("snooze_finding", { findingId, until }),
  reopenFinding: (findingId: number) => call<void>("reopen_finding", { findingId }),

  // model
  modelStatus: () => call<T.ModelStatus>("model_status"),
  listModels: () => call<T.ModelInfo[]>("list_models"),
  pullModel: (model: string) => call<void>("pull_model", { model }),
  deleteModel: (model: string) => call<void>("delete_model", { model }),
  testModel: () => call<string>("test_model"),

  // scanning
  startRun: (projectIds: number[], axes: string[]) =>
    call<void>("start_run", { projectIds, axes }),
  pauseRun: (paused: boolean) => call<T.RunStatus>("pause_run", { paused }),
  cancelRun: (mode: "soft" | "hard") => call<void>("cancel_run", { mode }),
  skipAxes: (projectId: number) => call<void>("skip_axes", { projectId }),
  skipProject: (projectId: number) => call<void>("skip_project", { projectId }),
  getRunStatus: () => call<T.RunStatus>("get_run_status"),

  // screenshots
  attachScreenshot: (projectId: number, path?: string) =>
    call<string | null>("attach_screenshot", { projectId, path: path ?? null }),

  // history
  getHistory: (projectId: number) => call<T.ScanRow[]>("get_history", { projectId }),
  diffScans: (projectId: number, scanA: number, scanB: number) =>
    call<T.ScanDiff>("diff_scans", { projectId, scanA, scanB }),

  // profile & ideas
  getProfile: () => call<T.Profile>("get_profile"),
  saveProfile: (profile: T.Profile) => call<T.Profile>("save_profile", { profile }),
  generateIdeas: (keepFavorites: boolean) =>
    call<T.Idea[]>("generate_ideas", { keepFavorites }),
  regenerateIdea: (idea: T.Idea, existingTitles: string[]) =>
    call<T.Idea>("regenerate_idea", { idea, existingTitles }),
  favoriteIdea: (idea: T.Idea, favorite: boolean) =>
    call<void>("favorite_idea", { idea, favorite }),
  getFavorites: () => call<T.Idea[]>("get_favorites"),

  // updates — the check downloads nothing; installUpdate runs only after a
  // click, and on success the app restarts instead of resolving
  // (src-tauri/src/update.rs)
  checkForUpdate: () => call<T.UpdateCheck>("check_for_update"),
  installUpdate: () => call<void>("install_update"),
  getUpdateResume: () => call<T.UpdateResume | null>("get_update_resume"),
  resumePendingRun: () => call<void>("resume_pending_run"),
  discardPendingRun: () => call<void>("discard_pending_run"),
  openReleasePage: (url: string) => call<void>("open_release_page", { url }),

  // feedback — opens a blank GitHub issue; nothing is attached to it.
  openFeedbackPage: () => call<void>("open_feedback_page"),

  // export & data
  exportReport: (projectId: number, format: "md" | "json") =>
    call<string | null>("export_report", { projectId, format }),
  exportPriorityList: (format: "md" | "json") =>
    call<string | null>("export_priority_list", { format }),
  exportAllData: () => call<string | null>("export_all_data"),

  // crash log — writes to a local rotating file, no network (src-tauri/src/logs.rs)
  logClientError: (error: T.ClientError) => call<void>("log_client_error", { error }),
  revealLogs: () => call<void>("reveal_logs"),
  getLogsDir: () => call<string>("get_logs_dir"),
  clearResults: () => call<void>("clear_results"),
  /** Wipes the whole local store + screenshots; resolves with the reseeded defaults. */
  resetAllData: () => call<T.AppSettings>("reset_all_data"),
  getDataDir: () => call<string>("get_data_dir"),
};
