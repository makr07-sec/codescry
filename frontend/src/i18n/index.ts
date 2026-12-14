import { de } from "./de";
import { en, type Strings } from "./en";
import { currentLang, type Lang } from "./lang";

const DICTIONARIES: Readonly<Record<Lang, Strings>> = { en, de };

type Namespace = Record<PropertyKey, unknown>;

/** A namespace that is looked up again on every read, so `const t = strings.report`
 *  at the top of a screen follows a language switch. */
function live(key: string): Namespace {
  return new Proxy({} as Namespace, {
    get: (_target, field) => (DICTIONARIES[currentLang()] as unknown as Record<string, Namespace>)[key]?.[field],
  });
}

const namespaces = new Map<string, Namespace>();

/**
 * The app's texts in the language on screen. Screens re-render on a switch
 * because Gate (App.tsx) listens to it. Do not keep a nested object or a single
 * string at module level: only a namespace stays live.
 */
export const strings: Strings = new Proxy({} as Strings, {
  get: (_target, field) => {
    const key = String(field);
    const value = (DICTIONARIES[currentLang()] as unknown as Record<string, unknown>)[key];
    if (typeof value !== "object" || value === null) return value;
    let namespace = namespaces.get(key);
    if (!namespace) {
      namespace = live(key);
      namespaces.set(key, namespace);
    }
    return namespace;
  },
});

export type { Strings };
export { INTL_LOCALE, LANGS, LANG_NAMES, LANG_STORAGE_KEY, currentLang, type Lang, type LangPreference } from "./lang";
export { I18nProvider, useI18n } from "./I18nProvider";
