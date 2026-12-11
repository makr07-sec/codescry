import { readFileSync } from "node:fs";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../lib/ipc", () => import("../test/ipcMock"));

import { bandLabel, formatDay, relativeTime } from "../lib/format";
import { resetIpcState } from "../test/ipcMock";
import { renderScreen } from "../test/renderScreen";
import { de } from "./de";
import { en } from "./en";
import { strings } from "./index";
import { LANG_STORAGE_KEY, deviceLang, setCurrentLang, storedPreference } from "./lang";

beforeEach(resetIpcState);
afterEach(() => vi.restoreAllMocks());

/** Every path in a dictionary, so a shorter list or a missing choice shows up. */
function paths(value: unknown, at = ""): string[] {
  if (typeof value !== "object" || value === null) return [at];
  return Object.entries(value).flatMap(([key, child]) => paths(child, at ? `${at}.${key}` : key));
}

describe("dictionaries", () => {
  it("have the same entries, list lengths included", () => {
    expect(paths(de)).toEqual(paths(en));
  });

  it("write Swiss German", () => {
    // Read as source: texts built by functions are checked too.
    const source = readFileSync("src/i18n/de.ts", "utf8");
    expect(source).not.toMatch(/ß[^"]*["`]/);
    expect(source.split("\n").filter((line) => !line.startsWith("//") && line.includes("ß"))).toEqual([]);
  });
});

describe("language", () => {
  it("follows the device, and anything but German is English", () => {
    expect(deviceLang(["de-CH", "en"])).toBe("de");
    expect(deviceLang(["gsw"])).toBe("de");
    expect(deviceLang(["fr-CH", "de"])).toBe("de");
    expect(deviceLang(["fr-CH", "it"])).toBe("en");
  });

  it("reads texts and formats in the language on screen", () => {
    const t = strings.report;
    expect(t.rescan).toBe(en.report.rescan);
    setCurrentLang("de");
    expect(t.rescan).toBe(de.report.rescan);
    expect(bandLabel(10)).toBe("Gefährdet");
    expect(relativeTime(null)).toBe("nie");
    expect(formatDay("2026-12-07")).toBe("7. Dezember 2026");
    setCurrentLang("en");
    expect(formatDay("2026-12-07")).toBe("7 December 2026");
  });

  it("is switched in Settings, remembered, and back to automatic", async () => {
    const user = userEvent.setup();
    renderScreen("/settings");
    await user.click(await screen.findByRole("button", { name: en.settings.groups[3] }));

    const group = () => screen.getByRole("radiogroup", { name: /^(Language|Sprache)$/ });
    await user.click(within(group()).getByRole("radio", { name: "Deutsch" }));
    expect(storedPreference()).toBe("de");
    expect(document.documentElement.lang).toBe("de");

    await user.click(within(group()).getByRole("radio", { name: de.settings.languageAuto }));
    expect(window.localStorage.getItem(LANG_STORAGE_KEY)).toBeNull();
    expect(document.documentElement.lang).toBe("en");
  });

  it("starts in German on a German device", async () => {
    vi.spyOn(window.navigator, "languages", "get").mockReturnValue(["de-CH"]);
    renderScreen("/");
    expect(await screen.findByRole("heading", { level: 1, name: de.dashboard.title })).toBeDefined();
  });
});
