// "What's new" modal: shown once after the app version changes. Notes come from
// docs/RELEASE_NOTES.md, sliced into the bundle at build time (__RELEASE_NOTES__);
// the version last shown is remembered in AppSettings.last_seen_version.

import { useEffect, useRef, useState } from "react";
import { currentLang, strings } from "../i18n";
import { formatDay } from "../lib/format";
import { appVersion } from "../lib/ipc";
import { inlineParts, isNewVersion, releasesSince, type ReleaseEntry } from "../lib/changelog";
import { useApp } from "../state/AppContext";
import { Modal } from "./ui";

const t = strings.whatsNew;

const RELEASE_NOTES: ReleaseEntry[] =
  typeof __RELEASE_NOTES__ === "undefined" ? [] : __RELEASE_NOTES__;

interface Shown {
  version: string;
  previous: string;
  releases: ReleaseEntry[];
}

/** One release-note bullet: the commit scope in bold, code as code, no markdown left showing. */
export function NoteText({ item }: { item: string }) {
  return (
    <>
      {inlineParts(item).map((part, j) =>
        part.code ? (
          <code key={j} className="mono" style={{ fontSize: "0.92em" }}>
            {part.text}
          </code>
        ) : part.bold ? (
          <strong key={j} style={{ color: "var(--tx)", fontWeight: 600 }}>
            {part.text}
          </strong>
        ) : (
          <span key={j}>{part.text}</span>
        ),
      )}
    </>
  );
}

export function WhatsNew() {
  const { settings, setSettings } = useApp();
  const [shown, setShown] = useState<Shown | null>(null);
  // One decision per session: dismissing must not re-trigger the effect.
  const settled = useRef(false);

  useEffect(() => {
    if (settled.current) return;
    let alive = true;
    appVersion()
      .then((version) => {
        if (!alive || settled.current || !version) return;
        settled.current = true;
        const seen = settings.last_seen_version;
        // Fresh install (or pre-upgrade settings): nothing to summarise — just
        // stamp the version so the *next* update does show its notes.
        if (!seen) {
          void setSettings({ ...settings, last_seen_version: version });
          return;
        }
        if (!isNewVersion(seen, version)) return;
        setShown({
          version,
          previous: seen,
          releases: releasesSince(RELEASE_NOTES, seen, version),
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [settings, setSettings]);

  if (!shown) return null;

  const dismiss = () => {
    setShown(null);
    void setSettings({ ...settings, last_seen_version: shown.version });
  };

  return (
    <Modal
      title={t.title(`v${shown.version}`)}
      onClose={dismiss}
      footer={
        <button className="btn pri" onClick={dismiss}>
          {t.dismiss}
        </button>
      }
    >
      <p style={{ margin: "0 0 4px", fontSize: 13.5, color: "var(--tx2)" }}>{t.sub}</p>
      <p style={{ margin: "0 0 14px", fontSize: 12.5, color: "var(--tx3)" }}>
        {t.previously(`v${shown.previous}`)}
      </p>
      {shown.releases.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13.5, color: "var(--tx2)" }}>{t.noNotes}</p>
      ) : (
        shown.releases.map((release) => (
          // The notes are written in English; the date follows the app.
          <section key={release.version} lang="en" style={{ marginBottom: 14 }}>
            <h3 style={{ margin: "0 0 6px", fontSize: 13, display: "flex", gap: 8 }}>
              <span className="mono">v{release.version}</span>
              {release.date && (
                <span lang={currentLang()} style={{ color: "var(--tx3)", fontWeight: 400 }}>{formatDay(release.date)}</span>
              )}
            </h3>
            {release.sections.map((section) => (
              <div key={section.title} style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 11.5, textTransform: "uppercase", letterSpacing: ".06em", color: "var(--tx3)" }}>
                  {section.title}
                </div>
                <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 13.5, color: "var(--tx2)" }}>
                  {section.items.map((item, i) => (
                    <li key={i} style={{ marginBottom: 2 }}>
                      <NoteText item={item} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ))
      )}
    </Modal>
  );
}
