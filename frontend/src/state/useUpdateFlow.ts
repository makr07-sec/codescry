// The in-app update (features.md §13): the "Install update" click, its progress,
// and what the launch after it has to say. Kept out of AppContext so the
// decisions can be tested without the desktop shell.

import { useCallback, useEffect, useRef, useState } from "react";
import { strings } from "../i18n";
import { ipc, isTauri, listen } from "../lib/ipc";
import type { UpdateProgress, UpdateResume } from "../lib/types";

export interface UpdateInstall {
  phase: "idle" | "downloading" | "installing" | "failed";
  downloaded: number;
  /** Size of the download, once the server has said. */
  total: number | null;
  error: string | null;
  /** A run was going when the update started — it is paused for it. */
  pausedRun: boolean;
}

export const UPDATE_IDLE: UpdateInstall = {
  phase: "idle",
  downloaded: 0,
  total: null,
  error: null,
  pausedRun: false,
};

/**
 * What to do with the note an update left behind:
 * - `offer`: a run was interrupted and its projects still exist — ask.
 * - `installed`: nothing to continue, but the update went in — say so once.
 * - `stale`: neither (the update never finished and no run is waiting) — drop it.
 */
export function afterUpdate(note: UpdateResume | null): "nothing" | "offer" | "installed" | "stale" {
  if (!note) return "nothing";
  if (note.projects > 0) return "offer";
  return note.updated ? "installed" : "stale";
}

/** Applies a progress event; late events never reopen a closed or failed dialog. */
export function withProgress(state: UpdateInstall, p: UpdateProgress): UpdateInstall {
  if (state.phase === "idle" || state.phase === "failed") return state;
  return { ...state, phase: p.phase, downloaded: p.downloaded, total: p.total ?? state.total };
}

type Notify = (t: { kind: "info" | "good" | "err"; text: string; sticky?: boolean }) => void;

export function useUpdateFlow(ready: boolean, runActive: boolean, toast: Notify) {
  const [install, setInstall] = useState<UpdateInstall>(UPDATE_IDLE);
  const [resume, setResume] = useState<UpdateResume | null>(null);
  const busy = useRef(false);

  const loadResume = useCallback(async () => {
    try {
      const note = await ipc.getUpdateResume();
      const next = afterUpdate(note);
      if (next === "offer") {
        setResume(note);
        return;
      }
      setResume(null);
      if (next === "nothing") return;
      if (next === "installed" && note) {
        toast({ kind: "good", sticky: true, text: strings.updates.installed(note.current_version) });
      }
      await ipc.discardPendingRun();
    } catch {
      // Web preview, or the store is busy — nothing to offer.
    }
  }, [toast]);

  // Once per launch: did an update just go in, and is a run waiting?
  const asked = useRef(false);
  useEffect(() => {
    if (!ready || !isTauri || asked.current) return;
    asked.current = true;
    void loadResume();
  }, [ready, loadResume]);

  useEffect(() => {
    if (!isTauri) return;
    let off: (() => void) | undefined;
    let gone = false;
    void listen<UpdateProgress>("update:progress", (p) => setInstall((s) => withProgress(s, p))).then((u) => {
      if (gone) u();
      else off = u;
    });
    return () => {
      gone = true;
      off?.();
    };
  }, []);

  // Resolves only on failure: a successful install ends with the app restarting.
  const installUpdate = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    setInstall({ ...UPDATE_IDLE, phase: "downloading", pausedRun: runActive });
    ipc
      .installUpdate()
      .catch((e) => {
        setInstall((s) => ({ ...s, phase: "failed", error: String(e) }));
        // A run that was stopped for the install is offered again right away.
        void loadResume();
      })
      .finally(() => {
        busy.current = false;
      });
  }, [runActive, loadResume]);

  const closeUpdate = useCallback(() => setInstall(UPDATE_IDLE), []);

  /** Starts the interrupted run; `true` once it is running. */
  const resumeRun = useCallback(async () => {
    try {
      await ipc.resumePendingRun();
      setResume(null);
      return true;
    } catch (e) {
      toast({ kind: "err", text: String(e) });
      // The note may be gone (its projects were removed) — re-read it.
      void loadResume();
      return false;
    }
  }, [toast, loadResume]);

  const discardRun = useCallback(async () => {
    try {
      await ipc.discardPendingRun();
    } catch {
      // Nothing to discard is as good as discarded.
    }
    setResume(null);
  }, []);

  return { updateInstall: install, installUpdate, closeUpdate, updateResume: resume, resumeRun, discardRun };
}
