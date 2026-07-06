# Codescry — Project Specification

**Version:** 1.0 (Step 2 — conceptual, no tech stack)
**Domain:** codescry.app
**Platforms:** Windows · Linux · macOS (desktop) + marketing landing page
**Audience:** solo technical developer managing a large project portfolio
**Status:** execution-ready spec; awaiting architecture file for Step 3 merge

> This document deliberately contains **no** programming languages, frameworks, databases, hosting, third-party services, or DevOps tooling. Those are merged in Step 3 from a separate architecture file. Where a strategy is named (e.g. "constrained structured output," "npm/PyPI/NuGet ecosystems"), it is a **product/behavioral decision**, not a tech choice.

---

## 0. Decision Log (locked)

### Engine decisions
| # | Area | Decision |
|---|------|----------|
| E1 | Project detection | Immediate top-level subfolders = one project each; confirmed/typed via marker files |
| E2 | Analysis engine | On-device model only — no cloud API, no account |
| E3 | Version checks | Local-first; may query public package registries for the Outdated-tech axis only |
| E4 | UI axis | Manual screenshot attach (MVP); opportunistic auto-capture is Post-MVP; multi-route storyboard cut |

### Product decisions
| # | Question | Decision |
|---|----------|----------|
| 1 | Model output enforcement | **Constrained / grammar-based structured output**; prompt-and-validate fallback per axis |
| 2 | Health-score weights | **Hardcode 15 / 5 / 1** (critical/suggested/optional) for MVP; tune from real data later |
| 3 | Registry coverage | **npm + PyPI + NuGet** at launch; other ecosystems skip the axis cleanly |
| 4 | Landing variant | **v2** (yellow `#D4FF66` variant) as source of truth — layout adopted; accent reconciled to app teal (see ⚠️ §11) |
| 5 | Screenshot storage | **Copy into local results store** — self-contained, portable results |
| 6 | Reopened findings | **Distinct "reopened" tag** when a resolved finding regresses |
| 7 | i18n | **EN-only MVP**, strings externalized (no translation infra) |
| 8 | Idea persistence | **Ephemeral** generated ideas; **favorites persist** |

---

## 1. Product Vision

Codescry is a local-first desktop instrument for solo developers who accumulate more projects than they can maintain. It points at a folder of projects, runs an on-device language model to grade each across five axes — missing pieces, feature gaps, outdated tech, UI quality, bloat — and surfaces a severity-ranked, cross-portfolio action list, so the developer knows what to fix first without anything leaving their machine. A second module turns a personal profile into categorized, effort/impact-tagged project ideas for personal use. Two modules, one shell, each runnable alone or together; the only network touch is opt-in dependency-version lookups.

---

## 2. Target Users

- **Primary:** solo technical builders / indie devs with a sprawling portfolio (10–50+ repos) across mixed stacks and maturity levels. They know their code has rot but lack a cheap way to triage it.
- **Needs:** fast, private, whole-portfolio triage answering "what's worst, where, and what do I do about it" — without uploading proprietary code to a cloud service.
- **Frustrations today:** manual repo-by-repo review doesn't scale; cloud code-analysis tools require trust, accounts, and often payment; linters catch syntax, not *strategic* gaps ("no CI," "dated UI," "React 17 is three majors behind"). No existing tool grades a whole *folder* of heterogeneous projects at once.

---

## 3. Core Features

### MVP
| ID | Feature |
|----|---------|
| F1 | Root-folder selection + project detection (top-level subfolders, marker-file typing) |
| F2 | On-device model gate (present/absent/download; blocks scanning until ready) |
| F3 | 2×2 run matrix: scope (all / one project) × axis (all / one axis), launchable anywhere |
| F4 | Five analysis axes producing structured findings with severity |
| F5 | Single Project Report (five navigable axis sections, findings, recommendations) |
| F6 | Live scan progress (per-project/per-axis, cancelable, streaming status) |
| F7 | Portfolio/Batch Report (heatmap + priority action list) |
| F8 | Health score per project (deterministic, severity-weighted) |
| F9 | Mark finding resolved / snooze (persisted, survives re-scan) |
| F10 | UI axis via manual screenshot attach → model critique |
| F11 | Outdated-tech axis: deterministic version diff vs registries (opt-in network) |
| F12 | About Me profile (multi-step, autosave/resume) |
| F13 | Idea Generator (categorized ideas, effort/impact tags, favorite, re-generate) |
| F14 | Settings (folders, axes, model management, appearance, privacy/offline toggle) |
| F15 | Local export (report / priority-list as `.md` / `.json`) |
| F16 | Landing page with OS-aware download |

### Post-MVP
| ID | Feature |
|----|---------|
| P1 | Scan history + two-scan diff (resolved/new/persisting), health trend chart |
| P2 | Multiple root folders |
| P3 | Opportunistic UI auto-capture for detected runnable web projects |
| P4 | Multi-model switching (fast/small vs slow/better) |
| P5 | Custom marker-file rules + per-type rubric editing |
| P6 | Snooze-age escalation on persisting criticals |

### Future
| ID | Feature |
|----|---------|
| FUT1 | Watch mode (re-scan on file change) |
| FUT2 | Fix-it actions (generate missing README/LICENSE/CI in place) |
| FUT3 | Idea → project scaffold handoff |
| FUT4 | Plugin axes (user-defined analysis rules) |

> ⚠️ **Scope risk:** F1–F16 is a large MVP for a solo build. If speed forces a cut, the clean line is **Module 2 (F12–F13)**. The Auditor (F1–F11, F14–F16) is the defensible product; the Idea Generator shares almost no logic. Recommend: build Auditor to done, then Module 2 as a second sprint.

---

## 4. User Stories (MVP)

**Detection & setup**
- As a developer, I want to point Codescry at a folder, so that each project inside is detected and typed automatically.
- As a developer, I want the app to confirm the local model is installed before scanning, so that I'm never stuck mid-run without an engine.

**Running analysis**
- As a developer, I want to run a full audit across all projects and all axes, so that I get a complete portfolio picture.
- As a developer, I want to run a single axis across all projects (e.g. only outdated deps), so that I can chase one class of problem fast.
- As a developer, I want to run all axes on one project, so that I can deep-dive a single repo.
- As a developer, I want to run one axis on one project, so that I get the fastest possible answer.
- As a developer, I want a slow scan to show live progress and stay cancelable, so that I can trust it isn't frozen and can stop it.

**Reading results**
- As a developer, I want each project graded 0–100 with severity-counted findings, so that I can rank what's worst at a glance.
- As a developer, I want each finding to carry a concrete recommendation, so that I know the next action, not just the problem.
- As a developer, I want a portfolio heatmap and a ranked action list, so that I know what to fix first across everything.
- As a developer, I want to mark a finding resolved or snooze it, so that my next scan reflects what I've handled.

**UI & tech axes**
- As a developer, I want to attach a screenshot to enable UI critique, so that the UI axis has something real to judge.
- As a developer, I want dependency versions compared against registries with an offline fallback, so that I get upgrade guidance without being forced online.

**Idea generator**
- As a developer, I want to fill an About Me profile in resumable steps, so that it never feels like one giant form.
- As a developer, I want categorized personal project ideas from my profile, so that I get quick builds worth a weekend.
- As a developer, I want to favorite and re-generate ideas (keeping favorites), so that I can refine the set without losing the good ones.

**Config & privacy**
- As a developer, I want a one-click "go fully offline" toggle, so that even the registry check is disabled.
- As a developer, I want to export a report or the priority list as markdown/JSON, so that I can drop it into my own workflow.

---

## 5. Screen-by-Screen Functional Spec

### 5.1 Onboarding (`/welcome`)
- **Shows:** 4-step spine (Welcome → Folder → Model → Axes); persistent local-first eyebrow; live detected-project count after folder pick.
- **Actions:** choose folder (native picker); set scan depth (top-level / 2 levels / custom); confirm model; toggle default axes; finish.
- **On action:** folder pick → *lightweight detection only* (marker typing, no model). Model step → checks presence; if absent, exposes download w/ determinate bar + checksum verify. Finish → routes to Dashboard, **no auto-run**.
- **Validation:** Finish blocked until model status = `ready`. Folder must be readable. Download blocked if free disk < model size + margin.
- **Edge cases:** permission-denied folder → inline critical, re-pick. Download fail / low disk → proceed allowed but scanning globally disabled + persistent banner. Re-runnable from Settings.

### 5.2 Dashboard (`/`)
- **Shows:** portfolio title + root path (mono) + offline badge + last-scan-time; stat band (Projects, Avg health, Open criticals, Resolved this week — each with delta); Needs-Attention list (top 5 cross-project criticals); project card grid (cap ~8); 3 quick-run tiles.
- **Actions:** Run (opens picker); Re-scan all; card/row click → report; "Fix ▸" → deep-link to axis; quick-run tile → pre-filled picker; offline badge → privacy popover.
- **Edge cases:** never-scanned → single empty-state ("N detected, none analyzed") + Run first scan. Root moved/unmounted → persistent Relink banner. Model not ready → run actions disabled + link to Settings.

### 5.3 Project List (`/projects`)
- **Shows:** switchable table↔grid. Columns: severity edge · name · type · tech chips (top 3 +n) · health (bar+score) · open findings (3 counts) · last analyzed. Filters: type, severity-present, score band, "has unresolved critical." Active filters as removable chips.
- **Actions:** row click → report; multi-select checkbox → batch bar ("Scan selected / Scan one axis on selected") → pre-scoped picker; sort by any header; tech-chip click → filter by tech.
- **State:** never-analyzed rows show em-dash score + "Not analyzed" (never a fake 0). Default sort = severity-weighted (worst float up).
- **Edge cases:** no projects → "each top-level subfolder is a project" empty-state + change folder/depth. Filtered-to-nothing → clear. Unreadable project → "Unreadable" tag, actions disabled except Relink.

### 5.4 Single Project Report (`/projects/:id`)
- **Shows:** sticky left axis sub-nav (per-axis worst-severity dot + count); report header (name, type, path mono, 64px health ring + band + delta, severity strip, tech chips); five axis sections, each = header + "what it checks" + severity-sorted finding cards.
- **Finding card:** severity badge · title · plain explanation · imperative recommendation · optional file refs (mono) · Mark resolved / Snooze. Regressed findings carry a **"reopened"** tag (Decision 6).
- **Actions:** Re-scan project; per-axis re-run; view history; export (`.md`/`.json`); attach screenshot (UI axis); resolve/snooze.

**Axis-specific treatments**
| Axis | Section renders |
|------|-----------------|
| 1 · Missing pieces | Checklist of expected-for-type artifacts; present items collapsed ("✓ 6 present"), absences promoted to finding cards with severity |
| 2 · Feature suggestions | Cards with rationale + effort hint; skews suggested/optional |
| 3 · Outdated tech | Current-vs-Recommended rows: dep name (mono) · installed · latest · gap badge (major/minor/patch) · severity. Only networked axis |
| 4 · UI assessment | Requires a visual. Default = screenshot-attach empty state; once attached → model critique of modernity/layout/spacing/contrast keyed to the image |
| 5 · Bloat | Removable files/deps/features grouped (unused deps · large artifacts · dead features) with reclaimable size (mono) + caution note |

**Axis-3 network states:** *checking* (per-row registry shimmer on Recommended col; header note "only step that uses network") · *offline* ("latest-version data unavailable," Recommended = em-dash, "retry when online" chip, no error tone) · *all current* (healthy block + checked count + timestamp).

**Axis-4 visual states:** *empty* (drop target; "analyzed on-device, never uploaded"; greyed "Auto-capture (coming soon)") · *analyzing* (thumb + shimmer + live line, cancelable) · *critiqued* (image beside structured verdict) · *error* (unsupported/corrupt → "try PNG/JPG").

**Report-wide states:** partial run → un-run axes show "Not analyzed — run this axis" + per-axis run button. Model failed mid-axis → that axis shows retry card; completed axes persist.

### 5.5 Portfolio / Batch Report (`/portfolio`)
- **Shows:** summary band (projects analyzed, avg health, total criticals, "most common issue" callout, scope note); tech-debt heatmap (rows = projects worst-first, cols = 5 axes, cell = worst-severity color, +score col, +column-totals row); priority action list (rank · severity · finding · project · axis · Fix ▸).
- **Actions:** column-header click → filter priority list to that axis (batch echo of "one axis across all"); heatmap sort (worst-first/name/score); cell/row → deep-link to report axis; check-off resolved; export list (`.md`).
- **Ranking:** severity → frequency (recurring across projects rise) → health impact.
- **Edge cases:** no batch run → empty-state + pre-scoped Run. Single-axis batch → un-run cols hatched "not in this run." Progressive fill during scan + "partial — still scanning" tag. Failed projects → neutral "error" hatch row + per-project retry; rest stands.

### 5.6 Live Scan Progress (`/run`, overlay route)
- **Shows:** overall header (scope+axis plain language, determinate X/Y bar, elapsed, rough-labeled ETA, Cancel + Pause); "analyzing now" focus card (project, axis in flight, segmented axis ring, streaming micro-log); queue list (done w/ delta · in-progress mini-bar · queued muted · skipped/failed).
- **Actions:** Cancel (→ confirm: stop-after-current keeping results, or hard-stop; partial always saved); Pause; narrow mid-run ("skip remaining axes on this project" / "skip project"); navigate away (run continues; top-bar pill + dock keep progress; completion toast).
- **Edge cases:** axis stall >30s → gentle "still working — large project." Model OOM/crash → pause + "ran out of memory on <project>" + skip/retry/lower-model; finished projects preserved. Idle/done → last-run summary + "Run again."

### 5.7 About Me Profile (`/about-me`)
- **Shows:** centered flow (max 720px), numbered stepper header, right-edge completeness ring. Steps: Skills (tag+proficiency) · Interests (tags+suggestion cloud) · Tools & hardware · Goals (multi-select + freeform) · Time/week (slider 1–20+) · Domains (chips).
- **Actions:** per-field autosave; Back / Save & continue; non-linear jump via stepper; Generate ideas (final step).
- **Validation:** Generate enabled only when minimum met (skills + ≥1 domain); below that disabled + hint of what's missing.
- **Edge cases:** first visit → step 1, ring 0, nothing required. On generate → indeterminate "thinking on your machine," cancelable, routes to Ideas. Model unavailable → "finish model setup" link; profile saved intact.

### 5.8 Idea Generator Results (`/ideas`)
- **Shows:** header (profile-input summary chips → "Refine profile"; domain filter bar; Re-generate; Favorites toggle); category lanes (Productivity, Automation, Music, Crypto…) of idea cards.
- **Idea card:** title · one-para pitch · Effort (S/M/L) + Impact (low/med/high) chip pair (visually emphasized) · tools/skills drawn on · favorite star · overflow (regenerate-this-one / hide / copy).
- **Actions:** filter by domain; sort lane by effort/impact; favorite (→ pinned "Saved" lane, persisted); Re-generate (whole set, "keep favorites" option); per-card regenerate (swap in place).
- **Persistence:** generated ideas ephemeral; **only favorites persist** (Decision 8). Re-opening shows Saved lane + generate prompt.
- **Constraint:** personal-use framing only — no market/monetization language anywhere.
- **Edge cases:** no profile → point to About Me. Profile done, never generated → "Generate your first set." Favorites empty → "Star ideas to keep them here." Generation fail → retry block preserving prior set; per-card fail → inline "try again" on that card only.

### 5.9 Scan History (`/projects/:id/history`) — *Post-MVP (P1)*
- **Shows:** health-score line chart over scans + severity-count bands; run timeline (timestamp, run mode, score, deltas); two-run diff → change log (resolved / new / persisting w/ age "open 3 scans").
- **Actions:** diff any two scans (default "since last"); export history summary (local).
- **Edge cases:** <2 scans → "needs at least two scans" + single snapshot + Re-scan. Corrupt record → "couldn't read history" + rebuild; current report unaffected.

### 5.10 Settings (`/settings`)
| Group | Contents |
|-------|----------|
| Folders & scanning | Root path(s) mono + relink; scan depth; marker-file rules (advanced) |
| Analysis axes | Five toggles + thresholds; Outdated-tech network on/off (fully-airgapped mode) |
| On-device model | Selected model (name, size, RAM/disk); switch/download/delete; test-model; "runs entirely on this device" line |
| Appearance | Theme (Dark default / Light / System); density (compact/comfortable) |
| Data & privacy | Results storage path (mono); export all; clear results/history; "Go fully offline" |

- **On action:** delete/switch active model → warn scans need a model; re-enable Run when ready. "Go fully offline" → flips Outdated-tech to offline globally + shows offline badge everywhere. Re-run onboarding link.
- **Edge cases:** invalid path / insufficient disk / failed model test → inline critical scoped to field, never global failure.

### 5.11 Landing Page (marketing route) — variant **v2**
- **Sections:** Hero (OS-aware download) · What it does (two modules) · How it works (two flows) · Feature highlights (5 axes) · Privacy band · Screenshot gallery · Download (3 platform cards + requirements) · Footer. Desktop vs mobile treatments per design doc §14 (two distinct layout concepts, not one reflow).
- **OS detection states:** *detecting* (skeleton, never blocks click) · *detected* (matched build primary, other two one click) · *fail* (all three equal, no "recommended") · *unsupported* (mobile browser → "desktop app" note + email-me/all-platforms).
- **Download states:** pending build → disabled "Coming soon" + notify-me (not hidden). Screenshot fail → neutral placeholder w/ view name, gallery still navigable.

---

## 6. Data Model (conceptual)

**ProjectTypeProfile** — rubric per detected type.
`type_id` · `display_name` · `marker_files[]` · `expected_artifacts[]` (README, tests, LICENSE, CI, .gitignore, error-handling…) · `default_severity_map`.
*Drives Missing-pieces and defines "good" per type.*

**Root** — a scanned root folder.
`id` · `abs_path` · `scan_depth` · `added_at`. *(Collection now; multi-root UI is P2.)*

**Project**
`id` · `name` · `abs_path` · `detected_type_id → ProjectTypeProfile` · `detected_tech[]` · `health_score` · `last_analyzed_at` · `status` (detected/analyzing/analyzed/unreadable) · `root_id → Root`.

**Scan** — one run instance (a snapshot).
`id` · `project_id` · `scope` · `axes_run[]` · `started_at` · `finished_at` · `status` (running/complete/partial/failed/canceled) · `health_score_at_scan` · `run_mode_label`.

**Finding**
`id` · `fingerprint` · `scan_id → Scan` · `project_id` · `axis` (missing/feature/outdated/ui/bloat) · `severity` (critical/suggested/optional) · `title` · `explanation` · `recommendation` · `file_refs[]` · `axis_payload` (axis-specific blob) · `user_state` (open/resolved/snoozed) · `resolved_at` · `snoozed_until`.
**`fingerprint` = stable hash of** `project_id + axis + finding_type + primary_target` (file path or dependency name). *Enables resolved/snoozed state and cross-scan diffing to survive re-scans.*

**DependencyCheck** (Outdated-tech, deterministic)
`project_id` · `ecosystem` (npm/PyPI/NuGet) · `name` · `installed_version` · `latest_version` · `gap` (major/minor/patch) · `checked_at` · `source` (registry/offline-cached/unknown).

**Screenshot** (UI axis)
`id` · `project_id` · `image_ref` (copied into local store) · `attached_at` · `critique_payload`.

**Profile** (single row)
`skills[]` (name+proficiency) · `interests[]` · `tools_hardware[]` · `goals[]` · `time_per_week` · `domains[]` · `completeness` · `updated_at`.

**Idea**
`id` · `title` · `pitch` · `category` · `effort` (S/M/L) · `impact` (low/med/high) · `tools_used[]` · `is_favorite` · `generated_at` · `generation_batch_id`. *Non-favorites need not persist across sessions.*

**AppSettings** (single row) — active axes, thresholds, model selection, theme, density, offline_mode, results storage path.

**Relationships:** Root 1—* Project · Project 1—* Scan · Scan 1—* Finding · Project 1—* DependencyCheck · Project 1—* Screenshot · Profile 1—* Idea.

---

## 7. Business Logic

### Project detection
Enumerate immediate subfolders of Root (depth per setting). Match `marker_files` against `ProjectTypeProfile`s. First/strongest match sets type; multiple markers → composite (e.g. Node + Python) with a primary. No marker → `type = generic`, reduced rubric. Model-free and fast (runs on folder pick).

### Health score (deterministic)
```
score = clamp(100 − Σ(weight[severity]) over OPEN findings, 0, 100)
weights: critical = 15, suggested = 5, optional = 1   # hardcoded MVP (Decision 2)
bands:   0–49 At risk · 50–79 Fair · 80–100 Healthy
```
Resolved/snoozed findings excluded from deduction.

### Finding fingerprint & user-state persistence
On each scan, compute `fingerprint` per finding; match against prior findings of the same project:
- fingerprint was `resolved` and problem recurs → resurface as `open`, flag **"reopened"** (Decision 6).
- fingerprint `snoozed` and `snoozed_until` not elapsed → stay hidden.
- new fingerprint → new finding.
- prior fingerprint absent this scan → `resolved (auto)` in history diff.

### Model-output contract (critical rule)
The model is prompted per-axis to return findings in a **fixed schema**:
`[{severity, title, explanation, recommendation, file_refs[], finding_type, primary_target}]`.
Enforcement = **constrained / grammar-based structured output** (Decision 1). **Parse-failure handling:** invalid/partial output → one bounded retry with stricter constraint; second failure → axis renders "analysis incomplete — retry" card. Never a silent empty pass; never raw model prose leaked into the UI.

### Outdated-tech (split: deterministic + model)
- **Deterministic:** parse dependency manifests → query registry (npm/PyPI/NuGet) for latest → semver-diff → `gap` badge → Current-vs-Recommended rows. Model does **not** invent versions.
- **Model (optional narration):** given the deterministic diff, generate migration-effort/rationale text per row.
- **Offline:** deterministic step returns `source = offline`; Recommended = em-dash; installed versions + all other axes unaffected.

### Bloat sizing
Reclaimable size = deterministic filesystem/dep-tree measurement. Model classifies *what's* removable; sizes are measured, not guessed.

### Run matrix execution
Scope × axis resolves to a job queue: `projects[] × axes[]`. "One axis across all" = all projects × 1 axis. Queue is cancelable, pausable, prunable mid-run (skip axis/project). Partial results persist per completed (project, axis) pair.

### Idea generation
Input = Profile → output = categorized `Idea[]` with effort/impact. Re-generate: full batch (optional keep-favorites merges saved by id) or single-card swap. Personal-use constraint enforced in prompt (no monetization framing).

### State machines
- **Scan:** `queued → running → (complete | partial | canceled | failed)`.
- **Finding:** `open ⇄ snoozed` · `open → resolved` · `resolved → open (regression)`.
- **Model gate:** scanning disabled unless model `ready`.

---

## 8. Operation Surface (conceptual — local app, no server API)

- **Detection:** `detectProjects(rootPath, depth)` · `typeProject(path)`
- **Model:** `checkModel()` · `downloadModel(id)` · `deleteModel(id)` · `testModel()` · `listModels()`
- **Scanning:** `startRun(scope, axes[])` · `pauseRun()` · `cancelRun(mode)` · `skipAxis(projectId)` · `skipProject(projectId)` · `runStatus()` (streaming)
- **Analysis:** `analyzeMissing` · `analyzeFeatures` · `analyzeOutdated` (deterministic diff + optional narrate) · `analyzeUI(screenshotRef)` · `analyzeBloat`
- **Findings:** `getReport(projectId)` · `resolveFinding(id)` · `snoozeFinding(id, until)` · `getPortfolio()` · `getPriorityList(filterAxis?)`
- **History (P1):** `getHistory(projectId)` · `diffScans(a, b)`
- **Profile/Ideas:** `saveProfile(patch)` · `getProfile()` · `generateIdeas(profile, keepFavorites?)` · `regenerateIdea(id)` · `favoriteIdea(id)`
- **Export:** `exportReport(projectId, format)` · `exportPriorityList(format)`
- **Settings:** `getSettings()` · `updateSettings(patch)` · `setOfflineMode(bool)`

---

## 9. Authentication & Authorization

- **No authentication. No accounts. No roles.** Single local user = the machine owner. Core product property, not a gap.
- **Only "permission" concepts that exist:**
  - **Filesystem access** — OS-level; reads chosen root(s), writes results locally. Unreadable paths degrade gracefully (per-project "unreadable" state).
  - **Network gate** — the Outdated-tech axis is the sole network touchpoint; `offline_mode` globally revokes it. No other operation may reach the network. This is the authorization boundary that matters.

---

## 10. Non-Functional Requirements

- **Performance:** detection (model-free) feels instant (<1s for ~30 projects). Model analysis is inherently slow — target *legibility over speed*: first streamed output <5s; granular per-project/per-axis progress; no run ever appears frozen (>30s stall → explicit "still working"). Runs continue across navigation.
- **Reliability:** partial results always persisted; a mid-run crash/OOM never loses completed (project, axis) pairs. History records survive corruption of any single project's data.
- **Privacy (product-critical):** zero telemetry, zero account, zero code egress. Only opt-in registry version strings leave the machine, and only when `offline_mode = false`. All results, profile, screenshots, ideas stored locally. Claims must be user-verifiable (visible storage path, one-click offline).
- **Accessibility:** keyboard-navigable run pickers/tables; visible focus rings; reduced-motion swaps the model-shimmer for instant states; severity never conveyed by color alone (badge + text + dot).
- **Cross-platform parity:** identical feature set across Windows/Linux/macOS; only build format and native folder-picker differ.
- **i18n:** EN-only MVP (Decision 7); strings externalized so later DE/FR isn't a rewrite. No translation infra now.
- **SEO:** landing page only — standard meta/OG, fast static load, indexable copy. App itself out of scope.

---

## 11. Resolved Decisions & Remaining Open Questions

All prior open questions are resolved in the Decision Log (§0). Remaining items for Step 3 / launch:

- ⚠️ **Landing accent reconciliation.** v2 layout is locked, but its `#D4FF66` lime clashes with the app's teal (`#2DD4BF`) system and breaks the intended web→app brand continuity. **Assumed:** keep v2 layout, reconcile accent to app teal (Decision B). **Override option:** adopt lime as the product-wide accent (retheme app tokens) if that's the intended brand. Decide before front-end build.
- ❓ **Model schema enforcement mechanism** — the concrete constrained-decoding approach (grammar vs JSON-mode vs schema-validation library) is a runtime-coupled choice → resolve with the engine in Step 3.
- ❓ **Registry clients** — npm/PyPI/NuGet each need a manifest parser + registry query + semver logic; confirm which manifest formats per ecosystem ship first (e.g. `requirements.txt` vs `pyproject.toml` vs `Pipfile`).
- ❓ **Model sizing floor** — minimum model that reliably fills the finding schema across all five axes; sets the landing page's minimum-RAM/disk requirements copy.

---

*End of Step 2 specification. Next: attach the architecture / tech-stack file for the Step 3 merge — concrete tech mapping, project structure, phased build plan, and conflict flags.*
