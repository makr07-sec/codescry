# Microsoft Store listing — Codescry

Copy these into Partner Center → Codescry → submission → Store listings (English, en-us).
Keep them in step with README.md and PRIVACY.md. Package: the `codescry-msix` artifact of the
release run (docs/DEPLOYMENT.md → "Microsoft Store (MSIX)").

**Live since 2026-12-06:** https://apps.microsoft.com/detail/9NGDQPSC7SDK (Store ID 9NGDQPSC7SDK,
package family `HelveticLabs.Codescry_cy01t7rbh76ra`). This file is the listing as submitted on
2026-12-05; a change goes in as a new submission in Partner Center (a text-only change needs no
new package).

## Product name

Codescry

## Description

Codescry audits your whole folder of side projects with an AI model that never leaves your
machine.

Point it at the folder where your projects live. Codescry finds each project, reads it and grades
it with a local model running in Ollama on your PC. You get severity-ranked findings with the
reasoning behind each one, a health score per project that you can follow over time, and a
portfolio heatmap with a priority list that shows what to fix first across everything you have
built.

Five analysis axes:
• Missing: what a project of this type should have but doesn't.
• Feature: additions that fit what the project actually is.
• Outdated: installed versus latest package versions.
• UI: a read of the interface from a screenshot.
• Bloat: dead-weight files, dependencies and features.

Resolve or snooze a finding and Codescry remembers it; it only comes back if the problem does.

The idea generator turns an "About me" profile (skills, tools, hours per week, the domains you
care about) into personal project ideas, tagged with effort and impact.

Local-first and private: no account, no sign-up, no telemetry, no cloud inference. Your code is
read on your PC, sent to a model on your PC, and the results stay on your PC. The only network
use is optional: the Outdated axis looks up package versions on npm, PyPI and NuGet (package
names only, never your code), and one switch in Settings turns it off.

Codescry needs Ollama (free, ollama.com) with a model such as gemma3:4b. The app checks for it and
tells you what to do if it is missing.

Licence: free for personal use, study, research, hobby projects and noncommercial organisations
(PolyForm Noncommercial 1.0.0). Full terms: https://www.codescry.app/license

## What's new in this version

Blank in the first submission (Partner Center allows no text there). From the next submission on:
what changed in this version, in plain words, from docs/RELEASE_NOTES.md.

## Product features (one per line)

Audits every project in a folder with a local AI model
Five analysis axes: missing, feature, outdated, UI, bloat
Severity-ranked findings with the reasoning behind each
Health score per project, tracked over time
Portfolio heatmap and a priority list across all projects
Resolve or snooze findings; they reopen only if the problem returns
Personal project ideas from your own skills and interests
No account, no telemetry, no cloud: your code stays on your PC
One switch for fully offline use

## Short description

Codescry audits your whole folder of side projects with an AI model that never leaves your machine.

## Search terms (7 keyword fields, one each)

code audit, project portfolio, local AI, Ollama, developer tools, code quality, offline

## Additional system requirements

Minimum: Windows 10 64-bit (1809 or later) with the Microsoft Edge WebView2 Runtime (included in
Windows 11), 8 GB RAM, about 4 GB free disk space for the default model, Ollama installed.
Recommended: 16 GB RAM.

## Category

Developer tools

## URLs and contact

- Website: https://www.codescry.app
- Privacy policy: https://www.codescry.app/privacy
- Support: support@codescry.app
- Copyright and trademark info: © HelveticLabs
- Developed by: HelveticLabs
- Additional license terms: Free for noncommercial use under the PolyForm Noncommercial License
  1.0.0. Full terms: https://www.codescry.app/license

## Pricing and availability

Free. All markets.

## Age rating

IARC questionnaire, app type "All Other App Types", every answer No. Global Rating ID
4a7cca0d-01e7-8878-8520-3fd2da084723 (reuse it in another store that has licensed IARC).

## Notes for certification

Supplemental info → Additional Testing Information → Description (Credentials stay empty: no
sign-in):

To test: install Ollama from https://ollama.com and run "ollama pull gemma3:4b". Open Codescry,
follow the setup (it detects Ollama and the model), pick any folder that holds a few code projects
and start a scan. Without Ollama the app opens and shows how to install it. No account or sign-in
is needed.

Submission options → Restricted capabilities → why runFullTrust:

Codescry is a desktop (Win32) app packaged as MSIX. Full trust is needed because it reads the
project folders the user picks (anywhere on disk) and talks to a local model server (Ollama) on
http://127.0.0.1:11434. Both are not possible from an AppContainer. The app has no account, no
sign-in and sends no code off the device.

Publishing hold: publish as soon as it passes certification.

## Screenshots

`docs/store/*.png` (1920 x 1080): dashboard, portfolio report with heatmap and priority list,
a project's findings, the project list. Made from the app UI with the test fixtures' demo data
(no real projects), the Store wants 1366 x 768 or larger.

Captions, in that order:

1. Dashboard: every project in your folder at a glance
2. Portfolio report: heatmap and what to fix first
3. Project findings, ranked by severity, with the reasoning
4. All your projects with their health scores
