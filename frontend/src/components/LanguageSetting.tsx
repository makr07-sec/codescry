// Automatic / English / Deutsch (Settings and the last welcome step). Automatic
// follows the device; the choice stays on this device.

import { LANGS, LANG_NAMES, strings, useI18n, type LangPreference } from "../i18n";
import { SegRadio } from "./ui";

export function LanguageSetting() {
  const { preference, setPreference } = useI18n();
  return (
    <SegRadio<LangPreference>
      label={strings.settings.language}
      value={preference}
      onChange={setPreference}
      options={[
        { value: "system", label: strings.settings.languageAuto },
        // Language names stay in their own language, and say so to a screen reader.
        ...LANGS.map((lang) => ({
          value: lang,
          label: LANG_NAMES[lang],
          content: <span lang={lang}>{LANG_NAMES[lang]}</span>,
        })),
      ]}
    />
  );
}
