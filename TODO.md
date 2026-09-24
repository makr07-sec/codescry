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

- [x] **MSVC installed 2026-09-20** — VS Build Tools 14.44 + Windows SDK 10.0.26100, via
      `winget`, which needed **no** elevation after all. `cargo check` clean, `cargo test`
      25/25, and `tauri build --no-bundle` produced a real `codescry.exe` (18.2 MB). The
      desktop toolchain is no longer a blocker.
- [x] **Confirmed: use PowerShell, not Git Bash.** Git Bash's GNU `link` does shadow MSVC's
      `link.exe` — reproduced, and it is what the first failed build ran into.
- [x] **Ollama installed and verified 2026-09-20** (v0.34.2, serving on 127.0.0.1:11434).
      `gemma3:4b` pulled (3.11 GB). Smoke-tested through `/api/chat`: text replies, and
      **vision works** — it read the word off a generated button image, which is the whole
      reason this model is the default. The UI axis has something to run on.
- [x] **`npm run tauri:dev` fixed 2026-09-19 — the script was wrong, not the docs.** The CLI
      only searches downward for `tauri.conf.json`, and `src-tauri/` is a sibling of
      `frontend/`, so running it from `frontend/` panicked. The three scripts now `cd ..`
      first (`"tauri:dev": "cd .. && tauri dev"`); npm keeps `node_modules/.bin` on PATH as
      an absolute path, so the binary still resolves. Fixing the script rather than the prose
      keeps all ten places that document `npm run tauri:dev` correct. Verified with
      `npm run tauri -- info`, which now reads the config (`frontendDist: ../frontend/dist`)
      instead of panicking.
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

- [x] **Advisory backlog cleared 2026-09-19 — it was Capacitor all along.** The 25 high+
      advisories were not the app's: `tar` (critical), `@xmldom/xmldom` (8) and most of the
      rest came in transitively through `@capacitor/cli`, which this desktop-only product
      never used. Deleting the mobile scaffold (§4) removed them wholesale. `npm audit` now
      reports **0 vulnerabilities** over 226 packages and `npm run audit` passes
      ("no unaccepted npm advisories at high or above"). No allow-list entries were needed,
      the npm 11.4.2 `edgesOut` crash never came into it, and `THIRD_PARTY_NOTICES.md` was
      regenerated (13 npm, 538 cargo).
- [ ] **Desktop code-signing certificates** (`docs/DEPLOYMENT.md` → OS code signing). The
      updater's minisign key is already wired and pairing-verified; this is the OS-level
      signature on top of it.
      - [ ] **macOS — doable now, no Mac needed.** Apple Developer Program covers it; key + CSR
            are generated at `~/.signing/`. Upload the CSR as a *Developer ID Application*, build
            the `.p12` with `~/.signing/make-p12.sh`, add the six `APPLE_*` secrets.
      - [ ] **Windows — blocked on buying a certificate**, and not via the `.pfx` path in the
            workflow: no CA has issued an exportable key since 1 June 2023, so a bought cert means
            rewiring the Windows leg onto `bundle.windows.signCommand`. The Store is closed to
            this app too — MSIX blocks the loopback to Ollama. Unsigned ships fine meanwhile;
            SmartScreen warns, and `frontend/landing.html` already carries the `.dl-warn` notice.
- [x] **Repo visibility — decided 2026-09-18: stays private.** `makr07-sec/codescry` is
      private on a free plan. That one setting costs three things, accepted knowingly:
      GitHub Pages will not deploy (hence Cloudflare Pages, §3), branch protection /
      rulesets return 403 so the CI gates report but cannot be *required*, and every
      `github.com/makr07-sec/codescry/*` link on the site 404s for visitors. Revisit by
      flipping visibility (the repo is MIT-licensed and carries no secrets — audited
      2026-09-18: only `.env.example` tracked, no key material, 833 KiB of history) or by
      taking GitHub Pro for protection alone. Downloads have a public host, the mirror
      repo `makr07-sec/codescry-downloads` (§3), so the repo **variables**
      `DOWNLOAD_URL_WINDOWS/LINUX/MACOS` (Settings -> Secrets and variables -> Actions ->
      Variables) are optional overrides only: `pages.yml` maps them to
      `VITE_DOWNLOAD_URL_*`, and unset falls back to the same mirror links in `landing.html`.

## 3. Landing page deploy (codescry.app)

**Superseded 2026-09-23/25:** the site is on **Vercel** (`pages.yml`, project
`codescry-site`, not Git-linked), and downloads are release files of the public repo
`makr07-sec/codescry-downloads` (`dl-publish.yml`). The Cloudflare notes below are the
original plan, kept for the record. See `docs/DEPLOYMENT.md` -> "Public site + download host".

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

- [x] **Downloads have a public host — the mirror repo `makr07-sec/codescry-downloads`**
      (2026-09-25; replaces the R2 plan of 2026-09-18, which never went live: the bucket
      and the `dl.codescry.app` DNS record were never created, so every build up to then
      checked a host that did not exist). `.github/workflows/dl-publish.yml` fires when a
      Release is *published*, runs `scripts/mirror-downloads.mjs` (verify against
      `SHA256SUMS`, stable per-platform names, `latest.json` pointed at the copies) and
      publishes the result as the same tag in the mirror. The updater endpoint in
      `tauri.conf.json`, the landing buttons and the status page point there. v1.2.4 is
      backfilled, `latest.json` included. Remaining manual step:
      - [ ] Fine-grained token with Contents: Read and write on `codescry-downloads`
            only, stored as the repo secret `DOWNLOADS_REPO_TOKEN`.
- [x] **The download/docs links are off GitHub** (2026-09-18). Downloads + "verify
      checksums" -> the public mirror repo; changelog, user guide and system requirements ->
      `/CHANGELOG.md`, `/USER_GUIDE.md`, `/REQUIREMENTS.md`, copied into `dist-site/` by
      `vite.site.config.ts` and required by `check-site-assets.mjs` (same trick as
      `/LICENSE.txt` and `/PRIVACY.md`). The app's About panel license link now points at
      `codescry.app/LICENSE.txt`, and the updater toast at `codescry.app/#get`.
- [x] **Support-model dead links fixed 2026-09-19 — option (a), email-only.** Every
      reference to a public tracker is gone: `contact.html` (channel grid, composer buttons,
      duplicate-search bullet, footer, meta/OG copy, the "PUBLIC ISSUE TRACKER" strapline),
      `landing.html`'s footer, `en.ts` (`feedbackUrl` → `support@codescry.app`, the
      `repo`/`repoUrl` pair dropped), the About panel's "Source code" row in `Settings.tsx`,
      and `commands.rs::open_feedback_page` (now a `mailto:`, which also retired
      `update::REPO` — its only caller). `contactForm.ts` was rewritten email-only and its
      mail button is now a real `<a href="mailto:">` rather than a JS `window.location`
      assignment, so it survives middle-click, "copy link address" and keyboard use.
      `contact.spec.ts` rewritten: 5 tests including one that walks every `<a href>` on the
      page and asserts none points at an issue tracker. Verified: typecheck, 140 unit tests,
      site build, 20/20 e2e.
- [ ] **Branch protection stays unavailable** — rulesets 403 on a private free-plan repo, so
      the CI gates report but cannot be *required*. Accept it, or take GitHub Pro.
- [ ] `/admin` renders nothing until the FastAPI backend has a public origin — Cloudflare
      Pages is static-only. Set the repo variable `API_BASE_URL` (mapped to
      `VITE_API_BASE_URL` in `pages.yml`); empty means same-origin `/api/*`, which Pages
      does not serve.

## 4. Decisions to confirm (cheap, but yours to make)

- [x] **Model default — decided 2026-09-19: `gemma3:4b` stays.** Not because it is better
      overall (`qwen3:4b` does grade code more strongly) but because it is the only small
      model in the catalog with vision, and without vision the **UI axis cannot run at all** —
      that is a whole axis lost, not a slightly weaker one. The "pick what you have installed"
      half is already built: `model.rs::installed_models()` queries Ollama's `/api/tags` and
      every catalog entry carries an `installed` flag; what is left is making the Settings
      picker surface that instead of listing the catalog flat.
- [x] **Scaffold cleared 2026-09-19 — but `backend/` was NOT unused.** This entry was wrong
      about it: `backend/` is the **website's admin console API** (`routes/admin.py` behind
      `require_admin`, HelveticOAuth SSO, Plausible traffic, payment reporting) and §3's own
      "`/admin` renders nothing until the FastAPI backend has a public origin" says so. It
      stays. Removed instead: `frontend/capacitor.config.ts`, the five `@capacitor/*` deps and
      their `cap:*` scripts, `fastlane/`, `android-release.yml`, `ios-release.yml` and
      `docs/STORE_LISTING.md`; CLAUDE.md, CONTRIBUTING.md, ARCHITECTURE, DEPLOYMENT and RUNBOOK
      updated to match. Side effect: the entire advisory backlog went with it (§2).
- [x] `MASTERPROMPT.md` — already gone from the working tree and from git; nothing left to do.
- [x] **Support model — decided 2026-09-19: (a) email-only, `support@codescry.app`.**
      Implemented in full; see §3 for the surface list and what was verified.
      **Not compiled here:** `commands.rs` could not be checked, because MSVC is still
      missing on this machine (VS is installed but the Windows SDK is not, and `link.exe`
      is not on PATH — `cargo check` fails in the build scripts). The edit is a `format!`
      swapped for a `String` literal plus one deleted `pub const`, so it is type-preserving,
      but it wants a `cargo check` once the C++ workload is in.

## 5. Post-MVP backlog (spec §3, deliberately not built)

- [ ] P2 — multiple root folders (data model supports it; UI is single-root).
- [ ] P3 — opportunistic UI auto-capture for runnable web projects (empty-state affordance exists).
- [ ] P4 — richer multi-model switching (basic catalog switcher exists in Settings).
- [ ] P5 — custom marker-file rules + per-type rubric editing.
- [ ] P6 — snooze-age escalation on persisting criticals (age badge exists in History).
- [ ] Registry coverage beyond npm/PyPI/NuGet; `Pipfile`/poetry-lock parsing for Python.
- [ ] Landing: real product screenshots for the gallery section (currently the design's
      HTML/CSS recreations of the app views).
