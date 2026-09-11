import { describe, expect, it } from "vitest";
import { DEFAULT_FLAGS, withFlagDefaults, type AppSettings } from "./types";

const base: AppSettings = {
  onboarded: true,
  axes_enabled: ["missing"],
  offline_mode: false,
  theme: "dark",
  density: "comfortable",
  scan_depth: 1,
  model: "gemma3:4b",
  engine_url: "http://127.0.0.1:11434",
  results_path: "",
  last_seen_version: "",
  flags: DEFAULT_FLAGS,
};

describe("feature flags", () => {
  it("defaults every Post-MVP gate to off", () => {
    expect(DEFAULT_FLAGS).toEqual({ multi_root: false, auto_capture: false });
  });

  it("backfills settings written before the flags existed", () => {
    const legacy = { ...base } as Partial<AppSettings>;
    delete legacy.flags;
    expect(withFlagDefaults(legacy as AppSettings).flags).toEqual(DEFAULT_FLAGS);
  });

  it("keeps flags the user turned on and fills only what is missing", () => {
    const partial = { ...base, flags: { auto_capture: true } as AppSettings["flags"] };
    expect(withFlagDefaults(partial).flags).toEqual({ multi_root: false, auto_capture: true });
  });

  it("leaves the rest of the settings untouched", () => {
    expect(withFlagDefaults(base)).toEqual(base);
  });
});
