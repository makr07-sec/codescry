import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { docPages, fillTemplate, headingLevels, renderMarkdown, siteHref, slug } from "../../site-docs.build";

const frontend = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const pages = docPages(resolve(frontend, ".."));
const page = (route: string) => pages.find((p) => p.route === route)!;
const hrefs = (html: string) => [...html.matchAll(/<a\s[^>]*?href="([^"]+)"/g)].map((m) => m[1]!);

describe("site documents", () => {
  it("sends links between documents to their pages, never to the raw file", () => {
    expect(siteHref("USER_GUIDE.md#offline-mode", "docs/REQUIREMENTS.md")).toBe("/guide#offline-mode");
    expect(siteHref("../PRIVACY.md#the-website", "docs/USER_GUIDE.md")).toBe("/privacy");
    expect(siteHref("docs/USER_GUIDE.md", "PRIVACY.md")).toBe("/guide");
    expect(siteHref("https://ollama.com", "LICENSE")).toBe("https://ollama.com");
    expect(siteHref("#first-run", "docs/USER_GUIDE.md")).toBe("#first-run");
    expect(() => siteHref("RUNBOOK.md", "docs/USER_GUIDE.md")).toThrow(/no page/);
  });

  it("gives headings GitHub's anchors, numbering repeats", () => {
    expect(slug("GPU, NPU and CPU fallback")).toBe("gpu-npu-and-cpu-fallback");
    const html = renderMarkdown("### Fixed\n\n### Fixed", "docs/RELEASE_NOTES.md");
    expect(html).toContain('id="fixed"');
    expect(html).toContain('id="fixed-1"');
  });

  it("renders every page with working in-page anchors and no raw-file link", () => {
    expect(pages.map((p) => p.route)).toEqual(["/guide", "/requirements", "/changelog", "/license"]);
    for (const p of pages) {
      expect(p.body).not.toMatch(/<h1[ >]/);
      for (const href of hrefs(p.body)) {
        expect(href).not.toMatch(/\.(md|txt)([?#]|$)/i);
        if (href.startsWith("#")) expect(p.body).toContain(`id="${href.slice(1)}"`);
      }
    }
  });

  it("shows the licence, the commercial licence and the source on /license", () => {
    const { body } = page("/license");
    expect(body).toContain('id="commercial-licence"');
    expect(body).toContain("PolyForm Noncommercial License 1.0.0");
    expect(body).toContain("Required Notice");
    expect(hrefs(body)).toContain("https://github.com/makr07-sec/codescry");
    expect(hrefs(body)).toContain("https://github.com/makr07-sec/codescry/blob/main/LICENSE");
  });

  it("fills the page shell completely, with the tab title as 'Codescry · page'", () => {
    const template = readFileSync(resolve(frontend, "doc.html"), "utf-8");
    const html = fillTemplate(template, page("/guide"));
    expect(html).toContain("<title data-de='Codescry · Anleitung'>Codescry · User guide</title>");
    expect(html).not.toMatch(/\{\{\w+\}\}/);
  });

  it("keeps soft hyphens out of the German tab title and quotes out of the attributes", () => {
    const template = readFileSync(resolve(frontend, "doc.html"), "utf-8");
    expect(fillTemplate(template, page("/requirements"))).toContain("<title data-de='Codescry · Systemanforderungen'>");
    const quoted = fillTemplate(template, { ...page("/guide"), nameDe: "Dein 'Test'" });
    expect(quoted).toContain("data-de='Codescry · Dein &#39;Test&#39;'");
  });

  it("compares the German headings with the English ones by level, not only by number", () => {
    expect(headingLevels(renderMarkdown("## A\n\n### B\n\n## C\n", "x.md"))).toBe("2,3,2");
    expect(headingLevels(renderMarkdown("## A\n\n## B\n\n### C\n", "x.md"))).not.toBe("2,3,2");
  });

  it("links no .md or .txt file from any hand-written page", () => {
    for (const file of readdirSync(frontend).filter((f) => f.endsWith(".html"))) {
      for (const href of hrefs(readFileSync(resolve(frontend, file), "utf-8"))) {
        expect(`${file}: ${href}`).not.toMatch(/\.(md|txt)([?#]|$)/i);
      }
    }
  });
});
