import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { docPages, headingIds } from "../../site-docs.build";
import { LEGAL_NOTE, addLanguageSwitch, translatePage } from "./i18n";

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const read = (path: string) => readFileSync(resolve(frontend, path), "utf-8");
const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

// Every public page with its own words. admin.html is the maintainer's console.
const PAGES = ["landing.html", "contact.html", "status.html", "doc.html", "privacy.html", "terms.html", "imprint.html", "public/404.html"];

// Left alone: German already given, marked as the same in both languages, a
// legal body (English only), or not shown as it stands.
const COVERED = "[data-de], [translate='no'], [data-legal], script, style, noscript, template, .lang-switch button";

/** English a visitor can read that has no German next to it. */
function untranslated(doc: Document): string[] {
  const missing: string[] = [];
  const walker = doc.createTreeWalker(doc.documentElement, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent!.trim();
    // A {{placeholder}} of the document shell is filled by the build.
    if (!/\p{L}/u.test(text) || /^\{\{\w+\}\}$/.test(text)) continue;
    if (!node.parentElement!.closest(COVERED)) missing.push(text);
  }
  for (const name of ["aria-label", "alt", "placeholder"]) {
    doc.querySelectorAll(`[${name}]`).forEach((el) => {
      const value = el.getAttribute(name)!;
      if (!/\p{L}/u.test(value) || el.hasAttribute(`data-de-${name}`)) return;
      // An element whose German replaces its content brings its own attributes.
      if (!el.parentElement!.closest("[data-de], [translate='no'], [data-legal]")) missing.push(`${name}="${value}"`);
    });
  }
  return missing;
}

const hrefs = (el: Element) => [...el.querySelectorAll("a")].map((a) => a.getAttribute("href"));
const hooks = (el: Element) =>
  [...el.querySelectorAll("*")].flatMap((child) => [...child.attributes].map((a) => a.name).filter((n) => /^data-(?!de)/.test(n)));

describe("website in German", () => {
  it.each(PAGES)("%s has German for everything a visitor reads", (page) => {
    const doc = parse(read(page));
    expect(untranslated(doc)).toEqual([]);
    expect(doc.querySelector("title")!.hasAttribute("data-de")).toBe(true);
  });

  it.each(PAGES)("%s keeps links and script hooks in the German markup, in Swiss spelling", (page) => {
    const doc = parse(read(page));
    doc.querySelectorAll("[data-de]").forEach((el) => {
      const german = doc.createElement("div");
      german.innerHTML = el.getAttribute("data-de")!;
      expect(hrefs(german), el.outerHTML.slice(0, 120)).toEqual(hrefs(el));
      expect(hooks(german)).toEqual(hooks(el));
    });
    expect(read(page)).not.toContain("ß");
  });

  it("marks the legal bodies, which stay English", () => {
    for (const page of ["privacy.html", "terms.html", "imprint.html"]) {
      expect(parse(read(page)).querySelector("main")!.hasAttribute("data-legal")).toBe(true);
    }
    expect(docPages(resolve(frontend, "..")).find((p) => p.route === "/license")!.legal).toBe(true);
  });

  it("renders guide and requirements in German with the English anchors", () => {
    const pages = docPages(resolve(frontend, ".."));
    for (const route of ["/guide", "/requirements"]) {
      const page = pages.find((p) => p.route === route)!;
      expect(headingIds(page.bodyDe)).toEqual(headingIds(page.body));
      for (const href of [...page.bodyDe.matchAll(/href="#([^"]+)"/g)]) {
        expect(page.bodyDe).toContain(`id="${href[1]}"`);
      }
    }
    for (const file of ["../docs/USER_GUIDE.de.md", "../docs/REQUIREMENTS.de.md"]) expect(read(file)).not.toContain("ß");
  });
});

describe("switching", () => {
  afterEach(() => {
    window.localStorage.clear();
    document.body.innerHTML = "";
    document.documentElement.lang = "en";
  });

  it("puts the German in place and notes that legal texts are English", () => {
    const doc = parse(
      `<main data-legal><div class="wrap"><p>Terms</p></div></main><a data-de="Kontakt">Contact</a><button data-de-aria-label="Menü" aria-label="Menu">≡</button>`,
    );
    translatePage(doc);
    expect(doc.documentElement.lang).toBe("de");
    expect(doc.querySelector("a")!.textContent).toBe("Kontakt");
    expect(doc.querySelector("button")!.getAttribute("aria-label")).toBe("Menü");
    expect(doc.querySelector("main")!.lang).toBe("en");
    expect(doc.querySelector(".lang-note")!.textContent).toBe(LEGAL_NOTE);
  });

  it("swaps in a German document, and leaves one without it English", () => {
    const doc = parse(`<article data-doc><h2>Guide</h2></article><template data-doc-de><h2>Anleitung</h2></template>`);
    translatePage(doc);
    expect(doc.querySelector("article h2")!.textContent).toBe("Anleitung");

    const log = parse(`<article data-doc><h2>1.8.0</h2></article><template data-doc-de>\n</template>`);
    translatePage(log);
    expect(log.querySelector("article")!.lang).toBe("en");
  });

  it("offers both languages in the footer and remembers the choice", () => {
    document.body.innerHTML = `<footer class="foot"><div class="wrap"></div></footer>`;
    let reloads = 0;
    addLanguageSwitch(document, () => reloads++);
    const [english, german] = [...document.querySelectorAll<HTMLButtonElement>(".lang-switch button")];
    expect([english!.textContent, german!.textContent]).toEqual(["English", "Deutsch"]);
    expect(english!.getAttribute("aria-pressed")).toBe("true");
    english!.click();
    expect(reloads).toBe(0);
    german!.click();
    expect(window.localStorage.getItem("lang")).toBe("de");
    expect(reloads).toBe(1);
  });
});
