// Global app state: settings (theme/density applied to <html>), model gate,
// live run status (events), toasts, and the run-picker launcher.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ipc, isTauri, listen } from "../lib/ipc";
import type { AppSettings, ModelStatus, RunStatus } from "../lib/types";

export interface Toast {
  id: number;
  kind: "info" | "good" | "err";
  text: string;
  actionLabel?: string;
  onAction?: () => void;
  sticky?: boolean;
}

export interface PickerPreset {
  projectIds?: number[];
  axis?: string | null; // null = all axes
}

interface AppCtx {
  ready: boolean;
  webPreview: boolean;
  settings: AppSettings;
  setSettings: (s: AppSettings) => Promise<void>;
  refreshSettings: () => Promise<void>;
  model: ModelStatus | null;
  refreshModel: () => Promise<void>;
  run: RunStatus | null;
  refreshRun: () => Promise<void>;
  toasts: Toast[];
  toast: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: number) => void;
  picker: PickerPreset | null;
  openPicker: (preset?: PickerPreset) => void;
  closePicker: () => void;
  dataVersion: number;
  bumpData: () => void;
}

const defaultSettings: AppSettings = {
  onboarded: false,
  axes_enabled: ["missing", "feature", "outdated", "ui", "bloat"],
  offline_mode: false,
  theme: "dark",
  density: "comfortable",
  scan_depth: 1,
  model: "gemma3:4b",
  engine_url: "http://127.0.0.1:11434",
  results_path: "",
};

const Ctx = createContext<AppCtx | null>(null);

function applyAppearance(settings: AppSettings) {
  const root = document.documentElement;
  const theme =
    settings.theme === "system"
      ? window.matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark"
      : settings.theme;
  root.setAttribute("data-theme", theme);
  root.setAttribute("data-density", settings.density);
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setSettingsState] = useState<AppSettings>(defaultSettings);
  const [model, setModel] = useState<ModelStatus | null>(null);
  const [run, setRun] = useState<RunStatus | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [picker, setPicker] = useState<PickerPreset | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const toastId = useRef(1);

  const toast = useCallback((t: Omit<Toast, "id">) => {
    const id = toastId.current++;
    setToasts((prev) => [...prev.slice(-3), { ...t, id }]);
    if (!t.sticky) {
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((x) => x.id !== id));
      }, 4000);
    }
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const refreshModel = useCallback(async () => {
    try {
      setModel(await ipc.modelStatus());
    } catch {
      setModel(null);
    }
  }, []);

  const refreshRun = useCallback(async () => {
    try {
      setRun(await ipc.getRunStatus());
    } catch {
      setRun(null);
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const s = await ipc.getSettings();
      setSettingsState(s);
      applyAppearance(s);
    } catch {
      applyAppearance(defaultSettings);
    }
  }, []);

  const setSettings = useCallback(async (s: AppSettings) => {
    setSettingsState(s);
    applyAppearance(s);
    try {
      await ipc.updateSettings(s);
    } catch {
      // web preview — appearance still applies locally
    }
  }, []);

  const bumpData = useCallback(() => setDataVersion((v) => v + 1), []);

  useEffect(() => {
    let unsubs: Array<() => void> = [];
    (async () => {
      await refreshSettings();
      await Promise.all([refreshModel(), refreshRun()]);
      if (isTauri) {
        unsubs = await Promise.all([
          listen<RunStatus>("run:status", (status) => setRun(status)),
          listen<string>("run:finished", () => {
            setDataVersion((v) => v + 1);
          }),
        ]);
      }
      setReady(true);
    })();
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [refreshSettings, refreshModel, refreshRun]);

  // System theme follows OS changes.
  useEffect(() => {
    if (settings.theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => applyAppearance(settings);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [settings]);

  const value = useMemo<AppCtx>(
    () => ({
      ready,
      webPreview: !isTauri,
      settings,
      setSettings,
      refreshSettings,
      model,
      refreshModel,
      run,
      refreshRun,
      toasts,
      toast,
      dismissToast,
      picker,
      openPicker: (preset?: PickerPreset) => setPicker(preset ?? {}),
      closePicker: () => setPicker(null),
      dataVersion,
      bumpData,
    }),
    [ready, settings, setSettings, refreshSettings, model, refreshModel, run, refreshRun, toasts, toast, dismissToast, picker, dataVersion, bumpData],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp outside AppProvider");
  return ctx;
}
