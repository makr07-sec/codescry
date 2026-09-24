# Architecture — codescry

## One UI, three shells

```
                 frontend/ (Vite + React + TS)
                   │                          │
        ┌──────────┘                          └───────────┐
        ▼                                                 ▼
  Tauri (src-tauri/)  ── app entry            website entries ── dist-site/
  Rust + WebView         builds to dist/      landing, legal, /admin
        │                                                 │
   desktop bundles                                   Vercel (codescry.app)
                                                          │
                                              HTTPS ──> backend/ FastAPI
                                                        (admin console only)
```

The app shell loads the SPA in `frontend/dist/`; the website entries build separately into
`frontend/dist-site/` (see `vite.site.config.ts`). Platform access (file system, notifications)
goes through Tauri commands behind a thin runtime adapter. **The app never calls the backend** —
only the website's `/admin` page does.

## Desktop (Tauri)

`src-tauri/` holds the Rust shell. `tauri.conf.json` points `frontendDist` at `../frontend/dist`
and runs the frontend's `dev`/`build` scripts. Rust commands (e.g. `greet`) are exposed via
`invoke_handler` and called from TS with `@tauri-apps/api`.

## Backend (admin console only)

`backend/` is a FastAPI service that serves the website's private admin console at
`codescry.app/admin`: HelveticLabs SSO (`routes/auth_helvetic.py`), account list, Plausible
site traffic (`services/plausible.py`) and payment reporting (`services/payments.py`). Every
route is gated by `require_admin`. The desktop app never touches it — keep it that way, or
the "nothing leaves your machine" promise stops being true.

The template's mobile scaffold (Capacitor, fastlane, android/ios release workflows) was
removed 2026-09-19: Codescry is desktop-only per spec.

## Conventions

TypeScript strict, Conventional Commits, semantic-release driving platform builds via tags.
