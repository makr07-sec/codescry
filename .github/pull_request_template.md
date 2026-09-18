## What & why

<!-- What changes, and the problem it solves. Link the issue: Closes #123 -->

## How

<!-- Notable implementation choices, trade-offs, anything a reviewer would otherwise have to reverse-engineer. -->

## Verification

Run from `frontend/`:

- [ ] `npm run typecheck` passes
- [ ] `npm test` passes
- [ ] `npm run e2e` passes (or: not affected — say why below)
- [ ] Rust side builds if touched: `cargo check --manifest-path src-tauri/Cargo.toml`
- [ ] Exercised in the desktop app (`npm run tauri:dev`), not just in tests

<!-- Paste failures or explain skips here. -->

## Checklist

- [ ] Title follows [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:` …) — it feeds semantic-release
- [ ] Breaking change marked with `!` and a `BREAKING CHANGE:` footer, or none
- [ ] New/changed UI strings live in `frontend/src/i18n/en.ts`, not inline
- [ ] Stays local-first: no accounts, no telemetry, no cloud inference; any new network call is opt-in and documented
- [ ] No secrets, keystores, provisioning profiles, or absolute personal paths committed
- [ ] Docs updated if behaviour or data location changed (`docs/`, `CLAUDE.md`)

## Screenshots

<!-- For UI changes. Light and dark if the change is visual. -->
