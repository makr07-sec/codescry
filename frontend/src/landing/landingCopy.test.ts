import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { en } from "../i18n/en";

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const landing = readFileSync(resolve(frontend, "landing.html"), "utf-8");
const legal = {
  "privacy.html": readFileSync(resolve(frontend, "privacy.html"), "utf-8"),
  "terms.html": readFileSync(resolve(frontend, "terms.html"), "utf-8"),
  "PRIVACY.md": readFileSync(resolve(frontend, "../PRIVACY.md"), "utf-8"),
  "TERMS.md": readFileSync(resolve(frontend, "../TERMS.md"), "utf-8"),
};
const docs = Object.fromEntries(
  ["USER_GUIDE.md", "USER_GUIDE.de.md", "REQUIREMENTS.md", "REQUIREMENTS.de.md", "STORE_LISTING.md"].map((f) => [
    f,
    readFileSync(resolve(frontend, "../docs", f), "utf-8"),
  ]),
);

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

  it("legal texts say the outbound requests are on by default, never opt-in", () => {
    for (const [name, text] of Object.entries(legal)) {
      expect(text, name).not.toMatch(/opt-in|leave registry checks off/i);
      expect(text, name).toMatch(/on by default/);
    }
  });

  it("legal texts describe the update check the app makes", () => {
    for (const [name, text] of Object.entries(legal)) {
      expect(text, name).not.toMatch(/api\.github\.com|go get it yourself/);
      expect(text, name).toMatch(/Install update/);
    }
    for (const name of ["privacy.html", "PRIVACY.md", "TERMS.md"] as const) {
      expect(legal[name], name).toContain("codescry-downloads/releases/latest/download/latest.json");
    }
  });

  it("guide, requirements and store listing never call the network use optional", () => {
    for (const [name, text] of Object.entries(docs)) {
      expect(text, name).not.toMatch(/opt-in|(both|all) optional|use is optional|(beide|alle|nur)\s+freiwillig/i);
    }
  });

  it("lists java among the detected project types", () => {
    expect(landing).toMatch(/DETECTS → [^<]*· java</);
  });
});
