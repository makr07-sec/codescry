// Verifies the codescry.app site build (npm run build:site) is actually
// servable from a host root: every URL the page references root-absolutely
// must exist as a real file in dist-site/, and nothing may point at a path
// that only resolves inside the Tauri bundle (base "./").
//
// Run after the build; exits non-zero with the offending paths listed.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "dist-site");
const errors = [];
const checked = [];

function fail(msg) {
  errors.push(msg);
}

// External / non-file URLs we never resolve against the output directory.
const EXTERNAL = /^(https?:|mailto:|tel:|data:|#|%23|\/\/)/;

function collectFiles(dir, prefix = "") {
  const out = new Set();
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      for (const nested of collectFiles(join(dir, entry.name), rel)) out.add(nested);
    } else {
      out.add(rel);
    }
  }
  return out;
}

if (!existsSync(root)) {
  console.error(`✕ dist-site/ missing — run "npm run build:site" first`);
  process.exit(1);
}

const files = collectFiles(root);

// --- structural expectations -------------------------------------------------
for (const required of [
  "/index.html",
  "/CNAME",
  "/robots.txt",
  "/sitemap.xml",
  "/favicon.ico",
  // The repo's documents, rendered (site-docs.build.ts).
  "/guide/index.html",
  "/requirements/index.html",
  "/changelog/index.html",
  "/license/index.html",
]) {
  if (!files.has(required)) fail(`missing from dist-site: ${required}`);
}
if (files.has("/landing.html")) {
  fail("landing.html was not renamed to index.html — the host would serve nothing at /");
}
// The published index.html must be the landing page, not the desktop SPA shell.
if (!readFileSync(join(root, "index.html"), "utf-8").includes('<link rel="canonical"')) {
  fail("dist-site/index.html is not the landing page (no canonical link) — wrong entry published");
}

// A link to a .md or .txt file shows a visitor unformatted source; the page
// shell must not survive, and every placeholder in it has to be filled.
if (files.has("/doc.html")) fail("doc.html, the unfilled page shell, was published");
for (const page of [...files].filter((f) => f.endsWith(".html"))) {
  const text = readFileSync(join(root, `.${page}`), "utf-8");
  for (const [, url] of text.matchAll(/<a\s[^>]*?href="([^"]+)"/g)) {
    // The release's SHA256SUMS and friends have no extension, so this is only
    // about documents a browser would show unformatted.
    if (/\.(md|txt)([?#]|$)/i.test(url)) fail(`${page}: link to a raw file: ${url}`);
    // A #section has to exist on the page it points to.
    const [path, anchor] = url.split("#");
    if (!anchor || /^[a-z]+:/i.test(path)) continue;
    const target = path === "" ? page : `${path.replace(/\/$/, "")}/index.html`;
    if (!files.has(target)) continue;
    if (!readFileSync(join(root, `.${target}`), "utf-8").includes(`id="${anchor}"`)) {
      fail(`${page}: no element for ${url}`);
    }
  }
  const unfilled = text.match(/\{\{\w+\}\}/);
  if (unfilled && /<html[^>]*class="doc"/.test(text)) fail(`${page}: unfilled ${unfilled[0]}`);
}

// --- reference resolution ----------------------------------------------------
// href="/x", src="/x", content="/x" (og/twitter meta) and url(/x) in CSS.
const ATTR = /(?:href|src|content)\s*=\s*"([^"]+)"/gi;
const CSS_URL = /url\(\s*['"]?([^'")]+)['"]?\s*\)/gi;

function checkRef(url, source) {
  if (!url || EXTERNAL.test(url)) return;
  if (!url.startsWith("/")) {
    fail(`${source}: "${url}" is not root-absolute — will break when served from /`);
    return;
  }
  const path = url.split(/[?#]/)[0];
  checked.push(`${path}  (${source})`);
  const asFile = resolve(root, `.${path}`);
  const ok = files.has(path) || (existsSync(asFile) && statSync(asFile).isDirectory());
  if (!ok) fail(`${source}: "${url}" does not exist in dist-site`);
}

for (const page of [...files].filter((f) => f.endsWith(".html"))) {
  const page_html = readFileSync(join(root, `.${page}`), "utf-8");
  for (const [, url] of page_html.matchAll(ATTR)) {
    // Skip meta content that is prose, not a URL (descriptions, card types).
    if (!url.startsWith("/") && !url.startsWith("http")) continue;
    checkRef(url, page);
  }
  for (const [, url] of page_html.matchAll(CSS_URL)) checkRef(url, `${page} <style>`);
}

const html = readFileSync(join(root, "index.html"), "utf-8");

for (const file of files) {
  if (!file.endsWith(".css")) continue;
  const css = readFileSync(join(root, `.${file}`), "utf-8");
  for (const [, url] of css.matchAll(CSS_URL)) checkRef(url, file);
}

// --- Open Graph / canonical must be absolute for crawlers --------------------
for (const prop of ["og:image", "og:url", "twitter:image"]) {
  const m = html.match(new RegExp(`(?:property|name)="${prop}"[^>]*content="([^"]+)"`));
  if (!m) {
    fail(`index.html: <meta ${prop}> missing`);
  } else if (!m[1].startsWith("https://")) {
    fail(`index.html: ${prop} is "${m[1]}" — social crawlers need an absolute https URL`);
  }
}

// The preview card is named by absolute URL, which the reference check above skips.
for (const page of [...files].filter((f) => f.endsWith(".html"))) {
  const text = readFileSync(join(root, `.${page}`), "utf-8");
  for (const [, url] of text.matchAll(/(?:og|twitter):image"\s+content="([^"]+)"/g)) {
    const path = url.replace("https://www.codescry.app", "");
    if (path === url || !files.has(path)) {
      fail(`${page}: preview image ${url} is not a file of https://www.codescry.app`);
    }
  }
}

console.log(`checked ${checked.length} references against ${files.size} built files:`);
for (const line of [...new Set(checked)].sort()) console.log(`  ✓ ${line}`);

if (errors.length) {
  console.error(`\n✕ ${errors.length} problem(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log("\n✓ site build resolves from the deployed root");
