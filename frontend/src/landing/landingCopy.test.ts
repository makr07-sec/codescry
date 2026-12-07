import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { en } from "../i18n/en";

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const landing = readFileSync(resolve(frontend, "landing.html"), "utf-8");

describe("landing and app copy matches the app", () => {
  // offline_mode defaults to false: registry lookups run until "Go fully offline" is on.
  it("never calls the registry lookups opt-in", () => {
    for (const text of [landing, en.settings.privacyLine, en.about.localLine]) {
      expect(text).not.toMatch(/opt-in|only if you allow|when you enable it/i);
    }
  });

  it("names the update check wherever the landing page lists outbound requests", () => {
    expect(landing).not.toMatch(/network is touched once|only outbound request Codescry ever/);
    expect(landing.match(/once-per-launch update check/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });

  it("lists java among the detected project types", () => {
    expect(landing).toMatch(/DETECTS → [^<]*· java</);
  });
});
