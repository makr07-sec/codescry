// Build-time rendering of the repo's documents into pages of codescry.app
// (/guide, /requirements, /changelog, /license). The markdown files stay the one
// canonical copy; the site never links a raw .md or .txt file, which a browser
// shows as unformatted source. doc.html is the page shell, vite.site.config.ts
// writes one page per entry of DOC_PAGES.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Marked, type Tokens } from "marked";

export const REPO_URL = "https://github.com/makr07-sec/codescry";

/** Documents that have a page on the site, by repo path. */
const ROUTES: Record<string, string> = {
  "docs/USER_GUIDE.md": "/guide",
  "docs/REQUIREMENTS.md": "/requirements",
  "docs/RELEASE_NOTES.md": "/changelog",
  "PRIVACY.md": "/privacy",
  "TERMS.md": "/terms",
  LICENSE: "/license",
};

/** Hand-written pages whose headings do not carry the markdown anchors. */
const NO_ANCHORS = new Set(["/privacy", "/terms"]);

export interface DocPage {
  route: string;
  /** Second half of the tab title, "Codescry · <name>". */
  name: string;
  eyebrow: string;
  description: string;
  body: string;
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const plainText = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");

/** The anchor GitHub gives a heading, so the documents' own #links keep working. */
export const slug = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");

/** A link as written in the document at `from`, turned into one that works on the site. */
export function siteHref(href: string, from: string): string {
  if (/^([a-z][a-z0-9+.-]*:|#|\/)/i.test(href)) return href;
  const url = new URL(href, `https://repo.invalid/${from}`);
  const path = decodeURIComponent(url.pathname.slice(1));
  const route = ROUTES[path];
  if (route) return NO_ANCHORS.has(route) ? route : `${route}${url.hash}`;
  if (/\.md$/i.test(path)) {
    throw new Error(`site docs: ${from} links ${href}, which has no page on the site`);
  }
  return `${REPO_URL}/blob/main/${path}${url.hash}`;
}

export function renderMarkdown(source: string, from: string): string {
  const seen = new Map<string, number>();
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading({ tokens, depth }: Tokens.Heading) {
        const inner = this.parser.parseInline(tokens);
        const base = slug(plainText(inner));
        const n = seen.get(base) ?? 0;
        seen.set(base, n + 1);
        return `<h${depth} id="${n ? `${base}-${n}` : base}">${inner}</h${depth}>\n`;
      },
      link({ href, title, tokens }: Tokens.Link) {
        const tip = title ? ` title="${escapeHtml(title)}"` : "";
        return `<a href="${escapeHtml(siteHref(href, from))}"${tip}>${this.parser.parseInline(tokens)}</a>`;
      },
      // On a phone the rows stack, so every cell carries its column's name.
      table({ header, rows }: Tokens.Table) {
        const labels = header.map((cell) => plainText(this.parser.parseInline(cell.tokens)));
        const head = header.map((cell) => `<th>${this.parser.parseInline(cell.tokens)}</th>`);
        const body = rows.map(
          (row) =>
            `<tr>${row
              .map((cell, i) => `<td data-label="${escapeHtml(labels[i] ?? "")}"><span>${this.parser.parseInline(cell.tokens)}</span></td>`)
              .join("")}</tr>`,
        );
        // A table written without column names gets no empty header bar.
        const thead = labels.some(Boolean) ? `<thead><tr>${head.join("")}</tr></thead>` : "";
        return `<div class="doc-tablewrap"><table>${thead}<tbody>${body.join("")}</tbody></table></div>\n`;
      },
    },
  });
  return marked.parse(source, { async: false });
}

const read = (root: string, path: string) =>
  readFileSync(resolve(root, path), "utf-8").replace(/\r\n/g, "\n");

/** The document's own "# Title" is dropped: the page shell has the heading. */
const withoutTitle = (markdown: string) => markdown.replace(/^#\s.*\n/, "");

const licensePage = (root: string) => `
Codescry, the app and its source, is free for personal use, study, research, hobby projects and
noncommercial organisations (charities, schools, public bodies) under the PolyForm Noncommercial
License 1.0.0. The source is public: [source code on GitHub](${REPO_URL}) and the
[LICENSE file](${REPO_URL}/blob/main/LICENSE).

## Commercial licence

Using Codescry **for a business**, at work in a company or for paid client work, needs a
commercial licence. Write to [support@codescry.app](mailto:support@codescry.app) with the company
name and the number of people who will use it.

Codescry 1.6.1 and earlier were published under the MIT License; copies of those versions keep it.
Every later version is under the PolyForm Noncommercial License.

## Licence text

${read(root, "LICENSE").replace(/^(#+)\s/gm, "##$1 ")}`;

export function docPages(root: string): DocPage[] {
  const doc = (path: string) => renderMarkdown(withoutTitle(read(root, path)), path);
  return [
    {
      route: "/guide",
      name: "User guide",
      eyebrow: "Resources",
      description: "How to use Codescry: first run, scans, reports, the five axes, your data.",
      body: doc("docs/USER_GUIDE.md"),
    },
    {
      route: "/requirements",
      name: "System requirements",
      eyebrow: "Resources",
      description: "What Codescry needs: operating system, memory, disk, model engine and models.",
      body: doc("docs/REQUIREMENTS.md"),
    },
    {
      route: "/changelog",
      name: "Changelog",
      eyebrow: "Product",
      description: "What changed in each version of Codescry.",
      body: doc("docs/RELEASE_NOTES.md"),
    },
    {
      route: "/license",
      name: "License",
      eyebrow: "Legal",
      description:
        "Codescry is source available under PolyForm Noncommercial 1.0.0, with a commercial licence for business use.",
      body: renderMarkdown(licensePage(root), "LICENSE"),
    },
  ];
}

export function fillTemplate(template: string, page: DocPage): string {
  const values: Record<string, string> = {
    route: page.route,
    name: escapeHtml(page.name),
    eyebrow: escapeHtml(page.eyebrow),
    description: escapeHtml(page.description),
    body: page.body,
  };
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] ?? match);
}
