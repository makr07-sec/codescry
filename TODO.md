# TODO — Codescry

What's left after the initial implementation (2026-07-06) and the pre-release hardening
pass (branch `feat/pre-release-hardening`, PR #2). Code is feature-complete per
`handoff/Codescry-Spec-v1.0.md` (MVP F1–F16 + Scan History) and now builds and tests
green in CI on both sides; everything below is environment, release and deploy work.

## 1. First real run against Ollama (never done)

The Rust side compiles: the `desktop` job in `ci.yml` runs `cargo test` on ubuntu and 23
tests pass (first green run 2026-09-12, PR #2), and `desktop-release.yml` produced the
bundles on a throwaway `v0.0.0-test` tag (2026-09-11, tag since deleted). What has never
happened is the app *running* — no scan has ever been executed against a live model.

- [ ] Local build prerequisite (Windows): MSVC still cannot link here —
      `C:\Program Files (x86)\Windows Kits\10` does not exist and `vcvarsall.bat` is gone.
      Visual Studio Installer → **Visual Studio Community 2022** → workload
      **"Desktop development with C++" including the Windows SDK component** (needs admin;
      the quiet CLI attempt failed without elevation).
- [ ] Run the toolchain from **PowerShell**, not Git Bash — its GNU `link` shadows MSVC
      `link.exe` (`docs/RUNBOOK.md`).
- [ ] Install [Ollama](https://ollama.com) and make sure it's running (`http://127.0.0.1:11434`).
- [ ] Start the app **from the repo root** — `.\frontend\node_modules\.bin\tauri.cmd dev`.
      The documented `cd frontend && npm run tauri:dev` panics: the CLI only searches
      downward for `tauri.conf.json` and `src-tauri/` is a sibling of `frontend/`.
      Fix the docs and the `frontend/package.json` scripts while you are in there.
- [ ] Walk onboarding: pick a real projects folder → download `gemma3:4b` from the model
      step → finish → run first scan.
- [ ] Sanity-check each axis on one project: missing pieces, features, outdated
      (needs network), UI (attach a screenshot), bloat.
- [ ] Re-scan after fixing something → confirm resolved/reopened logic + History diff.
- [ ] Test "Go fully offline" → Outdated axis shows em-dash/offline state, nothing else breaks.
- [ ] Toggle light theme + compact density — check nothing looks broken.

## 2. Repo / release plumbing

The repo exists and is pushed, `v1.0.0` is tagged, and the desktop release workflow is
proven. Three things still block a real public release.

- [ ] **Clear the advisory backlog** — the dependency audits fail instead of reporting
      (`docs/RUNBOOK.md` → "Dependency audits"), so the Security audit job is red on every
      PR. `cd frontend && npm run audit` currently lists **25 unaccepted advisories at
      high+** across 10 packages, all with semver-compatible fixes: `tar` (critical, plus
      2 high), `@xmldom/xmldom` (8), `undici` (4), `brace-expansion` (3), `nanoid` (2),
      `postcss`, and a `react-router` RSC-mode issue the local HashRouter never reaches.
      Fix: `npm audit fix` → `npm run licenses` → `npm run typecheck && npm test && npm run e2e`.
      **npm 11.4.2 on this machine crashes** (`Cannot read properties of null (reading 'edgesOut')`)
      even after a clean `npm ci` — run the fix on Node 20 / npm 10 or from WSL.
      Alternatively accept individual advisories in `frontend/.npm-audit-allow.json` with a
      reason and an expiry.
- [ ] **Desktop code-signing certificates** (`docs/DEPLOYMENT.md`): macOS notarization cert
      + Windows code-signing cert → CI secrets. Unsigned builds work for testing; the
      updater's minisign key is already wired and pairing-verified.
- [x] **Repo visibility — decided 2026-09-18: stays private.** `makr07-sec/codescry` is
      private on a free plan. That one setting costs three things, accepted knowingly:
      GitHub Pages will not deploy (hence Cloudflare Pages, §3), branch protection /
      rulesets return 403 so the CI gates report but cannot be *required*, and every
      `github.com/makr07-sec/codescry/*` link on the site 404s for visitors. Revisit by
      flipping visibility (the repo is MIT-licensed and carries no secrets — audited
      2026-09-18: only `.env.example` tracked, no key material, 833 KiB of history) or by
      taking GitHub Pro for protection alone. Downloads have a public host as of
      2026-09-18 (R2, §3), so the repo **variables** `DOWNLOAD_URL_WINDOWS/LINUX/MACOS`
      (Settings -> Secrets and variables -> Actions -> Variables) are optional overrides
      only: `pages.yml` maps them to `VITE_DOWNLOAD_URL_*`, and unset falls back to the
      `dl.codescry.app/latest/...` aliases in `landing.html`.

## 3. Landing page deploy (codescry.app)

**Hosting decision (2026-09-18): Cloudflare Pages, repo stays private.** GitHub Pages on a
private free-plan repo refuses to deploy, so `pages.yml` does a wrangler direct upload
instead. Moving to GitHub Pages later is documented in the workflow header.

Build + deploy are wired: `frontend/vite.site.config.ts` builds the website entries alone
with `base: "/"` into `frontend/dist-site/` (renames `landing.html` -> `index.html`, each
subpage -> `<page>/index.html`, emits `CNAME`, copies `LICENSE` -> `LICENSE.txt` plus
`PRIVACY.md`/`TERMS.md`/`CHANGELOG.md`/`USER_GUIDE.md`/`REQUIREMENTS.md`); `frontend/scripts/check-site-assets.mjs` fails the build if any
root-absolute reference is missing; `.github/workflows/pages.yml` builds on PRs and deploys
on push to `main`. Run it locally with `cd frontend && npm run build:site`.

**Manual steps — nothing deploys until these are done:**

- [x] Commit the site assets under `frontend/public/` — done, all six files are tracked.
- [ ] Cloudflare dashboard -> Workers & Pages -> Create -> Pages -> **Direct Upload**,
      project name **`codescry`**. Do *not* connect the Git repo — the workflow uploads the
      built directory itself, and a Git connection would need access to a private repo.
- [ ] Repo -> Settings -> Secrets and variables -> Actions -> **Secrets**:
      `CLOUDFLARE_API_TOKEN` (scoped to *Cloudflare Pages: Edit*) and `CLOUDFLARE_ACCOUNT_ID`.
      Missing either fails the deploy step, not the build.
- [ ] DNS for **codescry.app**: Pages project -> Custom domains -> add `codescry.app` and
      `www.codescry.app`. On Cloudflare-managed DNS it writes the records itself (apex via
      CNAME flattening -> `codescry.pages.dev`); on an external registrar, add what it shows.
      The GitHub Pages `A`/`AAAA` records (185.199.108-111.153) are **not** used on this
      path — remove them if they were ever added.
- [ ] HTTPS is issued automatically by Cloudflare — there is no "Enforce HTTPS" checkbox.
      Confirm the cert is live before announcing the domain.
- [ ] After the first deploy, hit the live host and confirm `/`, `/privacy`, `/terms`,
      `/contact`, `/imprint`, `/status`, `/favicon.ico`, `/appicon-192.png`,
      `/appicon-512.png`, `/robots.txt`, `/sitemap.xml`, `/LICENSE.txt` and an unknown path
      (-> `/404.html`) all behave. CI verifies these against a local root server, not the
      real host.
- [ ] Verify OS detection + mobile layout on a phone (unsupported-OS note should show).
- [ ] Bump `<lastmod>` in `frontend/public/sitemap.xml` when the landing copy changes — it
      is hand-maintained, nothing generates it.
- [ ] **Add the staging net** — on Cloudflare a non-`main` `--branch` publishes a preview
      URL at no cost, so this is a second trigger in `pages.yml` rather than a separate host.

**What Cloudflare does *not* fix (consequences of staying private):**

- [x] **Downloads now have a public host — Cloudflare R2 at `dl.codescry.app`**
      (decided 2026-09-18). `.github/workflows/dl-publish.yml` fires when a Release is
      *published*, verifies the assets against `SHA256SUMS`, rewrites `latest.json` to
      point at R2, and uploads `/<tag>/<asset>` (immutable), `/latest.json`, `/SHA256SUMS`
      and `/latest/codescry-<platform>.<ext>`. The updater endpoint in `tauri.conf.json`
      and the landing buttons point there. Remaining manual steps:
      - [ ] R2 -> Create bucket `codescry-dl`; Settings -> Public access -> custom domain
            `dl.codescry.app`.
      - [ ] R2 -> Manage API tokens -> Object Read & Write; store `R2_ACCESS_KEY_ID`,
            `R2_SECRET_ACCESS_KEY`, `R2_ACCOUNT_ID` as repo secrets.
      - [ ] Re-publish `v1.0.0` with `workflow_dispatch` (input `tag: v1.0.0`) to backfill
            the bucket, then click each download button on the live site.
      The `DOWNLOAD_URL_WINDOWS/LINUX/MACOS` variables (§2) are now optional: unset, the
      buttons use the `dl.codescry.app/latest/...` aliases baked into `landing.html`.
- [x] **The download/docs links are off GitHub** (2026-09-18). Downloads + "verify
      checksums" -> `dl.codescry.app`; changelog, user guide and system requirements ->
      `/CHANGELOG.md`, `/USER_GUIDE.md`, `/REQUIREMENTS.md`, copied into `dist-site/` by
      `vite.site.config.ts` and required by `check-site-assets.mjs` (same trick as
      `/LICENSE.txt` and `/PRIVACY.md`). The app's About panel license link now points at
      `codescry.app/LICENSE.txt`, and the updater toast at `codescry.app/#get`.
- [ ] **The support-model links still 404 — needs a decision (§4).** `contact.html` is built
      around a *public issue tracker*: "Open an issue", "OPEN A GITHUB ISSUE", "existing
      issues", plus the meta/OG copy and the footer's "No form to a server... and a public
      issue tracker". The landing footer's "Community" and "Report an issue" and the app's
      `feedback`/`repoUrl` in `src/i18n/en.ts` (+ `commands.rs:723`, which builds
      `issues/new`) point the same way. Private repo = no public tracker, so pick one:
      **(a)** email-only — rewrite the contact copy around `support@codescry.app`, drop the
      issue buttons, and drop the About panel's "Source code" row; **(b)** open a small
      public `codescry-issues` repo that holds nothing but the tracker, and repoint
      everything at it. Until then these are the only known dead links on the site.
- [ ] **Branch protection stays unavailable** — rulesets 403 on a private free-plan repo, so
      the CI gates report but cannot be *required*. Accept it, or take GitHub Pro.
- [ ] `/admin` renders nothing until the FastAPI backend has a public origin — Cloudflare
      Pages is static-only. Set the repo variable `API_BASE_URL` (mapped to
      `VITE_API_BASE_URL` in `pages.yml`); empty means same-origin `/api/*`, which Pages
      does not serve.

## 4. Decisions to confirm (cheap, but yours to make)

- [ ] **Model default**: `gemma3:4b` chosen for vision (UI axis). If most users won't use
      the UI axis, `qwen3:4b` grades code better. Catalog is in `src-tauri/src/model.rs`.
- [ ] **Unused scaffold parts**: `backend/`, Capacitor config, `fastlane/`, and the
      android/ios release workflows are unused by this product (spec: fully local,
      desktop-only). Keep (harmless, CI-green) or delete in a `chore:` commit.
- [ ] `MASTERPROMPT.md` is deleted in the working tree (pre-existing) — commit the
      deletion or restore it.
- [ ] **Support model, now that the repo is private for good** (blocks the last dead links,
      §3). The contact page, the landing footer and the app's About panel all promise a
      *public GitHub issue tracker* that no longer exists for visitors. Either **(a)**
      email-only — rewrite `contact.html` around `support@codescry.app`, drop the issue
      buttons and the About panel's "Source code" row; or **(b)** a small public
      `codescry-issues` repo that holds only the tracker, with `en.ts`, `contact.html`,
      `landing.html` and `commands.rs:723` repointed at it. Nothing else on the site is
      broken, so this is the whole remaining surface.

## 5. Post-MVP backlog (spec §3, deliberately not built)

- [ ] P2 — multiple root folders (data model supports it; UI is single-root).
- [ ] P3 — opportunistic UI auto-capture for runnable web projects (empty-state affordance exists).
- [ ] P4 — richer multi-model switching (basic catalog switcher exists in Settings).
- [ ] P5 — custom marker-file rules + per-type rubric editing.
- [ ] P6 — snooze-age escalation on persisting criticals (age badge exists in History).
- [ ] Registry coverage beyond npm/PyPI/NuGet; `Pipfile`/poetry-lock parsing for Python.
- [ ] Landing: real product screenshots for the gallery section (currently the design's
      HTML/CSS recreations of the app views).
