// Vitest setup: jsdom gaps the app relies on, plus the jest-axe matcher.
// Registered via vitest.config.ts `setupFiles`, so every spec gets it.

import "@testing-library/jest-dom/vitest";
import { expect } from "vitest";
import { toHaveNoViolations } from "jest-axe";
import { configure } from "@testing-library/react";

// An async render can take longer than Testing Library's default 1 s wait under
// coverage instrumentation or with several workers busy; that showed up as
// rare, unrelated failures. The fleet templates use 5 s as well.
configure({ asyncUtilTimeout: 5000 });

expect.extend(toHaveNoViolations);

// AppContext.applyAppearance reads prefers-color-scheme on every settings load.
if (!window.matchMedia) {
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
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}
if (!Element.prototype.scrollTo) {
  Element.prototype.scrollTo = () => {};
}
