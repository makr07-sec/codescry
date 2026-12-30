# Codescry release notes

What changed in each version of Codescry, newest first. The app shows the new entries once
after an update ("What's new"), and each download on the public download page carries its
entry.

## 1.8.1 (2026-12-30)

### Changes

- Behind-the-scenes improvements; nothing changes for you.

## 1.8.0 (2026-12-14)

### New

- Codescry speaks German: the app, its findings, run log, exports and ideas, and codescry.app with the user guide and system requirements. It follows your system's language; change it in Settings → Appearance, or with the switch at the bottom of any page on the website. Results from earlier scans keep the language they were scanned in. Legal texts and this changelog stay in English.

## 1.7.1 (2026-12-10)

### Changed

- Settings now say plainly that the registry version checks run unless you turn on "Go fully offline", instead of calling them opt-in.

## 1.7.0 (2026-12-03)

### New

- Codescry is getting ready for the Microsoft Store. A copy installed from the Store opens without the Windows security warning and gets its updates from the Store; Settings shows "Updates come through the Microsoft Store". The downloads on codescry.app keep updating themselves as before.

## 1.6.3 (2026-12-03)

### Changed

- Settings → About: the copied licence link now leads straight to the licence page on codescry.app.
- Updated a bundled component behind the scenes.

## 1.6.2 (2026-11-28)

### Changed

- New licence: Codescry is free for personal use, study, research, hobby projects and noncommercial organisations (PolyForm Noncommercial License 1.0.0). Using it for a business needs a commercial licence: support@codescry.app. Settings → About shows it.

## 1.6.1 (2026-11-10)

### Improved

- The Windows `.msi` installer now closes a running Codescry by itself too, instead of asking you to close it.
- codescry.app offers the Windows setup (`.exe`) first: it installs just for you, so Windows doesn't ask whether it may make changes to your device. The `.msi` stays available below it to install for everyone on the PC.
- Switching from the `.msi` to the setup: the setup removes the old installation first. Your projects and settings stay.

## 1.6.0 (2026-11-10)

### New

- **Install update** downloads the new version, installs it and restarts Codescry for you. You no longer have to close the app yourself.
- A scan that is running when you update is paused first. After the restart, Codescry asks whether to continue it or discard it.

### Improved

- The Windows setup closes a running Codescry by itself instead of failing.

This works from 1.6.0 on: to get 1.6.0 itself, download it once from codescry.app.

## 1.5.2 (2026-11-08)

### Fixed

- "What's new" shows headings in bold instead of with stray asterisks.
- The Changelog link on codescry.app opens readable release notes.

## 1.5.1 (2026-11-06)

### Improved

- Code excerpts given to the on-device model leave out more kinds of passwords and keys, and skip folders and files that usually hold them. This is a best-effort filter.
- Scanning the same code twice picks the same excerpts, so results no longer vary between runs.
- Security improvements.

## 1.5.0 (2026-11-06)

### New

- Missing pieces, Feature gaps and Bloat now read short excerpts of your source code, chosen on your machine, instead of only the list of files and the project description. Findings are more specific and can quote the code they are about.
- Lines that look like passwords or keys are left out of the excerpts (best effort). Excerpts never leave your machine.

## 1.4.1 (2026-11-06)

### Fixed

- Skip stops the current project or axis right away. A skipped project keeps its last score.
- Pause and Resume take effect at once, and the run timer stops while a scan is paused or finished.
- The axis filter in the portfolio view scrolls to the list and highlights its column.
- The window no longer shows a second scrollbar.

## 1.4.0 (2026-10-08)

### Improved

- The Windows installers (`.msi` and `-setup.exe`) show Codescry artwork.

## 1.3.1 (2026-10-04)

### Fixed

- The download section on codescry.app says it correctly: macOS builds are signed and notarized, only the Windows builds are unsigned.

## 1.3.0 (2026-10-01)

### Fixed

- Long text wraps instead of being cut off, in the app and on codescry.app.
- The app finds new versions on the public download page.
- Every page of codescry.app fits a small phone screen.

### Improved

- Clearer page titles and security improvements on codescry.app.

## 1.2.7 (2026-09-22)

### Fixed

- Links on codescry.app point to the public download page.

## 1.2.6 (2026-09-22)

### Changes

- Behind-the-scenes improvements; nothing changes for you.

## 1.2.5 (2026-09-22)

### Changes

- Behind-the-scenes improvements; nothing changes for you.

## 1.2.4 (2026-09-22)

### New

- First version on the public download page. The macOS builds are signed and notarized.

## 1.2.3 (2026-09-22)

### Fixed

- The macOS disk image is notarized too, so macOS opens it without a warning.

## 1.2.2 (2026-09-22)

### Changes

- Behind-the-scenes improvements to the macOS build.

## 1.2.1 (2026-09-22)

### Changes

- Behind-the-scenes improvements; nothing changes for you.

## 1.2.0 (2026-09-21)

### Improved

- Support moves to email: write to support@codescry.app.

## 1.1.1 (2026-09-18)

### Changes

- Behind-the-scenes improvements; nothing changes for you.

## 1.1.0 (2026-09-18)

### New

- Codescry tells you when a newer version is out and shows what changed.
- Every screen works with the keyboard and with a screen reader.
- Settings: delete all local data and start over, switch preview features on or off, and see details while a model downloads.
- Errors in the app are written to a log file on your machine, which helps when you contact support.
- codescry.app has status, contact and legal pages, and serves the downloads and the user guide.

### Improved

- Codescry reads only inside the projects folder you choose.
- A model download is checked before use; one that cannot be checked counts as failed.
- Security improvements.

## 1.0.0 (2026-07-06)

### New

- First version. Codescry points an on-device model at a folder of projects and grades each one on five axes: missing pieces, feature gaps, outdated tech, UI quality and bloat.
- Health score, portfolio view, history, resolve and snooze, export and offline mode.
- Idea generator: turn an "About Me" profile into personal project ideas.
- No account and no server: scans, results and your profile stay on this machine.
