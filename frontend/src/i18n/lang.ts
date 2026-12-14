// The languages the app speaks and which one this device gets (fleet method,
// app-template docs/I18N.md). English is the source (en.ts); German (de.ts) is
// Swiss Standard German and has the same type, so a missing text fails the build.

import { ipc, isTauri } from "../lib/ipc";
import { resolveLang, storedPreference, type Lang } from "./choice";

export * from "./choice";

let current: Lang = resolveLang(storedPreference());
/** What the Rust side was last told; it starts in English. */
let shell: Lang = "en";

/** The language on screen right now. */
export function currentLang(): Lang {
  return current;
}

/**
 * Called by I18nProvider and once at launch. The Rust side writes findings,
 * run logs, exports and its error messages, so it is told as well — before
 * any screen asks it for something in the new language.
 */
export function setCurrentLang(lang: Lang): void {
  current = lang;
  if (isTauri && lang !== shell) {
    shell = lang;
    void ipc.setLanguage(lang).catch(() => {
      shell = current === "en" ? "de" : "en"; // try again on the next render
    });
  }
}
