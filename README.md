# Codescry

**Codescry** (codescry.app) is a local-first desktop instrument for solo developers who
accumulate more projects than they can maintain. Point it at a folder of projects and an
**on-device model** grades every one across five axes — missing pieces, feature gaps,
outdated tech, UI quality, bloat — into severity-ranked reports, a portfolio heatmap and a
cross-project priority list. A second module turns an "About Me" profile into categorized,
effort/impact-tagged personal project ideas.

**Nothing leaves the machine.** No account, no telemetry, no cloud. The single opt-in
network touchpoint is dependency-version lookups against public registries
(npm · PyPI · NuGet) for the Outdated-tech axis — one click disables even that.

## Stack

- `frontend/` — shared Vite + React + **TypeScript (strict)** SPA (Vitest + Playwright).
  Also builds `landing.html`, the static marketing page for codescry.app.
- `src-tauri/` — Tauri 2 desktop shell (Rust): SQLite results store, project detection,
  scan orchestration, registry clients, and the model-engine adapter (local
  [Ollama](https://ollama.com) server on `127.0.0.1`, JSON-schema-constrained output).
- `backend/` — scaffold-optional FastAPI; **unused by Codescry** (fully local product).
- `.github/workflows/` — `ci`, `release` (semantic-release), `desktop-release`, `security`.

## Run it

```bash
cd frontend && npm ci
npm run tauri:dev        # the real app (desktop shell)
npm run dev              # web preview of the shared UI (no engine — onboarding only)
npm run typecheck && npm test && npm run e2e
```

Desktop prerequisites: Rust (`rustup`), and on Windows the Visual Studio
"Desktop development with C++" workload. Analysis needs a local model engine:
install [Ollama](https://ollama.com) — Codescry handles the model download
(default `gemma3:4b`, vision-capable for the UI axis) from onboarding/Settings.

## Release model

Push to `main` → semantic-release tags `vX.Y.Z` → the tag triggers desktop bundles for
macOS / Windows / Linux. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and [CLAUDE.md](CLAUDE.md).
