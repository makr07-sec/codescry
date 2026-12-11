import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  deviceLang,
  resolveLang,
  setCurrentLang,
  storePreference,
  storedPreference,
  type Lang,
  type LangPreference,
} from "./lang";

export interface I18nContextValue {
  /** The language on screen. */
  lang: Lang;
  /** What the person chose; "system" follows the device. */
  preference: LangPreference;
  setPreference: (preference: LangPreference) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

/** The app's language: the choice made on this device, else the device language. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<LangPreference>(storedPreference);
  const [device, setDevice] = useState<Lang>(() => deviceLang());

  useEffect(() => {
    const onChange = () => setDevice(deviceLang());
    window.addEventListener("languagechange", onChange);
    return () => window.removeEventListener("languagechange", onChange);
  }, []);

  const lang = resolveLang(preference, device);
  // Set during render, before the children render and before their effects ask
  // the Rust side for anything. It only ever writes the value this render shows.
  setCurrentLang(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setPreference = useCallback((next: LangPreference) => {
    setPreferenceState(next);
    storePreference(next);
  }, []);

  const value = useMemo(() => ({ lang, preference, setPreference }), [lang, preference, setPreference]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside <I18nProvider>"); // i18n-ignore
  return value;
}
