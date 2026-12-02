import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { docPages, fillTemplate } from "./site-docs.build";

// Build config for the PUBLIC WEBSITE only (codescry.app) — landing.html plus
// the legal page and the status page, and nothing else. This is deliberately separate from
// vite.config.ts, which builds
// the desktop/mobile SPA with base "./" so the bundle works from file:// and
// a real origin root. A web host serves from that root, so the site build
// needs base "/" instead: root-absolute URLs are what the public/ assets
// (/favicon.ico, /appicon-*.png) and the hand-written sitemap already assume.
//
//   npm run build:site   ->  frontend/dist-site/  (index.html + privacy/index.html +
//                              terms/index.html + contact/index.html + ... +
//                              guide/, requirements/, changelog/, license/ +
//                              assets/ + public/)
//
// The app SPA (index.html) is never part of this output — the desktop shell
// ships as a Tauri bundle, not over HTTP.
const SITE_DOMAIN = "codescry.app";
const OUT_DIR = "dist-site";
// Pages served at an extensionless URL (/privacy, /terms, /contact, /imprint,
// /status, /admin) — each is a Vite entry below and gets renamed to
// <page>/index.html after the build.
// /admin is the private console: it is a normal static page, but it renders
// nothing until the API says the visitor is a signed-in admin, and it carries
// noindex + a robots.txt Disallow so it never lands in search results.
const SUBPAGES = ["privacy", "terms", "contact", "imprint", "status", "admin"] as const;

const pkgVersion: string = JSON.parse(
  readFileSync(resolve(__dirname, "package.json"), "utf-8"),
).version;

// Rollup/rolldown names emitted HTML after its input path, so the landing entry
// lands at dist-site/landing.html — but a static host serves `/` from
// index.html. Vite 8 emits HTML after generateBundle, so rename on disk in
// closeBundle. CNAME is what GitHub Pages needs to serve the custom domain
// (Cloudflare Pages ignores the file harmlessly).
function siteRoot(): Plugin {
  return {
    name: "codescry-site-root",
    // Only meaningful for `vite build`; a dev server serves landing.html directly.
    apply: "build",
    closeBundle() {
      const out = resolve(__dirname, OUT_DIR);
      const landing = resolve(out, "landing.html");
      if (!existsSync(landing)) {
        throw new Error(`site build: expected ${OUT_DIR}/landing.html to be emitted`);
      }
      renameSync(landing, resolve(out, "index.html"));

      // Same trick for every subpage: privacy.html -> privacy/index.html so the
      // canonical URL and the footer links resolve at /privacy with no extension.
      for (const page of SUBPAGES) {
        const emitted = resolve(out, `${page}.html`);
        if (!existsSync(emitted)) {
          throw new Error(`site build: expected ${OUT_DIR}/${page}.html to be emitted`);
        }
        mkdirSync(resolve(out, page), { recursive: true });
        renameSync(emitted, resolve(out, page, "index.html"));
      }

      writeFileSync(resolve(out, "CNAME"), `${SITE_DOMAIN}\n`, "utf-8");

      // The repo's documents as pages, rendered from the one canonical copy so
      // they cannot drift: /guide, /requirements, /changelog (the hand-written
      // user notes, never the root CHANGELOG.md, semantic-release's developer
      // log) and /license. The raw file addresses older links and installed apps
      // use are redirected there (public/vercel.json).
      const shell = resolve(out, "doc.html");
      if (!existsSync(shell)) {
        throw new Error(`site build: expected ${OUT_DIR}/doc.html to be emitted`);
      }
      const template = readFileSync(shell, "utf-8");
      for (const page of docPages(resolve(__dirname, ".."))) {
        mkdirSync(resolve(out, `.${page.route}`), { recursive: true });
        writeFileSync(resolve(out, `.${page.route}`, "index.html"), fillTemplate(template, page), "utf-8");
      }
      rmSync(shell);
    },
  };
}

export default defineConfig({
  plugins: [siteRoot()],
  // landing.ts imports no app code, but keep the app's build-time defines so a
  // shared module pulled in later cannot fail the site build alone.
  define: {
    __APP_VERSION__: JSON.stringify(pkgVersion),
    __RELEASE_NOTES__: JSON.stringify([]),
  },
  base: "/",
  build: {
    outDir: OUT_DIR,
    emptyOutDir: true,
    target: "es2020",
    rollupOptions: {
      input: {
        landing: resolve(__dirname, "landing.html"),
        privacy: resolve(__dirname, "privacy.html"),
        status: resolve(__dirname, "status.html"),
        terms: resolve(__dirname, "terms.html"),
        imprint: resolve(__dirname, "imprint.html"),
        contact: resolve(__dirname, "contact.html"),
        admin: resolve(__dirname, "admin.html"),
        doc: resolve(__dirname, "doc.html"),
      },
    },
  },
});
