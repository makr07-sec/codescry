// Which language this device gets. No imports: the website uses it as well
// (src/landing/i18n.ts) and must not pull in the app shell.

export type Lang = "en" | "de";
export const LANGS: readonly Lang[] = ["en", "de"];

/** "system" follows the device language; it is stored as nothing. */
export type LangPreference = Lang | "system";

export const LANG_STORAGE_KEY = "lang";

/** Language names stay in their own language: a German reader looks for "Deutsch". */
export const LANG_NAMES: Readonly<Record<Lang, string>> = { en: "English", de: "Deutsch" };

/** For Intl dates and numbers. de-CH writes 4.12.2026 and 1’234.50. */
export const INTL_LOCALE: Readonly<Record<Lang, string>> = { en: "en-GB", de: "de-CH" };

export function parseLang(value: unknown): Lang | null {
  return value === "en" || value === "de" ? value : null;
}

function navigatorLanguages(): readonly string[] {
  if (typeof navigator === "undefined") return [];
  if (navigator.languages?.length) return navigator.languages;
  return navigator.language ? [navigator.language] : [];
}

/**
 * The first language in the device's list that the app speaks, English when
 * none is. Swiss German (gsw) counts as German; French and Italian fall
 * through to the next entry and finally to English.
 */
export function deviceLang(languages: readonly string[] = navigatorLanguages()): Lang {
  for (const tag of languages) {
    const base = tag.toLowerCase().split(/[-_]/)[0];
    if (base === "de" || base === "gsw") return "de";
    if (base === "en") return "en";
  }
  return "en";
}

export function storedPreference(): LangPreference {
  try {
    return parseLang(window.localStorage.getItem(LANG_STORAGE_KEY)) ?? "system";
  } catch {
    return "system"; // no storage (or no window): follow the device
  }
}

export function storePreference(preference: LangPreference): void {
  try {
    if (preference === "system") window.localStorage.removeItem(LANG_STORAGE_KEY);
    else window.localStorage.setItem(LANG_STORAGE_KEY, preference);
  } catch {
    // the choice then lasts for this session only
  }
}

export function resolveLang(preference: LangPreference, device: Lang = deviceLang()): Lang {
  return preference === "system" ? device : preference;
}
