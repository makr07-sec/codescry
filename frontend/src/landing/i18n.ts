// German for the website (fleet method, app-template docs/I18N.md), on the same
// addresses: the pages are written in English and carry the German next to it,
// in data-de (the element's content) and data-de-<attribute>. Search engines
// keep seeing English. Legal pages stay English: their body is marked
// data-legal and gets a note. The choice is the app's: localStorage "lang",
// otherwise the browser's language.

import { LANG_NAMES, LANGS, resolveLang, storedPreference, storePreference, type Lang } from "../i18n/choice";

export const siteLang: Lang = resolveLang(storedPreference());

/** A text built in script: both languages side by side where it is used. */
export function tr(en: string, de: string): string {
  return siteLang === "de" ? de : en;
}

const ATTRIBUTES = ["aria-label", "alt", "placeholder"] as const;

export const LEGAL_NOTE = "Rechtstexte gibt es nur auf Englisch.";

/** Puts the German in place. Run before anything wires up elements inside it. */
export function translatePage(doc: Document = document): void {
  doc.documentElement.lang = "de";
  doc.querySelectorAll<HTMLElement>("[data-de]").forEach((node) => {
    // Our own markup from our own pages, never anything a visitor typed.
    node.innerHTML = node.getAttribute("data-de") ?? "";
  });
  for (const name of ATTRIBUTES) {
    doc.querySelectorAll(`[data-de-${name}]`).forEach((node) => {
      node.setAttribute(name, node.getAttribute(`data-de-${name}`) ?? "");
    });
  }

  // The rendered documents (doc.html): the German one waits in a <template>.
  // A document without one (changelog, licence) stays English.
  const article = doc.querySelector<HTMLElement>("[data-doc]");
  const german = doc.querySelector<HTMLTemplateElement>("template[data-doc-de]");
  if (article && german) {
    if (german.content.textContent?.trim()) article.replaceChildren(german.content.cloneNode(true));
    else article.lang = "en";
  }

  doc.querySelectorAll<HTMLElement>("[data-legal]").forEach((legal) => {
    legal.lang = "en";
    const note = doc.createElement("p");
    note.className = "lang-note";
    note.lang = "de";
    note.textContent = LEGAL_NOTE;
    (legal.querySelector(".wrap") ?? legal).prepend(note);
  });
}

/** English | Deutsch in the footer. A switch reloads: the page is static. */
export function addLanguageSwitch(doc: Document = document, reload = () => window.location.reload()): void {
  const footer = doc.querySelector(".foot .wrap");
  if (!footer) return;
  const group = doc.createElement("div");
  group.className = "lang-switch mono";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", tr("Language", "Sprache"));
  for (const lang of LANGS) {
    const button = doc.createElement("button");
    button.type = "button";
    button.lang = lang;
    button.textContent = LANG_NAMES[lang];
    button.setAttribute("aria-pressed", String(lang === siteLang));
    button.addEventListener("click", () => {
      if (lang === siteLang) return;
      storePreference(lang);
      reload();
    });
    group.append(button);
  }
  footer.append(group);
}

export function localizePage(): void {
  if (siteLang === "de") {
    translatePage();
    // The browser jumped to #anchor before the German text took its place.
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }
  addLanguageSwitch();
}
