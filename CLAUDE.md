# CLAUDE.md — codescry

Project memory for Claude sessions. Generated from `app-template`.

## What this is

Codescry — a **local-first desktop app** (Tauri) that audits a whole folder of projects
with an on-device model: five analysis axes (missing / feature / outdated / ui / bloat),
severity-ranked findings, health scores, portfolio heatmap + priority list, plus an
"About Me" → personal-idea-generator module. **No accounts, no telemetry, fully local**;
the only network use is registry version checks (npm/PyPI/NuGet) and the launch update check,
both on by default and both stopped by "Go fully offline" (never call them opt-in). Spec + design:
`handoff/`. Desktop-only: the Capacitor/fastlane mobile scaffold was removed 2026-09-19.
The FastAPI backend is used for exactly one thing: the **website's** admin console at
`codescry.app/admin` (HelveticLabs SSO, site traffic, accounts, payments). The app never
calls it — don't wire app features through it.

Key implementation points:

- Data layer: SQLite (rusqlite) in the Tauri app-data dir — `src-tauri/src/db.rs`/`store.rs`.
- Model engine: adapter over a local Ollama server (`127.0.0.1:11434`), JSON-schema
  constrained output, one bounded retry (`src-tauri/src/model.rs`). Model gate blocks runs.
- Scan queue with pause/cancel/skip + streamed `run:status`/`run:log` events (`scan.rs`).
- Health score hardcoded 15/5/1; finding fingerprints drive resolve/snooze/reopened.
- UI strings: `frontend/src/i18n/en.ts` and `de.ts` (same type, so a missing German text fails
  the build); read them through `strings` from `src/i18n`.
- Landing page = second Vite entry `frontend/landing.html` (v2 layout, teal accent).
- Website admin console = `frontend/admin.html` + `src/landing/admin.ts` (vanilla TS like the
  other site pages), served at `/admin`; API in `backend/src/app/` (`routes/auth_helvetic.py`,
  `routes/admin.py`, `services/plausible.py`, `services/payments.py`).

## Tech stack

- **Shared frontend:** Vite + React + TypeScript (strict), Vitest, Playwright. In `frontend/`.
- **Desktop:** Tauri 2 (`src-tauri/`, Rust). Bundles for macOS/Windows/Linux.
- **Backend:** FastAPI, Python 3.12, `backend/` — serves the website's admin console only (see above). Not optional; `/admin` is dead without it.

## Layout

```
frontend/    Vite/React/TS SPA (app + website entries), e2e/
src-tauri/   Tauri desktop shell (Cargo.toml, tauri.conf.json, src/main.rs, icons/)
backend/     FastAPI for the website admin console (src/app/, Dockerfile, pyproject.toml)
docs/        ARCHITECTURE, RUNBOOK, USER_GUIDE (data location + backup/restore), DEPLOYMENT
.github/     workflows/ (ci, desktop-release, dl-publish, msstore, pages, release, security), dependabot.yml
```

## Commands

```bash
cd frontend && npm ci
npm run dev            # web preview of the shared UI
npm run tauri:dev      # desktop (Tauri)
npm run typecheck && npm test && npm run e2e
# optional backend
cd backend && pip install -e ".[dev]" && pytest -m regression
```

## Release model

Push to `main` → `release.yml` (semantic-release) tags `vX.Y.Z` + CHANGELOG + GitHub Release.
The tag triggers `desktop-release.yml` (Tauri bundles) and, once a Release is published,
`dl-publish.yml` (assets → the public mirror repo `codescry-downloads`). See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

**User release notes** live in `docs/RELEASE_NOTES.md`, written by hand: one entry per
released version (the number this PR releases, which the squash title's type decides —
the user-changelog script prints it; today's date), plain words, nothing internal
(no admin tools, security specifics, repo files, private links or issue numbers). They feed
"What's new", the site's `/changelog` page and the public download release notes. The root
`CHANGELOG.md` is semantic-release's developer log and never reaches users. Check with the
user-changelog skill before every PR.

## Conventions

- **Every text a person reads exists in English and German** — screens, native dialogs, Rust
  messages and findings (`tr("English", "Deutsch")` / `trf!` from `src-tauri/src/i18n.rs`; stored
  enum values stay English), website (`data-de` next to the English in the page, `tr()` from
  `src/landing/i18n.ts`), guide and requirements (`docs/*.de.md`, same headings), store listing.
  German is Swiss: "ss", never the sharp s, and "du". Legal texts and changelog entries stay
  English. `src/i18n/literals.test.ts` and `src/landing/siteI18n.test.ts` fail on English-only
  text; check new screens in German in the 980 px window and the site at 320 px. Method:
  app-template `docs/I18N.md`.
- **Text is never cut off.** No `text-overflow: ellipsis`, `nowrap` or clipping on anything a
  person reads. Let it wrap (`overflow-wrap: anywhere` for URLs and paths) and check a 320px
  phone width, not only the desktop.
- Conventional Commits required. TypeScript strict; mypy strict (backend).
- Keep one shared frontend codebase for desktop + mobile; branch behavior at runtime, not by forking UI.
- Secrets only in CI / `.env`; never commit signing keys, keystores, or provisioning profiles.
