# Microsoft Store listing — Codescry

Copy these into Partner Center → Codescry → submission → Store listings (English, en-us).
Keep them in step with README.md and PRIVACY.md. Package: the `codescry-msix` artifact of the
release run (docs/DEPLOYMENT.md → "Microsoft Store (MSIX)").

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
(PolyForm Noncommercial 1.0.0). Using Codescry for a business needs a commercial licence:
support@codescry.app.

## What's new in this version

First release in the Microsoft Store. Updates now arrive through the Store.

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

## Search terms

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
- Additional licence terms: https://www.codescry.app/license
- Copyright: © HelveticLabs

## Pricing and availability

Free. All markets.

## Notes for certification

Codescry is a desktop (Win32) app packaged as MSIX with runFullTrust. Full trust is needed because
it reads project folders the user picks and talks to a local model server (Ollama) on
http://127.0.0.1:11434. It has no account and no sign-in.

To test: install Ollama from https://ollama.com and run `ollama pull gemma3:4b`. Open Codescry,
follow the setup (it detects Ollama and the model), pick any folder that holds a few code
projects and start a scan. Without Ollama the app opens and shows how to install it.

## Screenshots

`docs/store/*.png` (1920 x 1080): dashboard, portfolio report with heatmap and priority list,
a project's findings, the project list. Made from the app UI with the test fixtures' demo data
(no real projects), the Store wants 1366 x 768 or larger.
