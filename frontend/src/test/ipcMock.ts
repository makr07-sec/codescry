// Stand-in for src/lib/ipc.ts. The real module refuses every call outside the
// Tauri shell, which would leave each screen on its empty state — useless for
// an accessibility pass. This one answers from src/test/fixtures.ts.
//
// `state` is the knob specs turn: assign to it in beforeEach to move a screen
// onto a different branch (idle vs live run, model ready vs missing).

import type * as T from "../lib/types";
import * as fx from "./fixtures";

export const state = {
  settings: { ...fx.settings } as T.AppSettings,
  model: { ...fx.modelReady } as T.ModelStatus,
  run: { ...fx.runIdle } as T.RunStatus,
  projects: fx.projects as T.Project[],
};

/** Restore every fixture to its default. Call from beforeEach. */
export function resetIpcState(): void {
  state.settings = { ...fx.settings };
  state.model = { ...fx.modelReady };
  state.run = { ...fx.runIdle };
  state.projects = fx.projects;
}

export class IpcUnavailable extends Error {
  constructor() {
    super("Codescry's engine runs in the desktop shell.");
    this.name = "IpcUnavailable";
  }
}

// Specs render the shared UI, not the shell: `false` keeps AppContext off the
// Tauri event bus and the launch-time update check.
export const isTauri = false;

export type Unlisten = () => void;

export async function listen<P>(_event: string, _handler: (payload: P) => void): Promise<Unlisten> {
  return () => {};
}

export async function appVersion(): Promise<string> {
  // Matches fixtures.settings.last_seen_version, so "What's new" stays shut and
  // screens under test are not covered by a modal.
  return "0.1.0";
}

export async function assetUrl(path: string): Promise<string> {
  return path;
}

const notImplemented = async () => {
  throw new IpcUnavailable();
};

export const ipc = {
  getBootstrap: async () => ({ settings: state.settings, root: fx.dashboard.root, project_count: state.projects.length }),
  getSettings: async () => state.settings,
  updateSettings: async (settings: T.AppSettings) => (state.settings = settings),
  setOfflineMode: async (offline: boolean) => (state.settings = { ...state.settings, offline_mode: offline }),

  pickFolder: async () => null,
  setRoot: notImplemented,
  redetect: notImplemented,

  getDashboard: async () => fx.dashboard,
  getProjects: async () => state.projects,
  getReport: async () => fx.report,
  getPortfolio: async () => fx.portfolio,
  getPriorityList: async () => fx.portfolio.priority,

  resolveFinding: async () => {},
  snoozeFinding: async () => {},
  reopenFinding: async () => {},

  modelStatus: async () => state.model,
  listModels: async () => [],
  pullModel: async () => {},
  deleteModel: async () => {},
  testModel: async () => "ok",

  startRun: async () => {},
  pauseRun: async () => state.run,
  cancelRun: async () => {},
  skipAxes: async () => {},
  skipProject: async () => {},
  getRunStatus: async () => state.run,

  attachScreenshot: async () => null,

  getHistory: async () => fx.scans,
  diffScans: async () => fx.scanDiff,

  getProfile: async () => fx.profile,
  saveProfile: async (profile: T.Profile) => profile,
  generateIdeas: async () => fx.ideas,
  regenerateIdea: async (idea: T.Idea) => idea,
  favoriteIdea: async () => {},
  getFavorites: async () => fx.ideas.filter((i) => i.is_favorite),

  checkForUpdate: async () => ({
    available: false,
    current_version: "0.1.0",
    latest_version: "0.1.0",
    release_url: null,
    notes: null,
    skipped_offline: false,
    store_managed: false,
    error: null,
  }),
  installUpdate: async () => {},
  getUpdateResume: async (): Promise<T.UpdateResume | null> => null,
  resumePendingRun: async () => {},
  discardPendingRun: async () => {},
  openReleasePage: async () => {},
  openFeedbackPage: async () => {},

  exportReport: async () => null,
  exportPriorityList: async () => null,
  exportAllData: async () => null,

  logClientError: async () => {},
  revealLogs: async () => {},
  getLogsDir: async () => "/home/dev/.local/share/codescry/logs",
  clearResults: async () => {},
  resetAllData: async () => state.settings,
  getDataDir: async () => "/home/dev/.local/share/codescry",
};
