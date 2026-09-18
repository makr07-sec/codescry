# CLAUDE.md — codescry

Project memory for Claude sessions. Generated from `app-template`.

## What this is

Codescry — a **local-first desktop app** (Tauri) that audits a whole folder of projects
with an on-device model: five analysis axes (missing / feature / outdated / ui / bloat),
severity-ranked findings, health scores, portfolio heatmap + priority list, plus an
"About Me" → personal-idea-generator module. **No accounts, no telemetry, fully local**;
the only opt-in network use is registry version checks (npm/PyPI/NuGet). Spec + design:
`handoff/`. Scaffold also carries Capacitor/fastlane (mobile) — **unused by this product**.
The FastAPI backend is used for exactly one thing: the **website's** admin console at
`codescry.app/admin` (HelveticLabs SSO, site traffic, accounts, payments). The app never
calls it — don't wire app features through it.

Key implementation points:

- Data layer: SQLite (rusqlite) in the Tauri app-data dir — `src-tauri/src/db.rs`/`store.rs`.
- Model engine: adapter over a local Ollama server (`127.0.0.1:11434`), JSON-schema
  constrained output, one bounded retry (`src-tauri/src/model.rs`). Model gate blocks runs.
- Scan queue with pause/cancel/skip + streamed `run:status`/`run:log` events (`scan.rs`).
- Health score hardcoded 15/5/1; finding fingerprints drive resolve/snooze/reopened.
- UI strings live in `frontend/src/i18n/en.ts` (EN-only, externalized).
- Landing page = second Vite entry `frontend/landing.html` (v2 layout, teal accent).
- Website admin console = `frontend/admin.html` + `src/landing/admin.ts` (vanilla TS like the
  other site pages), served at `/admin`; API in `backend/src/app/` (`routes/auth_helvetic.py`,
  `routes/admin.py`, `services/plausible.py`, `services/payments.py`).

## Tech stack

- **Shared frontend:** Vite + React + TypeScript (strict), Vitest, Playwright. In `frontend/`.
- **Desktop:** Tauri 2 (`src-tauri/`, Rust). Bundles for macOS/Windows/Linux.
- **Mobile:** Capacitor 6 (`frontend/capacitor.config.ts`; native `android/`/`ios/` generated via `npx cap add`). fastlane lanes in `fastlane/`.
- **Backend (optional):** FastAPI, Python 3.12, `backend/` — same canon as web-template. Delete if fully local.

## Layout

```
frontend/    shared Vite/React/TS SPA + capacitor.config.ts, e2e/
src-tauri/   Tauri desktop shell (Cargo.toml, tauri.conf.json, src/main.rs, icons/)
backend/     OPTIONAL FastAPI (src/app/, Dockerfile, pyproject.toml)
fastlane/    Fastfile + Appfile for store uploads
docs/        ARCHITECTURE, RUNBOOK, USER_GUIDE (data location + backup/restore), DEPLOYMENT, STORE_LISTING
.github/     workflows/ (ci, desktop-release, android-release, ios-release, release, security), dependabot.yml
```

## Commands

```bash
cd frontend && npm ci
npm run dev            # web preview of the shared UI
npm run tauri:dev      # desktop (Tauri)
npm run build && npx cap sync && npm run cap:android   # mobile (Android)
npm run typecheck && npm test && npm run e2e
# optional backend
cd backend && pip install -e ".[dev]" && pytest -m regression
```

## Release model

Push to `main` → `release.yml` (semantic-release) tags `vX.Y.Z` + CHANGELOG + GitHub Release.
The tag triggers `desktop-release.yml` (Tauri bundles), `android-release.yml` and
`ios-release.yml` (fastlane → Play / TestFlight). See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Conventions

- Conventional Commits required. TypeScript strict; mypy strict (backend).
- Keep one shared frontend codebase for desktop + mobile; branch behavior at runtime, not by forking UI.
- Secrets only in CI / `.env`; never commit signing keys, keystores, or provisioning profiles.
