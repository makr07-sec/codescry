# IPC surface — codescry

Every call between the React tree and the Rust shell crosses one boundary:
`frontend/src/lib/ipc.ts` (TS side) ↔ `src-tauri/src/commands.rs` (Rust side),
registered in the `invoke_handler!` list in `src-tauri/src/main.rs`. Nothing else
in the frontend calls `invoke` directly — screens import the `ipc` object.

Conventions used below:

- **Command** is the Rust `#[tauri::command]` name (snake_case, what `invoke` sends).
- **TS caller** is the method on the `ipc` object. Tauri maps camelCase argument
  keys to snake_case Rust params, so `{ projectId }` arrives as `project_id`.
- **Returns** is the TS type from `frontend/src/lib/types.ts`; `void` means the
  Rust side returns `()`.
- Every command returns `Result<T, String>` in Rust, so every TS call can reject
  with a plain string message. Outside the desktop shell, `call()` rejects with
  `IpcUnavailable` before any IPC happens.
- **Events** lists events the command causes to be emitted. Only two commands
  emit anything; everything else is request/response.

## Bootstrap & settings

| Command | TS caller | Args | Returns | Events |
| --- | --- | --- | --- | --- |
| `get_bootstrap` | `ipc.getBootstrap()` | — | `Bootstrap` (`settings`, `root`, `project_count`) | — |
| `get_settings` | `ipc.getSettings()` | — | `AppSettings` | — |
| `update_settings` | `ipc.updateSettings(settings)` | `settings: AppSettings` | `AppSettings` (echoed back) | — |
| `set_offline_mode` | `ipc.setOfflineMode(offline)` | `offline: boolean` | `AppSettings` (full settings after the flip) | — |

## Folder & detection

| Command | TS caller | Args | Returns | Events |
| --- | --- | --- | --- | --- |
| `pick_folder` | `ipc.pickFolder()` | — | `string \| null` (null = dialog dismissed) | — |
| `set_root` | `ipc.setRoot(path, depth)` | `path: string`, `depth: number` | `DetectionResult` (`root`, `projects`) | — |
| `redetect` | `ipc.redetect()` | — | `DetectionResult` | — |

`redetect` re-reads the stored root/depth and delegates to `set_root`; it errors
with `"no projects folder configured"` if there is no root yet.

## Reads

| Command | TS caller | Args | Returns | Events |
| --- | --- | --- | --- | --- |
| `get_dashboard` | `ipc.getDashboard()` | — | `DashboardData` | — |
| `get_projects` | `ipc.getProjects()` | — | `Project[]` | — |
| `get_report` | `ipc.getReport(projectId)` | `projectId: number` | `ProjectReport` | — |
| `get_portfolio` | `ipc.getPortfolio()` | — | `PortfolioReport` | — |
| `get_priority_list` | `ipc.getPriorityList(filterAxis?)` | `filterAxis: string \| null` | `PriorityItem[]` | — |

## Findings

| Command | TS caller | Args | Returns | Events |
| --- | --- | --- | --- | --- |
| `resolve_finding` | `ipc.resolveFinding(findingId)` | `findingId: number` | `void` | — |
| `snooze_finding` | `ipc.snoozeFinding(findingId, until)` | `findingId: number`, `until: number` (epoch seconds) | `void` | — |
| `reopen_finding` | `ipc.reopenFinding(findingId)` | `findingId: number` | `void` | — |

All three write finding state through `store::set_finding_state`. Fingerprints,
not row ids, are what carry resolved/snoozed/reopened status across scans.

## Model management

| Command | TS caller | Args | Returns | Events |
| --- | --- | --- | --- | --- |
| `model_status` | `ipc.modelStatus()` | — | `ModelStatus` | — |
| `list_models` | `ipc.listModels()` | — | `ModelInfo[]` (catalog merged with locally pulled models) | — |
| `pull_model` | `ipc.pullModel(model)` | `model: string` | `void` — returns immediately, the pull runs in a spawned task | **`model:pull`** (`PullProgress`, repeatedly until `done`) |
| `delete_model` | `ipc.deleteModel(model)` | `model: string` | `void` | — |
| `test_model` | `ipc.testModel()` | — | `string` (the model's reply to the probe prompt) | — |

These talk to the local engine at `settings.engine_url` (Ollama, default
`127.0.0.1:11434`) — loopback, not the internet. A failed pull is reported as a
final `model:pull` event with `status: "error"` and `error` set, **not** as a
rejected promise. Listeners: [Onboarding.tsx:33](frontend/src/screens/Onboarding.tsx#L33)
and [Settings.tsx:40](frontend/src/screens/Settings.tsx#L40).

## Scanning

| Command | TS caller | Args | Returns | Events |
| --- | --- | --- | --- | --- |
| `start_run` | `ipc.startRun(projectIds, axes)` | `projectIds: number[]` (empty = all), `axes: string[]` (empty = all enabled) | `void` | **`run:status`** (`RunStatus`), **`run:log`** (`string`), **`run:finished`** (`string` — `"complete"` or `"canceled"`) |
| `pause_run` | `ipc.pauseRun(paused)` | `paused: boolean` | `RunStatus` (the state after the change); rejects with "no scan is running" outside a run | **`run:status`**, emitted at once |
| `cancel_run` | `ipc.cancelRun(mode)` | `mode: "soft" \| "hard"` | `void` | — (the run loop emits the terminal `run:status` / `run:finished`) |
| `skip_axes` | `ipc.skipAxes(projectId)` | `projectId: number` | `void` | — |
| `skip_project` | `ipc.skipProject(projectId)` | `projectId: number` | `void` | — |
| `get_run_status` | `ipc.getRunStatus()` | — | `RunStatus` (with live `active` flag) | — |

The queue-control commands (`pause_run`, `cancel_run`, `skip_axes`,
`skip_project`) only set atomics/flags on `ScanState` and wake the scan loop
through `ScanState::interrupt`; the loop in `src-tauri/src/scan.rs` reacts and
emits the resulting status. A cancel, skip or resume is therefore acknowledged by
a later `run:status`, not by the command's return value (`pause_run` also emits
one itself).

The loop reacts *during* a model call, not only between axes: a pause, a skip or a
hard cancel drops the axis in flight (which closes its HTTP request, so the engine
stops generating) within about 200 ms. A paused axis restarts from the beginning
after Resume; a skipped one is not recorded.

`RunStatus` carries the run's clock: `started_at`, `paused_secs` (closed pauses),
`paused_since` (the open pause) and `ended_at`. The elapsed time is
`(ended_at ?? paused_since ?? now) - started_at - paused_secs`
(`runSeconds` in `frontend/src/lib/format.ts`). `skipped_projects` counts
projects the user skipped; they advance the queue position like finished ones.

`run:log` is emitted by [scan.rs:69](src-tauri/src/scan.rs#L69) but nothing in
the frontend subscribes to it today — the run screen reads `log_tail` off
`RunStatus` instead. It is a supported channel, just currently unused.
Subscribed events live in [AppContext.tsx:148-149](frontend/src/state/AppContext.tsx#L148-L149).

## Screenshots (UI axis)

| Command | TS caller | Args | Returns | Events |
| --- | --- | --- | --- | --- |
| `attach_screenshot` | `ipc.attachScreenshot(projectId, path?)` | `projectId: number`, `path: string \| null` (null opens a file dialog) | `string \| null` (stored path; null = dialog dismissed) | — |

The image is copied into `<data_dir>/screenshots/` so results stay
self-contained; the returned path must go through `ipc.assetUrl()` before the
WebView can render it. Non-image extensions are rejected with
`"couldn't read that image — try PNG/JPG"`.

## History

| Command | TS caller | Args | Returns | Events |
| --- | --- | --- | --- | --- |
| `get_history` | `ipc.getHistory(projectId)` | `projectId: number` | `ScanRow[]` | — |
| `diff_scans` | `ipc.diffScans(projectId, scanA, scanB)` | `projectId: number`, `scanA: number`, `scanB: number` | `ScanDiff` | — |

## Profile & ideas

| Command | TS caller | Args | Returns | Events |
| --- | --- | --- | --- | --- |
| `get_profile` | `ipc.getProfile()` | — | `Profile` | — |
| `save_profile` | `ipc.saveProfile(profile)` | `profile: Profile` | `Profile` (with `completeness` and `updated_at` recomputed server-side) | — |
| `generate_ideas` | `ipc.generateIdeas(keepFavorites)` | `keepFavorites: boolean` | `Idea[]` (9) | — |
| `regenerate_idea` | `ipc.regenerateIdea(idea, existingTitles)` | `idea: Idea`, `existingTitles: string[]` | `Idea` | — |
| `favorite_idea` | `ipc.favoriteIdea(idea, favorite)` | `idea: Idea`, `favorite: boolean` | `void` | — |
| `get_favorites` | `ipc.getFavorites()` | — | `Idea[]` | — |

`generate_ideas` rejects with `"profile needs at least your skills and one
domain"` before touching the engine; with `keepFavorites: false` it clears the
`favorite_idea` table after a successful generation. Both generation commands are
long-running local model calls with no progress events — the UI shows a spinner.

## Updates

| Command | TS caller | Args | Returns | Events |
| --- | --- | --- | --- | --- |
| `check_for_update` | `ipc.checkForUpdate()` | — | `UpdateCheck` | — |
| `install_update` | `ipc.installUpdate()` | — | never resolves on success (the app restarts); rejects with the reason otherwise | **`update:progress`** (`UpdateProgress` — `downloading` with byte counts, then `installing`) |
| `get_update_resume` | `ipc.getUpdateResume()` | — | `UpdateResume \| null` | — |
| `resume_pending_run` | `ipc.resumePendingRun()` | — | `void` | the `start_run` events |
| `discard_pending_run` | `ipc.discardPendingRun()` | — | `void` | — |
| `open_release_page` | `ipc.openReleasePage(url)` | `url: string` | `void` | — |

The check downloads nothing. `check_for_update` does not reject on a network
failure — it resolves with `UpdateCheck` carrying `error`, or
`skipped_offline: true` when offline mode is on. A Microsoft Store copy
(`update::is_store_package()`, the process has a package identity) resolves with
`store_managed: true` before anything else and touches no network: the Store
installs its updates.

`install_update` runs only after the user clicks "Install update" and is refused
in offline mode and in a Microsoft Store copy. It pauses a run in flight, writes what the run still had to do
to the store (`pending_run`), downloads the installer from the
`codescry-downloads` release assets only (`update::is_trusted_download`),
verifies its signature, installs it and restarts. If the download fails, the
note is dropped and the run carries on; if the install fails, the run has
already ended and the note stays.

`get_update_resume` returns that note on the next launch: `updated` says whether
the running version differs from the one that started the update, `projects` how
many of the run's projects still exist. `resume_pending_run` starts them on the
same axes and drops the note; `discard_pending_run` only drops it.

`open_release_page` accepts exactly one URL, the download page
`https://www.codescry.app/#get` (`update::is_release_url`), and hands it to the
system browser.

## Export & data

| Command | TS caller | Args | Returns | Events |
| --- | --- | --- | --- | --- |
| `export_report` | `ipc.exportReport(projectId, format)` | `projectId: number`, `format: "md" \| "json"` | `string \| null` (written path; null = save dialog dismissed) | — |
| `export_priority_list` | `ipc.exportPriorityList(format)` | `format: "md" \| "json"` | `string \| null` | — |
| `export_all_data` | `ipc.exportAllData()` | — | `string \| null` | — |
| `clear_results` | `ipc.clearResults()` | — | `void` | — |
| `reset_all_data` | `ipc.resetAllData()` | — | `AppSettings` (the reseeded defaults) | — |
| `get_data_dir` | `ipc.getDataDir()` | — | `string` | — |

`clear_results` refuses while a scan is active (`"a scan is running — cancel it
first"`); so does `reset_all_data`, which goes further — every table emptied, the
`screenshots/` and `logs/` directories deleted, `VACUUM` + WAL truncate, then default settings
written back with the live `results_path`. The caller is expected to refresh
settings afterwards: `onboarded: false` sends the app to `/welcome`. See
[PRIVACY.md](../PRIVACY.md#your-control-over-it).

## Non-command IPC helpers

`ipc.ts` also wraps three things that are not entries in `commands.rs`:

| Helper | Backed by | Notes |
| --- | --- | --- |
| `listen<P>(event, handler)` | `@tauri-apps/api/event` | Returns an `Unlisten`; a no-op outside the shell. |
| `appVersion()` | core `app::getVersion` | Falls back to `__APP_VERSION__` (baked in by Vite) in the web preview. |
| `assetUrl(path)` | `convertFileSrc` | Turns a stored screenshot path into something the WebView can load. |

## Which commands touch the network

There is **no `analyze_outdated` / `analyzeOutdated` command** — the outdated
axis is not on the IPC surface. `axes::analyze_outdated`
([axes.rs:166](src-tauri/src/axes.rs#L166)) is an internal function the scan loop
calls, so its registry traffic reaches the network *through* `start_run`.

Two commands can produce outbound traffic to third-party hosts, and both are
short-circuited by `settings.offline_mode`:

| Command | Outbound to | Offline behavior |
| --- | --- | --- |
| `start_run` | npm / PyPI / NuGet registries, once per parsed dependency — but **only** when `outdated` is among the requested axes (`registry::latest_version`) | `ctx.offline` skips every lookup; dependency checks are still recorded, with `source: "offline"` and no `latest_version` |
| `check_for_update` | signed updater manifest / GitHub releases for `makr07-sec/codescry` (never in a Microsoft Store copy: `store_managed: true`) | returns early with `skipped_offline: true`, no request made |

Two more are network-adjacent but are not the same thing: `open_release_page`
hands a URL to the *system browser* (the app fetches nothing itself), and every
model-facing command — `model_status`, `list_models`, `pull_model`,
`delete_model`, `test_model`, plus the model calls inside `start_run`,
`generate_ideas` and `regenerate_idea` — speaks HTTP to the local engine on
loopback. Everything else in this document is SQLite, the filesystem, or a native
dialog.
