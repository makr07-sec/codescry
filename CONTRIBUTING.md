# Contributing — Codescry

Thanks for helping out. Codescry is a **local-first desktop app** (Tauri 2 + React), so most
contributions touch either the shared frontend in `frontend/` or the Rust shell in `src-tauri/`.

## Dev setup

**Prerequisites**

- **Node 24** (`frontend/.nvmrc`, the same version CI and Vercel use) and npm.
- **Rust** via [rustup](https://rustup.rs) — `src-tauri` needs `rust-version` 1.77.2 or newer.
- Platform toolchain for Tauri: on **Windows** the Visual Studio "Desktop development with C++"
  workload; on **Linux** the webkit2gtk dev packages (`libwebkit2gtk-4.1-dev` et al.);
  on **macOS** Xcode command line tools.
- [**Ollama**](https://ollama.com) running on `127.0.0.1:11434` if you want to exercise analysis.
  The app downloads the model itself (default `gemma3:4b`) from onboarding/Settings — the model
  gate blocks scans until one is present.

**Run it**

```bash
cd frontend && npm ci
npm run tauri:dev        # the real app (desktop shell) — use this for anything engine-related
npm run dev              # web preview of the shared UI only; no Rust backend, onboarding-ish
```

The web preview has no IPC layer behind it, so scans, the results store and the model engine are
unavailable there. Anything touching `src-tauri/` must be verified through `npm run tauri:dev`.

Landing page (`frontend/landing.html`) is a second Vite entry and builds with the SPA.

## Before you open a PR

```bash
cd frontend
npm run typecheck && npm test && npm run e2e
```

All three must pass. Notes:

- `npm run e2e` (Playwright) builds and serves the SPA on port 4173 itself — no separate server
  needed. First run may need `npx playwright install chromium`.
- CI runs `typecheck`, `test`, `e2e` and `cargo test` in separate jobs, so a green local run of
  all three is the fastest way to keep a PR green.
- If you changed `src-tauri/`, also run `cargo fmt` and `cargo clippy` — CI runs neither, and
  `desktop-release.yml` builds the real bundles after a tag.
- UI strings belong in `frontend/src/i18n/en.ts`, not inline in components.

### If you added, removed or upgraded a dependency

Regenerate the notices file in the same commit:

```bash
cd frontend && npm run licenses
```

`THIRD_PARTY_NOTICES.md` is generated from `frontend/package-lock.json` and
`src-tauri/Cargo.lock` — never edit it by hand. CI runs `npm run licenses:check` in the frontend
job and **fails the build** if the file does not match the current dependency set; the fix is the
one command above, then commit the regenerated file. This covers npm and Cargo, so a `cargo add`
or a Tauri version bump needs it too, and `src-tauri/Cargo.lock` is committed for that reason.

Then check what you pulled in:

```bash
cd frontend && npm run audit        # fails on high/critical advisories
cd backend  && python scripts/check_audit.py
```

Both run in the `Security audit` workflow and **fail the build** — a new dependency with a
known high-severity advisory does not merge. If there is genuinely no fix, accept it explicitly
in `frontend/.npm-audit-allow.json` / `backend/.pip-audit-allow.json` with a reason and an expiry
date; see [docs/RUNBOOK.md](docs/RUNBOOK.md) → "Dependency audits".

## Conventional Commits (required)

`commitlint` enforces [Conventional Commits](https://www.conventionalcommits.org) and
semantic-release reads them to decide the version:

| Type | Effect |
|---|---|
| `feat` | minor bump |
| `fix`, `perf` | patch bump |
| `BREAKING CHANGE:` footer (or `!`) | major bump |
| `refactor`, `docs`, `style`, `test`, `build`, `ci`, `chore`, `revert` | no release |

Allowed types are exactly the list in [commitlint.config.js](commitlint.config.js) — anything else
fails the hook. Keep the subject imperative and under ~72 chars; put the "why" in the body.

```
feat(scan): skip vendored directories during project detection

Bloat axis was counting node_modules against the health score.
```

## Branches & PRs

- Branch from `main`; never commit to `main` directly.
- Name branches `<type>/<short-slug>` matching the commit type — `feat/priority-list`,
  `fix/registry-timeout`, `docs/contributing`.
- Keep a PR to one logical change. Rust + frontend changes that ship together are fine;
  unrelated drive-by refactors are not.
- PR description: what changed, why, and how you verified it (which of dev/test/e2e you ran, and
  on which OS if it's platform-specific). Link the issue with `Closes #123`.
- Keep CI green and get a review before merge. Merging to `main` runs semantic-release, which tags
  `vX.Y.Z` and triggers the desktop bundles — so a merged `feat`/`fix` ships.
- Never commit secrets, signing keys or keystores; those live in CI secrets only.

## Filing issues

Open issues at **https://github.com/makr07-sec/codescry/issues**.

Include: OS + app version, what you did, what happened vs. what you expected, and relevant log
lines from the run log. For analysis problems also include the model name and whether registry
checks are enabled. Since Codescry is local-first, **redact project paths and any code snippets
you don't want public** — we can reproduce from a description; we can't from your private repos.

For a suspected vulnerability, don't open a public issue — report it privately through GitHub
Security Advisories on the repo, or contact the maintainer directly.

## What `backend/` is for

Codescry the *app* is desktop-only and fully local — it never calls a server. The FastAPI
service in `backend/` exists for exactly one thing: the **website's** admin console at
`codescry.app/admin` (SSO, site traffic, accounts, payments). **Don't wire app features
through it.** The template's mobile scaffold (Capacitor, fastlane) was removed 2026-09-19.

Further reading: [CLAUDE.md](CLAUDE.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md),
[docs/RUNBOOK.md](docs/RUNBOOK.md), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## License of contributions

Codescry is licensed under the PolyForm Noncommercial License 1.0.0 and also sold under commercial
licenses. By opening a pull request you agree that your contribution may be distributed under both:
the PolyForm license and any commercial license HelveticLabs grants.
