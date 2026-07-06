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
      optionally set `VITE_DOWNLOAD_URL_WINDOWS/LINUX/MACOS` in CI for direct asset links.
- [ ] Desktop signing (see `docs/DEPLOYMENT.md`): macOS notarization cert + Windows
      code-signing cert → CI secrets. Unsigned builds work for testing.
- [ ] First tag → check `desktop-release.yml` produces .msi / .AppImage+.deb / .dmg.

## 4. Landing page deploy

- [ ] `npm run build` produces `frontend/dist/landing.html` + assets — deploy that as the
      static site for **codescry.app** (any static host; no server needed).
- [ ] DNS for codescry.app.
- [ ] Verify OS detection + mobile layout on a phone (unsupported-OS note should show).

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
