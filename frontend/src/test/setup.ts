// Vitest setup: jsdom gaps the app relies on, plus the jest-axe matcher.
// Registered via vitest.config.ts `setupFiles`, so every spec gets it.

import "@testing-library/jest-dom/vitest";
import { afterEach, expect } from "vitest";
import { toHaveNoViolations } from "jest-axe";
import { configure } from "@testing-library/react";
import { setCurrentLang } from "../i18n/lang";

// An async render can take longer than Testing Library's default 1 s wait under
// coverage instrumentation or with several workers busy; that showed up as
// rare, unrelated failures. The fleet templates use 5 s as well.
configure({ asyncUtilTimeout: 5000 });

expect.extend(toHaveNoViolations);

// Specs run in English; one that switches the language does not leave it behind.
afterEach(() => {
  if (typeof window === "undefined") return;
  window.localStorage.clear();
  setCurrentLang("en");
});

// A spec in the node environment (the source scan) has no window to patch.
const dom = typeof window !== "undefined";

// AppContext.applyAppearance reads prefers-color-scheme on every settings load.
if (dom && !window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

// jsdom implements neither: Report scrolls to an axis section, Run pins the
// micro-log to its last line.
if (dom && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}
if (dom && !Element.prototype.scrollTo) {
  Element.prototype.scrollTo = () => {};
}
