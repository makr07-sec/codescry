# TODO — Codescry

What's left after the initial implementation (2026-07-06, branch `feat/implement-app`).
Code is feature-complete per `handoff/Codescry-Spec-v1.0.md` (MVP F1–F16 + Scan History);
everything below is verification, environment, and release work.

## 1. Verify the Rust side compiles (blocking)

The frontend is fully checked (tsc, vitest 7/7, Playwright 2/2, prod build), but
`src-tauri/` **has never been compiled on this machine** — the VS C++ toolset is broken
(MSVC libs + Windows SDK missing, `vcvarsall.bat` gone).

- [ ] Visual Studio Installer → modify **Visual Studio Community 2022** → add workload
      **"Desktop development with C++"** (needs admin; the quiet CLI attempt failed without elevation).
- [ ] Then, from **PowerShell** (not Git Bash — its GNU `link` shadows MSVC `link.exe`):
      ```powershell
      cd src-tauri
      cargo check
      ```
- [ ] Fix whatever the compiler flags (expect minor issues — the code was review-verified only).

## 2. First real run

- [ ] Install [Ollama](https://ollama.com) and make sure it's running (`http://127.0.0.1:11434`).
- [ ] `cd frontend && npm run tauri:dev`
- [ ] Walk onboarding: pick a real projects folder → download `gemma3:4b` from the model
      step → finish → run first scan.
- [ ] Sanity-check each axis on one project: missing pieces, features, outdated
      (needs network), UI (attach a screenshot), bloat.
- [ ] Re-scan after fixing something → confirm resolved/reopened logic + History diff.
- [ ] Test "Go fully offline" → Outdated axis shows em-dash/offline state, nothing else breaks.
- [ ] Toggle light theme + compact density — check nothing looks broken.

## 3. Repo / release plumbing

- [ ] Create the GitHub repo (`makr07-sec/codescry`) and push — the branch is unpushed;
      **review the diff first** (`git status`, ~40 new files).
- [ ] Commit style: Conventional Commits (semantic-release is wired).
- [ ] Landing download links currently point at
      `https://github.com/makr07-sec/codescry/releases/latest` — after the first release,
      optionally set repo **variables** `DOWNLOAD_URL_WINDOWS/LINUX/MACOS`
      (Settings → Secrets and variables → Actions → Variables). `pages.yml` maps them to
      `VITE_DOWNLOAD_URL_*`; unset simply keeps the `releases/latest` fallback.
- [ ] **Clear the advisory backlog before the first push** — the dependency audits now fail
      instead of reporting (`docs/RUNBOOK.md` → "Dependency audits"), and `cd frontend &&
      npm run audit` currently lists **25 high/critical advisories**, all with semver-compatible
      fixes (`tar` critical; `undici`/`postcss`/`nanoid`/`brace-expansion`/`@xmldom/xmldom` in
      build tooling; a `react-router` RSC-mode issue the local HashRouter never reaches).
      Fix: `npm audit fix` → `npm run licenses` → `npm run typecheck && npm test && npm run e2e`.
      **npm 11.4.2 on this machine crashes** (`Cannot read properties of null (reading 'edgesOut')`)
      even after a clean `npm ci` — run the fix on Node 20 / npm 10 or from WSL.
- [ ] Desktop signing (see `docs/DEPLOYMENT.md`): macOS notarization cert + Windows
      code-signing cert → CI secrets. Unsigned builds work for testing.
- [ ] First tag → check `desktop-release.yml` produces .msi / .AppImage+.deb / .dmg.

## 4. Landing page deploy (codescry.app)

Build + deploy are wired (2026-09-04): `frontend/vite.site.config.ts` builds the landing
entry alone with `base: "/"` into `frontend/dist-site/` (renames `landing.html` →
`index.html`, emits `CNAME`, copies `LICENSE` → `LICENSE.txt`);
`frontend/scripts/check-site-assets.mjs` fails the build if any root-absolute reference
is missing; `.github/workflows/pages.yml` builds on PRs and deploys to GitHub Pages on
push to `main`. Run it locally with `cd frontend && npm run build:site`.

**Manual steps — nothing deploys until these are done:**

- [ ] Commit the untracked site assets — `frontend/public/404.html`,
      `frontend/public/robots.txt`, `frontend/public/sitemap.xml`. Without them the
      deploy ships no crawler files and `check-site-assets.mjs` fails on the missing
      `/404.html`, `/robots.txt`, `/sitemap.xml`.
- [ ] GitHub repo → **Settings → Pages → Source = "GitHub Actions"** (not "Deploy from a
      branch"). Must be set before the first `pages.yml` run, or `deploy-pages` errors.
- [ ] DNS for **codescry.app** at the registrar:
      - `A` @ → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
      - `AAAA` @ → `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`
      - `CNAME` www → `makr07-sec.github.io`
- [ ] Settings → Pages → wait for the DNS check to pass, then tick **Enforce HTTPS**
      (Let's Encrypt cert issues a few minutes after the records resolve). The `CNAME`
      file is emitted by every site build, so the custom domain survives redeploys.
- [ ] After the first deploy, hit the live host and confirm `/`, `/favicon.ico`,
      `/appicon-192.png`, `/appicon-512.png`, `/robots.txt`, `/sitemap.xml`,
      `/LICENSE.txt` and an unknown path (→ `/404.html`) all behave. These are verified
      against a local root server in CI, but not against the real host.
- [ ] Verify OS detection + mobile layout on a phone (unsupported-OS note should show).
- [ ] Bump `<lastmod>` in `frontend/public/sitemap.xml` when the landing copy changes —
      it is hand-maintained, nothing generates it.
- [ ] **Add the staging net** — it already exists, but is not wired into this repo yet.
      Point it at the same `frontend/dist-site/` artifact as a pre-prod preview target
      before codescry.app goes live. No hosted backend is involved (`backend/` is
      unused), so this is static-only.
- [ ] *(only if moving off GitHub Pages)* Cloudflare Pages instead: drop the `deploy` job
      and `upload-pages-artifact` from `pages.yml`, run `cloudflare/wrangler-action` with
      `pages deploy frontend/dist-site --project-name codescry`, and add
      `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` secrets. The build job and asset
      verification stay as-is.

## 5. Decisions to confirm (cheap, but yours to make)

- [ ] **Model default**: `gemma3:4b` chosen for vision (UI axis). If most users won't use
      the UI axis, `qwen3:4b` grades code better. Catalog is in `src-tauri/src/model.rs`.
- [ ] **Unused scaffold parts**: `backend/`, Capacitor config, `fastlane/`, and the
      android/ios release workflows are unused by this product (spec: fully local,
      desktop-only). Keep (harmless, CI-green) or delete in a `chore:` commit.
- [ ] `MASTERPROMPT.md` is deleted in the working tree (pre-existing) — commit the
      deletion or restore it.

## 6. Post-MVP backlog (spec §3, deliberately not built)

- [ ] P2 — multiple root folders (data model supports it; UI is single-root).
- [ ] P3 — opportunistic UI auto-capture for runnable web projects (empty-state affordance exists).
- [ ] P4 — richer multi-model switching (basic catalog switcher exists in Settings).
- [ ] P5 — custom marker-file rules + per-type rubric editing.
- [ ] P6 — snooze-age escalation on persisting criticals (age badge exists in History).
- [ ] Registry coverage beyond npm/PyPI/NuGet; `Pipfile`/poetry-lock parsing for Python.
- [ ] Landing: real product screenshots for the gallery section (currently the design's
      HTML/CSS recreations of the app views).
