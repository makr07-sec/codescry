# Codescry — Manual Test Plan

The complete hand-run test suite for the Codescry desktop app. Before a release, run all of it; for
a hotfix, at least the smoke test at the end. After a change, run the sections the UI Surface Index
maps to the files you touched. Each case says what to do and what must happen; a case passes only
when everything in "Expected" holds.

Codescry audits a folder of projects with an on-device model (through Ollama) and generates
personal project ideas from an "About Me" profile. There is no account and no server: everything
stays on the machine, and the only network use is the Outdated-tech registry lookup and one update
check per launch.

## Maintenance rules

1. **Everything reachable in the UI has at least one case:** every screen, every control, every
   state a control can be in (enabled, disabled, loading, error, empty), and every route that leads
   there. Diff the UI Surface Index against `frontend/src/screens` and `frontend/src/components`.
2. **Update the plan in the same change that changes the UI.** A UI change without a plan change is
   incomplete.
3. **IDs are stable.** New cases take the next free number (currently **TC-134**) and go in their
   topical section. Numbers are never reused. A case retired while its code still exists is marked
   `**RETIRED —** reason`; a case whose code is deleted is removed.
4. **Tauri commands with no UI caller** are marked `[IPC only]`.
5. **When a case fails because the app changed on purpose,** fix the case. When it fails because the
   app broke, file the bug. Never delete a failing case to make the run pass.

## Environment

| What | Value |
| --- | --- |
| App | The installer for each OS from <https://www.codescry.app> (files from the public `codescry-downloads` releases): `.exe` setup or `.msi` (Windows), `.dmg` (macOS), `.AppImage` / `.deb` (Linux) |
| Model engine | [Ollama](https://ollama.com) installed and running; 8 GB RAM for the default model `gemma3:4b` |
| Test folder | A root folder with at least: a Node project with old dependencies, a Python project, a Rust project, a folder with no recognisable type, a project with a file over 10 MB, and one project you can change between scans |
| Screenshot | Any PNG of a web app, for the UI axis |
| Data folder | Windows `%APPDATA%\org.helveticlabs.codescry`, macOS `~/Library/Application Support/org.helveticlabs.codescry`, Linux `~/.local/share/org.helveticlabs.codescry` |

Tags: `[REQUIRES: …]` = needs something beyond the setup above. Run the install and update cases
on every OS you ship; the rest on at least one.

## UI Surface Index

| File | Cases |
| --- | --- |
| Installers (`src-tauri/installer/`), `src-tauri/src/update.rs`, `components/WhatsNew.tsx`, `components/UpdateFlow.tsx`, `frontend/landing.html` (download rows, the strip under the hero, the Microsoft Store badges) | TC-001 – TC-009, TC-102, TC-105 – TC-117, TC-125 |
| `screens/Onboarding.tsx`, `src-tauri/src/detect.rs`, `src-tauri/src/model.rs` | TC-010 – TC-020 |
| `components/Shell.tsx`, `screens/Dashboard.tsx`, `screens/NotFound.tsx`, `components/ErrorBoundary.tsx` | TC-021 – TC-027 |
| `components/RunPicker.tsx`, `screens/Run.tsx`, `src-tauri/src/scan.rs` | TC-028 – TC-037, TC-103 |
| `screens/Projects.tsx` | TC-038 – TC-043 |
| `screens/Report.tsx`, `src-tauri/src/axes.rs`, `src-tauri/src/registry.rs` | TC-044 – TC-055 |
| `screens/Report.tsx` (resolve, snooze, export), `src-tauri/src/export.rs` | TC-056 – TC-061 |
| `screens/Portfolio.tsx` | TC-062 – TC-066 |
| `screens/History.tsx` | TC-067 – TC-070 |
| `screens/AboutMe.tsx`, `screens/Ideas.tsx`, `src-tauri/src/ideas.rs` | TC-071 – TC-080 |
| `screens/Settings.tsx`, `src-tauri/src/store.rs`, `src-tauri/src/logs.rs`, `src-tauri/src/paths.rs` | TC-081 – TC-094 |
| `frontend/*.html` site pages, `frontend/site-docs.build.ts`, `frontend/src/landing/`, `frontend/public/vercel.json` | TC-119 – TC-122, TC-124, TC-125 |
| Privacy and network | TC-095 – TC-098 |
| Accessibility and layout | TC-099 – TC-101, TC-104 |
| German and English: `frontend/src/i18n/`, `src-tauri/src/i18n.rs`, `data-de` in the site pages, `frontend/src/landing/i18n.ts`, `docs/*.de.md` | TC-127 – TC-133 |

---

## 1. Install, launch, update

| ID | Case | Expected |
| --- | --- | --- |
| TC-001 | Install on Windows (`.msi`) | Installs without a security block beyond the usual SmartScreen prompt; the Start menu entry opens the app |
| TC-002 | Install on macOS (`.dmg`) | Opens without "damaged" or "unidentified developer" (signed and notarized) |
| TC-003 | Install on Linux (`.AppImage` and `.deb`) | Both start |
| TC-004 | First launch | Onboarding opens |
| TC-005 | Launch with an older version installed `[REQUIRES: an older build]` | "Codescry v*x* is available" with **Install update**; nothing downloads until it is clicked (TC-106) |
| TC-006 | Settings → **Check for updates** | "Checking…", then "Up to date — v*x* is the latest release" or "Update available — v*x*" |
| TC-007 | The same with the network off | "Couldn't reach GitHub — try again later" |
| TC-008 | The same in offline mode | "Skipped — offline mode is on" |
| TC-009 | First launch after updating | "What's new in Codescry *version*" with the notes from `docs/RELEASE_NOTES.md` in plain words (no commit hashes, issue numbers or links), or "This build shipped without release notes.", and **Got it**; not shown again |
| TC-102 | Windows installer look (`.msi`, and the NSIS `-setup.exe`) | Welcome and finish pages show the dark Codescry panel with the teal gem on the left; inner pages show the gem tab at the right of the white banner (NSIS: the Codescry badge on the left of the header, and "© Codescry, a HelveticLabs project" above the buttons instead of "Nullsoft Install System"); no stock WiX/NSIS art; all installer text readable at 100 % and 150 % display scale |
| TC-123 | Microsoft Store copy: install Codescry from the Store (apps.microsoft.com/detail/9NGDQPSC7SDK; to check a package before it is in the Store: download the `codescry-msix-test` artifact of the "Microsoft Store package (check)" workflow, turn on Developer Mode, then `Add-AppxPackage -Register layout\AppxManifest.xml`), launch it, pick a projects folder with Ollama running, then Settings → **Check for updates** | Opens without a SmartScreen prompt; the model check finds Ollama and a scan runs; the update line reads "Updates come through the Microsoft Store" and the note below says the Store installs the updates; no "update available" toast at launch and no download |
| TC-105 | First launch after an update whose notes name a scope (e.g. 1.5.1, "**retrieve:** close the review findings…") | The scope reads in bold ("**retrieve:**"); no asterisks are shown anywhere in the notes |
| TC-106 | Launch with an older version installed, click **Install update** in the toast `[REQUIRES: an installed build of 1.6.0 or newer, older than the latest release]` | "Updating Codescry" with a progress bar and "*x* MB of *y* MB", then "Installing the update…"; the dialog cannot be closed; Codescry closes and reopens by itself on the new version, then shows "Update installed — Codescry is now v*x*" |
| TC-107 | Settings → Updates → **Check for updates** when an update exists | **Install update** starts the same dialog as TC-106; **Download manually** opens the download page on codescry.app in the browser |
| TC-108 | **Install update** while a scan is running `[REQUIRES: as TC-106]` | The run pauses at once and the dialog says "Your run is paused…"; after the restart a bar on top reads "Update installed — Codescry is now v*x*. Your run was paused for it: *N* projects left." with **Continue run** and **Discard** |
| TC-109 | **Continue run** in that bar | The run screen opens and scans only the projects that had not finished, on the same axes; the bar is gone |
| TC-110 | **Discard** in that bar | The bar disappears and does not come back after a relaunch |
| TC-111 | **Install update** with the network cut just after clicking | "The update couldn't be installed" with the reason, **Try again** and **Download manually**; Codescry keeps running, and a run it paused carries on by itself |
| TC-112 | Offline mode on, launch with an older version installed | No update check and no **Install update** toast; Settings → **Check for updates** says "Skipped — offline mode is on" |
| TC-113 | Windows: run `Codescry-windows-x64-setup.exe` by hand while Codescry is open | The setup closes Codescry by itself — no "close the app" box and no failed install — and installs |
| TC-114 | Windows: run `Codescry-windows-x64.msi` by hand while Codescry is open, click **Install** | Codescry closes by itself — no "Files in Use" box, no "restart required" — and the install finishes; on the next launch no scan is stuck as running. A Codescry started from another folder (e.g. a per-user `.exe` install) keeps running |
| TC-115 | codescry.app → Get Codescry, Windows row, at 1280 px and at 320 px | **↓ DOWNLOAD** gets `Codescry-windows-x64-setup.exe`; the link below it gets the `.msi` ("installs for all users, needs admin rights"); the Unsigned-on-Windows note names both; nothing is cut off at 320 px |
| TC-125 | codescry.app at 1280 px and 320 px, system light and dark: the black **Download from the Microsoft Store** badge under the hero's download button and in the Windows row of Get Codescry, and the "Microsoft Store version" link in the Unsigned-on-Windows note; click each on Windows and on a Mac or phone | Each opens Codescry in the Microsoft Store (apps.microsoft.com/detail/9NGDQPSC7SDK; on Windows it offers to open the Store app); the badge is the unchanged official artwork, sharp, not squeezed; keyboard focus shows a ring; nothing cut off or overlapping at 320 px |
| TC-116 | Windows with Codescry installed from the `.msi`: run the `.exe` setup `[REQUIRES: an .msi install]` | The setup removes the `.msi` install first (Windows asks to confirm; if Codescry is open and the `.msi` is 1.6.0 or older, Windows also offers to close it), then installs; Apps lists one Codescry; projects, scans and settings are still there |
| TC-117 | codescry.app at 1280 px, 2560 px (or zoomed out to 50 %) and 320 px; watch the strip under the hero ("NO CLOUD ✦ NO ACCOUNT ✦ …") for a full minute | The strip fills the whole width at every size and scrolls without a gap or a jump. With "reduce motion" on, it stands still and still spans the full width |
| TC-119 | codescry.app: footer on the landing page, privacy, terms, imprint, contact, status and a 404; then `/terms` and `/imprint` | Footer link "License (noncommercial)" opens `/license` (PolyForm Noncommercial 1.0.0); the tagline reads "free for personal use"; nowhere "MIT" for Codescry itself. Terms and imprint name the PolyForm licence and support@codescry.app for commercial licences. Nothing cut off at 320 px |
| TC-120 | codescry.app: read the browser tab title on the landing page, privacy, terms, imprint, contact, status and a 404 | Landing: "Codescry · audit everything you've built, on your machine"; the others "Codescry · <Page>" (e.g. "Codescry · Privacy"); a dot between the parts everywhere, never a dash |
| TC-121 | codescry.app: from the footer open **User guide**, **System requirements**, **Changelog** and **License**; follow the contents links and a link between two documents; then type `/USER_GUIDE.md`, `/REQUIREMENTS.md`, `/CHANGELOG.md`, `/PRIVACY.md`, `/TERMS.md` and `/LICENSE.txt` into the address bar. Repeat at 320 px with the system in light and in dark mode | Each opens as a page of the site (header, footer, headings, lists, tables), tab title "Codescry · <Page>"; section links jump to their section; the old file addresses land on the matching page; no raw Markdown anywhere. Light and dark follow the system; at 320 px tables stack and nothing is cut off |
| TC-122 | codescry.app: header (and the menu on a phone, also on a short screen) and the footer on every page; open **Source**, **source code on GitHub**, **commercial licence** and **LICENSE file**; check the header between 920 and 1120 px wide | **Source** and the footer line "SOURCE AVAILABLE · …" open github.com/makr07-sec/codescry; "commercial licence" jumps to that section on `/license` with support@codescry.app; the LICENSE file opens on GitHub; the menu scrolls if the screen is short; header links and button never overlap |
| TC-124 | codescry.app: paste the address into opengraph.xyz and into a chat (WhatsApp, Discord), also `/privacy`; then read the hero on the page at 1280 px and 320 px, system light and dark | Preview: a 1200×630 card (not the app icon) with “AUDIT EVERYTHING YOU'VE BUILT.”, “On your machine.”, the download line and the portfolio report with demo projects; site name “Codescry”; title and description not cut off. Hero text starts “Point it at a folder of projects on your machine.”; nothing cut off |

## 2. Onboarding

| ID | Case | Expected |
| --- | --- | --- |
| TC-010 | Welcome | Explains that everything stays on the machine; **Choose projects folder** |
| TC-011 | Stepper Welcome → Folder → Model → Axes | A completed step can be reopened from the stepper |
| TC-012 | Pick the test root folder | "detected *N* top-level projects"; each subfolder is one project |
| TC-013 | Scan depth **2 levels** with a nested `code/web/app` layout | Nested projects are found too |
| TC-014 | A folder that cannot be read | An error; another folder can be picked |
| TC-015 | Model step with Ollama stopped | "The local model engine (Ollama) isn't running" with **↻ Re-check** |
| TC-016 | Model not installed → **Download model** | Live progress and byte counts; then the digest is verified ("Verified — the engine checked the digest …") |
| TC-017 | Cancel or break a download | "Download not verified"; the model cannot be activated until a download finishes; **Retry download** |
| TC-018 | Axes step | All five axes on; Outdated-tech carries the network warning |
| TC-019 | **Finish & go to dashboard** | The dashboard with the detected projects, not yet analyzed |
| TC-020 | Project types | Node, Python, Rust, .NET, Godot, Go, Java detected from the files; `generic` otherwise |

## 3. Shell and dashboard

| ID | Case | Expected |
| --- | --- | --- |
| TC-021 | Shell | Navigation Auditor (Dashboard, Projects, Portfolio Report) and Idea Generator (About Me, Ideas), Settings; **Run** on every screen; "on-device · model: *name*" |
| TC-022 | **Search projects…** | Narrows to matching projects |
| TC-023 | Dashboard before any scan | Projects detected but not analyzed; **Run first scan** and the Quick run tiles |
| TC-024 | Dashboard after scans | Health overview "across 1 root folder", findings closed; "Nothing critical open. Nice." when there are no criticals |
| TC-025 | No model ready | Run and every "run this axis" control disabled with "Scanning needs the on-device model" pointing to Settings |
| TC-026 | A screen that crashes | "Codescry hit an unexpected error" with a way back; one JSON line in `logs/codescry.log` |
| TC-027 | An unknown route | The not-found screen with a way home |

## 4. Running scans

| ID | Case | Expected |
| --- | --- | --- |
| TC-028 | **Run** → scope All projects × All axes | The run screen with the queue: each project queued → analyzing now → done; an ETA; a live log line |
| TC-029 | Scope One project (search the list) × one axis | Only that pair runs |
| TC-030 | Outdated-tech in the picker | Marked "network · opt-in" |
| TC-031 | A search with no match in the picker | "No matching projects." |
| TC-032 | **Pause** / **Resume** during a long axis | The button shows "Pausing…" and, within a moment, "Resume"; the "paused" chip appears and the focus card reads "Paused — *axis* restarts when you resume". The model stops working at once (Ollama's CPU/GPU load drops), finished results are kept, and after **Resume** the interrupted axis starts over |
| TC-033 | **Cancel** → **Stop after current project** / **Stop now** | Ends as chosen; finished results kept |
| TC-034 | **Skip remaining axes on this project** / **Skip project** during a long axis | The clicked link reads "Skipping…" and both are dimmed; the axis in flight is dropped within about a second (no waiting for the model), the run moves to the next project. Skip project marks the project "skipped" in the queue (finished axes are kept) and "Project *n* of *m*" advances; Skip remaining axes keeps the project as done with partial results. A project skipped after some axes finished keeps those results: its queue row shows the new score and change |
| TC-035 | A large project | "still working" instead of looking stuck |
| TC-036 | Run finishes | "Scan complete · *N* done" with a link to the portfolio |
| TC-037 | A project whose folder was deleted since the last scan | That project fails or is skipped with a reason; the others finish |
| TC-103 | Run screen clock: start a scan, **Pause**, wait a minute, **Resume** | "elapsed" stands still while paused and carries on from the same value after Resume; no "~*n* min left" is shown while paused and the estimate afterwards ignores the pause; on the finished run the elapsed time no longer grows |

## 5. Projects list

| ID | Case | Expected |
| --- | --- | --- |
| TC-038 | Projects as a table | Worst severity, project, type, tech, health, findings, last analyzed; "analyzing…" during a run |
| TC-039 | Card view | The same projects as cards |
| TC-040 | Filters: type, score band (At risk 0–49, Fair 50–79, Healthy 80–100), tech, critical only | The list narrows; "— clear filter" and **Clear** reset |
| TC-041 | Sort by severity, score, name, recency | Order follows |
| TC-042 | Select projects → **▶ Run** | A run with just those projects |
| TC-043 | **View** | Opens the report |

## 6. Project report and the five axes

| ID | Case | Expected |
| --- | --- | --- |
| TC-044 | Health score | 0–100 from open findings only (critical 15, suggested 5, optional 1 point each); the band; "▲ +*n* since last scan" after a second scan |
| TC-045 | Axis states | Each axis: findings, "clean", "not run" (with a run button), "analyzing", or "failed" with **↻ re-run** |
| TC-046 | Missing pieces on the project without README / LICENSE / tests | Each listed with a fixed severity and a recommendation; at most 3 deeper model findings |
| TC-047 | Feature gaps | 2–4 additions with rationale and an S / M / L effort hint |
| TC-048 | Outdated tech on the Node project | A table Dependency, Installed, Latest, Gap, Severity; 2+ majors behind critical, 1 major or 5+ minors suggested |
| TC-049 | Outdated tech on a project with no npm / PyPI / NuGet manifest | "No supported dependency manifest (npm / PyPI / NuGet) — axis skipped cleanly." |
| TC-050 | Outdated tech offline | Installed versions without comparison: "Offline — latest-version data unavailable" with **Retry when online** |
| TC-051 | UI quality: **Attach screenshot** (vision model) | A verdict modern / acceptable / dated, a summary, notes on modernity, layout, spacing, contrast, typography, 1–4 findings; **⤢ replace screenshot** swaps it |
| TC-052 | UI quality with a model without vision (`qwen3:4b`, `llama3.2:3b`) | No critique is invented: the axis fails or is skipped with a reason |
| TC-053 | Bloat on the project with a file over 10 MB | The file with its real size and "reclaimable ≈"; `.git`, `node_modules`, `venv`, `target` not flagged; unused Node dependencies listed |
| TC-054 | A finding card | Title, explanation, recommendation, file references where they exist |
| TC-055 | An axis with no findings | "No findings on this axis. ✓" |

## 7. Resolve, snooze, export

| ID | Case | Expected |
| --- | --- | --- |
| TC-056 | **✓ Mark resolved** | Leaves the open set; health rises at once |
| TC-057 | **◷ Snooze 30d** | Hidden and out of the score |
| TC-058 | **↩ Reopen** | Back to open |
| TC-059 | Resolve a finding without fixing it, re-scan | It comes back tagged "reopened" |
| TC-060 | Fix a finding in the project, re-scan | Stays resolved; counted as fixed in history |
| TC-061 | Report → Export → Markdown (.md) / JSON (.json) | A save dialog; `codescry-<project>.md` / `.json` with header, health, every axis and finding |

## 8. Portfolio

| ID | Case | Expected |
| --- | --- | --- |
| TC-062 | Portfolio | Analyzed count, average health, total criticals, most common issue |
| TC-063 | Heatmap (project × axis) | Coloured by worst open severity; sort Worst-first, By name, By score |
| TC-064 | Click an axis column in the heatmap header (with enough projects that the priority list is below the fold) | The page scrolls to the priority list, which now shows only that axis ("*n* open", "Nothing open on …" when empty); the column header is underlined, the other columns fade and the hint reads "list below shows … only". "— clear axis filter" or a second click on the column resets |
| TC-065 | Priority list | Ranked across projects; repeated issues tagged "in *N* projects"; **Fix ▸** opens the finding; "Mark resolved: …" resolves it |
| TC-066 | **Export action list** | `codescry-priorities.md` or `.json` |

## 9. History

| ID | Case | Expected |
| --- | --- | --- |
| TC-067 | History after one scan | Nothing useful yet (needs two) |
| TC-068 | After two scans | Health trend and a run timeline; each finding tagged new, persisting or resolved |
| TC-069 | Pick two scans to diff | Their differences; "No changes between these scans." when equal |
| TC-070 | **Rebuild** | Recomputes the history view |

## 10. About Me and ideas

| ID | Case | Expected |
| --- | --- | --- |
| TC-071 | About Me: Skills (with proficiency), Interests, Tools & hardware, Goals (plus your own words), Time, Domains | Saved as you go; "profile *n*% complete"; resumable after a restart |
| TC-072 | Generate without skills or a domain | Refused until both exist |
| TC-073 | Generate without a ready model | "Can't generate yet — finish model setup in Settings. Your profile is saved." |
| TC-074 | **Generate ideas** | 9 ideas across your domains: title, pitch, category, effort S / M / L, impact low / med / high, the skills and tools used; no startup or monetisation pitches |
| TC-075 | Filter by domain; sort As generated / effort / impact | Follows |
| TC-076 | ★ an idea | Moves to favorites; survives a restart (unstarred ideas do not) |
| TC-077 | **↻ Regenerate this one** | Replaces only that card, same category, different from the others |
| TC-078 | ⊘ Hide / ⧉ Copy | Hides the card / copies its text |
| TC-079 | Regenerate all → **Keep favorites** / **Fresh set** | Favorites kept / cleared too; **Cancel** does nothing |
| TC-080 | Generation fails (stop Ollama mid-way) | The previous set is left as it was |

## 11. Settings

| ID | Case | Expected |
| --- | --- | --- |
| TC-081 | Groups | Folders & scanning, Analysis axes, On-device model, Appearance, Data & privacy, Preview features, About |
| TC-082 | Folders & scanning | Projects folder with **Relink**; scan depth; **Re-run onboarding** |
| TC-083 | Analysis axes: switch one off | "Toggled-off axes are skipped in every run." — the next run skips it |
| TC-084 | On-device model: **Test** | "pass" or "fail" |
| TC-085 | **Switch model** to another catalog model | Downloads if needed; vision models marked "Can critique screenshots" |
| TC-086 | **Delete** the active model | "Scans need a model — Run is disabled until another model is ready." |
| TC-087 | Appearance: theme Dark / Light / System, density Compact / Comfortable | Applied at once; kept after a restart |
| TC-088 | Data & privacy | "Results stored at" with the real path; "Crash logs at" with **Reveal logs folder** |
| TC-089 | **Export all data** | `codescry-export.json` with settings, root, reports, profile and favorite ideas |
| TC-090 | **Clear results & history** → confirm | Findings, scans and history gone; projects, settings, profile and favorites stay |
| TC-091 | **Delete all local data & reset** → **Delete everything** | Everything gone (screenshots and logs too); back to onboarding with defaults; project folders untouched |
| TC-092 | Delete all local data during a scan | Refused until the run is cancelled |
| TC-093 | Preview features: Multiple root folders / UI auto-capture | Each marked PREVIEW; only reveals the preview surface ("Additional folders", the auto-capture note); off by default |
| TC-094 | **Go fully offline** / **Re-enable registry checks** | Registry lookups and the update check stop / resume |
| TC-118 | Settings → About → License, then its copy button; at the narrowest window | "PolyForm Noncommercial 1.0.0 — © 2026 Marvin Krieg (HelveticLabs). Free for personal use; for work at a company, ask for a commercial licence: support@codescry.app", wrapping, nothing cut off; the copied link is codescry.app/license, and that page shows the PolyForm text and the Required Notice line |

## 12. Privacy and network

| ID | Case | Expected |
| --- | --- | --- |
| TC-095 | Watch network traffic during a full scan (e.g. a firewall log) | Only `127.0.0.1:11434` (Ollama), npm / PyPI / NuGet registries (package names only) and one GitHub update check |
| TC-096 | The same in offline mode | Only `127.0.0.1:11434` |
| TC-097 | Registries unreachable during a scan | "Registry check failed — axis marked offline"; the run does not fail |
| TC-098 | Project folders after any scan | Unchanged (no file written into them) |
| TC-126 | Read the network wording in Settings (privacy note, About) and on the codescry.app landing page (how-it-works note, Outdated-tech module, FAQ 02 and 03) | Registry version checks are never called opt-in; the landing page names the once-per-launch update check next to them and says "Go fully offline" stops both; the DETECTS line ends with "java" |

## 13. Accessibility and layout

| ID | Case | Expected |
| --- | --- | --- |
| TC-099 | Keyboard only through onboarding, a run and a report | Every control reachable with a visible focus ring |
| TC-100 | Severity colours | Also carried by text or icon, not by colour alone |
| TC-101 | Smallest window size | Nothing cut off; panels scroll |
| TC-104 | One scrollbar: open Dashboard, Projects, Portfolio Report (with 10+ projects) and Live Scan at the default size and at the smallest window | Exactly one vertical scrollbar, inside the page area; scrolling to the end never reveals an empty dark area under the app |

---

## 14. German and English

| ID | Case | Expected |
| --- | --- | --- |
| TC-127 | First start on a system set to German (reset all data, or a fresh install); then the same on a French or English system | German onboarding with a language choice; "Nichts wird hochgeladen" and the rest in German. French or English system: English |
| TC-128 | Settings → Appearance → Language: Deutsch, English, Automatic; restart; then **Delete all local data & reset** | Applied at once without restart and kept after it; Automatic follows the system again; after the reset the choice is back to Automatic |
| TC-129 | [REQUIRES: Ollama] In German, scan a project (all axes), generate ideas, export a report and the priority list, attach a non-image as screenshot | Findings, run log, run name, ideas, exported Markdown and the error message are German (ss, never ß); file names, package names and code stay as they are |
| TC-130 | Switch to English after a German scan, resolve and snooze a few findings, switch back | Old results keep the language they were scanned in; resolved and snoozed states stay; a new scan writes in the new language and does not duplicate findings |
| TC-131 | In German, every screen at the smallest window, dark and light | Nothing cut off, no sideways scrolling; buttons wrap |
| TC-132 | codescry.app in a German browser at 320 px and 1280 px: every page and the 404; switch with the buttons at the bottom; open `/guide#offline-mode` | German on the same addresses and the choice survives reload and page changes; the guide jumps to "Offline-Modus"; privacy, terms, imprint and licence stay English under "Rechtstexte gibt es nur auf Englisch."; changelog entries English; nothing cut off |
| TC-133 | [REQUIRES: Ollama] In German, Settings → Model: download a model that is not installed yet | The line under the progress bar says "wird heruntergeladen …", then "Prüfsumme wird kontrolliert …" and "fertig", never the engine's English status |

---

## Smoke test (release gate, ~20 minutes, on each shipped OS)

1. TC-001 (or the macOS / Linux install case): install from the website; the app opens.
2. TC-012: onboard with the test folder and the default model.
3. TC-028 / TC-046: run all projects × Missing pieces; a report shows findings.
4. TC-056: resolve one finding; health rises.
5. TC-074: generate ideas from a short profile.
6. TC-006: **Check for updates** answers.

Pass = ship. Any red = block.

---

## Coverage notes

- **Automated:** `cargo test` covers detection, scoring, the axes' measured facts, export and the
  store; frontend Vitest covers screens and accessibility (`a11y.*.test.tsx`); CI runs both.
- **Not automated, so only this plan catches it:** real installers on each OS, signing and
  notarization, Ollama downloads, model quality, and the network footprint.
