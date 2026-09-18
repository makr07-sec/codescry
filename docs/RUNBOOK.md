# Runbook — codescry

## Build & run

| Target | Command |
|---|---|
| Web preview | `cd frontend && npm run dev` |
| Desktop (dev) | `npm run tauri:dev` |
| Desktop (bundle) | `npm run tauri:build` |
| Android | `npm run build && npx cap sync android && npm run cap:android` |
| iOS | `npm run build && npx cap sync ios && npm run cap:ios` |

### Windows: build the Rust side from PowerShell, not Git Bash

`cargo build` / `cargo test` / `npm run tauri:*` must run in PowerShell — a Developer
PowerShell, or a normal one after running the MSVC environment script:

```powershell
cmd /c '"C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat" && powershell'
```

Git Bash ships GNU coreutils' `link` as `/usr/bin/link` and puts it ahead of the MSVC
toolchain on `PATH`, so `rustc` resolves `link` to that instead of MSVC's `link.exe`
and the build dies at the link step — ``error: linker `link.exe` not found``, or GNU
`link` complaining about the object files it was handed. Nothing about the code is
wrong when this happens; only the shell is.

The MSVC linker has to be installed for either shell to work: Visual Studio (or Build
Tools) with the "Desktop development with C++" workload, which supplies
`VC\Auxiliary\Build\vcvarsall.bat` alongside `vcvars64.bat`, and a Windows SDK under
`C:\Program Files (x86)\Windows Kits\10\Lib`. A partial install — `vcvars64.bat`
present but `vcvarsall.bat` or the SDK missing — fails identically from every shell
(`vcvars64.bat` does nothing but call `vcvarsall.bat x64`); repair it in the Visual
Studio Installer rather than chasing the linker error.

## Release

1. Merge to `main` → semantic-release tags `vX.Y.Z`.
2. Tag triggers `desktop-release.yml` (draft GitHub Release with bundles), `android-release.yml`
   (Play internal), `ios-release.yml` (TestFlight).
3. `desktop-release.yml`'s `checksums` job then attaches the CycloneDX SBOMs, hashes every
   release asset, and adds `SHA256SUMS` plus one `<asset>.sha256` sidecar per asset to the same
   draft. It runs only when all three platform builds succeed, so a published manifest always
   covers the whole release. `latest.json` is excluded on purpose — it is the updater's
   machine-fetched manifest, not a download anyone verifies by hand.
4. Promote: publish the GitHub Release draft; `fastlane android production`; submit the iOS build.
   Publishing is also what turns the update rollout on — the in-app updater reads
   `releases/latest/download/latest.json`, and `releases/latest` skips drafts, so an
   unpublished draft is invisible to installed copies.

The landing page's "verify signature / checksums" link points at `releases/latest`, so the
manifest must ship with the release for that link to resolve to real data. Users verify with:

```bash
# all bundles listed in the manifest
sha256sum -c SHA256SUMS
# or just the one they downloaded
sha256sum -c Codescry_1.2.3_x64-setup.exe.sha256
```

On Windows: `certutil -hashfile Codescry_1.2.3_x64-setup.exe SHA256`, compared against the
matching line in `SHA256SUMS`.

## Common issues

| Symptom | Check | Fix |
|---|---|---|
| Tauri build fails on Linux | webkit2gtk deps | install `libwebkit2gtk-4.1-dev` etc. |
| Windows: ``linker `link.exe` not found`` | shell is Git Bash? | build from PowerShell — Git Bash's `/usr/bin/link` shadows MSVC (see above) |
| `tauri build` fails: "signing private key" | `createUpdaterArtifacts` is on | export `TAURI_SIGNING_PRIVATE_KEY_PATH` (see DEPLOYMENT.md) |
| Update check never finds a release | draft not published | publish the GitHub Release; `releases/latest` skips drafts |
| `cap sync` errors | native project exists? | `npx cap add android`/`ios` first |
| White screen in shell | `base: "./"` in vite.config + `webDir: dist` | rebuild + `cap sync` |
| Store rejection | `docs/STORE_LISTING.md` checklist | fix metadata/privacy, resubmit |

## Dependency audits

`security.yml` runs weekly (Mondays 05:00 UTC), on every PR that touches a manifest or
lockfile, and on demand. Both halves **fail the build** — there is no `|| true` here, because
an advisory report nobody has to act on is worse than none: it looks handled.

| Ecosystem | Command | Gate |
|---|---|---|
| npm (`frontend/`) | `npm run audit` | anything **high or critical** blocks |
| Python (`backend/`) | `python scripts/check_audit.py` | **anything** blocks — pip-audit reports no severity |

Both read an allowlist next to the manifest — `frontend/.npm-audit-allow.json`,
`backend/.pip-audit-allow.json` — with the same entry shape:

```json
{ "id": "GHSA-xxxx-yyyy-zzzz", "package": "some-dep", "reason": "dev-only, never bundled", "expires": "2026-12-01" }
```

Rules the scripts enforce, so the list cannot rot:

- **`reason` and `expires` are mandatory.** A missing or malformed one fails the job.
- **An expired entry fails on its own**, whether or not the advisory is still reported. Renewing
  is a deliberate act: bump the date only with a re-checked reason.
- **An entry that matches nothing is printed** ("matched nothing — drop it") but does not fail;
  clean those out when you next touch the file.
- Keep expiries ≤ ~90 days out. The point is a re-review, not a permanent exception.

**When the job goes red:**

1. Run the same command locally (`cd frontend && npm run audit`, or
   `cd backend && python scripts/check_audit.py`) to see the advisories.
2. Prefer the upgrade: `npm audit fix` (add `--force` only when you have read what it will
   change), or bump the pin in `backend/pyproject.toml`. Regenerate
   `THIRD_PARTY_NOTICES.md` afterwards (`cd frontend && npm run licenses`) or the frontend CI
   job fails next.
3. Only if there is no fix, or it is unreachable in this product, add an allowlist entry with a
   reason specific to Codescry ("not reachable: we never parse untrusted tar") and a short expiry.

> **npm bug on Windows (npm 11.4.x):** `npm audit fix` can abort with
> `Cannot read properties of null (reading 'edgesOut')` while resolving peers. `npm ci` to
> rebuild `node_modules` and retry; if it persists, apply the upgrade by editing the dependency
> range and running `npm install`, or let CI (npm 10 on Node 20) do the fix.

## Site analytics (Plausible)

Off by default. The landing page requests no analytics script unless the site build
has `VITE_ANALYTICS_DOMAIN` set (`frontend/src/landing/analytics.ts`), and `pages.yml`
does not pass it today — wiring it in is what turns analytics on in production.

**Accept the Plausible DPA in the Plausible account before setting the variable.**
Enabling the variable makes Plausible a data processor for codescry.app, and
[PRIVACY.md → Processors](../PRIVACY.md#the-websites-processors) publishes it as one
with a DPA in place. Setting the var first would ship a privacy policy that names a
processor we have no agreement with. Order, exactly:

1. In the Plausible account (Settings → Business/Legal), accept the Data Processing
   Agreement for the `codescry.app` site and keep a copy of the countersigned PDF.
2. Add the repo variable: Settings → Secrets and variables → Actions → Variables →
   `ANALYTICS_DOMAIN` = `codescry.app`. Use a **variable**, not a secret — it is a
   public hostname that ends up in the shipped HTML, and a secret would only mask it
   in logs.
3. Pass it through in `.github/workflows/pages.yml`, alongside the download URLs:
   `VITE_ANALYTICS_DOMAIN: ${{ vars.ANALYTICS_DOMAIN }}`.
4. Re-run the workflow and confirm on the live home page that `plausible.io/js/…`
   loads, and that with Do Not Track on it does not.

To turn analytics back off, clear the repo variable and redeploy — the script is
omitted at build time, so nothing needs to be removed from the page.
`VITE_ANALYTICS_HOST` only matters when self-hosting Plausible; a self-hosted
instance is not a processor at all, and the Processors table should say so if that
route is ever taken.

## Secrets

Signing lives in CI secrets only: `TAURI_SIGNING_PRIVATE_KEY`,
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, `ANDROID_KEYSTORE`, `PLAY_JSON_KEY_FILE`,
`APP_STORE_CONNECT_API_KEY`, `MATCH_PASSWORD`. Never commit them.

The updater keypair is the one secret with no recovery path: lose the private key and
every installed copy rejects the replacement, because it pins the old public key. Keep an
offline backup of `~/.tauri/codescry.key`. Generation + local-build usage:
[DEPLOYMENT.md → Updater signing keypair](DEPLOYMENT.md#updater-signing-keypair).

## Local results store

The on-device store is `app_data_dir()` for `org.helveticlabs.codescry` — `%APPDATA%\…` on
Windows, `~/Library/Application Support/…` on macOS, `~/.local/share/…` on Linux. Holds
`codescry.db` (SQLite, WAL) plus `screenshots/`. Back up by quitting the app and copying the
whole folder (sidecars included); restore by putting it back at the same path. Paths inside the
DB are absolute, so a cross-machine restore needs the root re-added. `exportAll` gives a
portable JSON snapshot but there is no import path. `reset_all_data` (Settings → Data &
privacy → "Delete all local data & reset") empties every table, deletes `screenshots/` and
`logs/`, VACUUMs
and truncates the WAL, then reseeds default settings — the app comes back at onboarding. Full
detail + per-OS removal commands: [docs/USER_GUIDE.md](USER_GUIDE.md) and
[PRIVACY.md](../PRIVACY.md).
