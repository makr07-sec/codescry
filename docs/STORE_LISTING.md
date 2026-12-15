# Microsoft Store listing — Codescry

The Store listing follows this file by itself: `.github/workflows/msstore.yml` runs
`scripts/msstore.py`, which compares the Store with this file, `docs/store/` (screenshots) and
`docs/RELEASE_NOTES.md`, and submits the difference through the Microsoft Store submission API,
with the `codescry-msix` package of the latest published release (docs/DEPLOYMENT.md →
"Microsoft Store (MSIX)"). It runs on a change to this file, on a published release and weekly;
nothing is submitted before 2026-12-19. A change here reaches the Store once the app it describes
is released: while main holds unreleased features, the Store keeps the text of the latest
published release. Keep the headings: the script reads them. Keep the texts in step with
README.md and PRIVACY.md.

**Live since 2026-12-06:** https://apps.microsoft.com/detail/9NGDQPSC7SDK (Store ID 9NGDQPSC7SDK,
package family `HelveticLabs.Codescry_cy01t7rbh76ra`).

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
use: the Outdated axis looks up package versions on npm, PyPI and NuGet (package
names only, never your code), and one switch in Settings turns it off.

Codescry needs Ollama (free, ollama.com) with a model such as gemma3:4b. The app checks for it and
tells you what to do if it is missing.

In English and German.

Licence: free for personal use, study, research, hobby projects and noncommercial organisations
(PolyForm Noncommercial 1.0.0). Full terms: https://www.codescry.app/license

## What's new in this version

Filled in by the script: the docs/RELEASE_NOTES.md entry of the version in the Store package.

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
In English and German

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

## German listing (de-de)

Added by the script with the first submission from 2026-12-19 on. Same package, category, price,
age rating and URLs as above. Screenshots: `docs/store/de/*.png`, same order.

### Beschreibung

Codescry prüft deinen ganzen Ordner voller Nebenprojekte mit einem KI-Modell, das deinen Rechner
nie verlässt.

Zeig ihm den Ordner, in dem deine Projekte liegen. Codescry findet jedes Projekt, liest es und
bewertet es mit einem lokalen Modell, das in Ollama auf deinem PC läuft. Du bekommst Befunde,
nach Schweregrad sortiert und mit Begründung, einen Zustandswert pro Projekt, den du über die Zeit
verfolgen kannst, und eine Heatmap über das ganze Portfolio mit einer Aufgabenliste, die zeigt,
was du zuerst beheben solltest.

Fünf Bereiche der Analyse:
• Fehlende Teile: was ein Projekt dieses Typs haben sollte, aber nicht hat.
• Funktionsvorschläge: Ergänzungen, die zum Projekt passen.
• Veraltete Technik: installierte gegen neuste Paketversionen.
• UI-Beurteilung: eine Einschätzung der Oberfläche anhand eines Screenshots.
• Ballast: Dateien, Abhängigkeiten und Funktionen, die nur Gewicht sind.

Markiere einen Befund als erledigt oder stelle ihn zurück, und Codescry merkt es sich; er kommt
nur wieder, wenn das Problem wiederkommt.

Der Ideen-Generator macht aus deinem Profil „Über mich“ (Können, Werkzeuge, Stunden pro Woche,
Themen) persönliche Projektideen mit Angaben zu Aufwand und Nutzen.

Lokal und privat: kein Konto, keine Anmeldung, keine Telemetrie, keine KI in der Cloud. Dein Code
wird auf deinem PC gelesen, an ein Modell auf deinem PC gegeben, und die Ergebnisse bleiben auf
deinem PC. Das Netz braucht nur „Veraltete Technik“: Sie schlägt Paketversionen bei
npm, PyPI und NuGet nach (nur Paketnamen, nie dein Code), und ein Schalter in den Einstellungen
stellt das ab.

Codescry braucht Ollama (gratis, ollama.com) mit einem Modell wie gemma3:4b. Die App prüft das und
sagt dir, was zu tun ist, wenn es fehlt.

Oberfläche auf Deutsch und Englisch.

Lizenz: gratis für private Nutzung, Lernen, Forschung, Hobbyprojekte und nicht kommerzielle
Organisationen (PolyForm Noncommercial 1.0.0). Alle Bedingungen (englisch):
https://www.codescry.app/license

### Neu in dieser Version

The script uses the paragraph after a "Für x.y.z:" line for the version in the Store package;
for a version without one, the English text from docs/RELEASE_NOTES.md.

Für 1.8.0:

Codescry gibt es jetzt auch auf Deutsch: Oberfläche, Befunde, Exporte und Ideen. Die Sprache
richtet sich nach deinem System und lässt sich in den Einstellungen ändern.

### Produktfunktionen (eine pro Zeile)

Prüft jedes Projekt in einem Ordner mit einem lokalen KI-Modell
Fünf Bereiche: Fehlendes, Funktionen, Veraltetes, Oberfläche, Ballast
Befunde nach Schweregrad sortiert, jeweils mit Begründung
Zustandswert pro Projekt, über die Zeit verfolgt
Heatmap und Aufgabenliste über alle Projekte
Befunde erledigen oder zurückstellen; sie kommen nur mit dem Problem zurück
Eigene Projektideen aus deinem Können und deinen Interessen
Kein Konto, keine Telemetrie, keine Cloud: dein Code bleibt auf dem PC
Ein Schalter für ganz offline
Auf Deutsch und Englisch

### Kurzbeschreibung

Codescry prüft deine Nebenprojekte mit einem KI-Modell, das deinen Rechner nie verlässt.

### Suchbegriffe (7 Felder)

Code prüfen, Projektportfolio, lokale KI, Ollama, Entwicklerwerkzeuge, Codequalität, offline

### Zusätzliche Systemanforderungen

Mindestens: Windows 10 64-Bit (1809 oder neuer) mit Microsoft Edge WebView2 Runtime (in Windows 11
enthalten), 8 GB RAM, etwa 4 GB freier Speicherplatz für das Standardmodell, installiertes Ollama.
Empfohlen: 16 GB RAM.

### Zusätzliche Lizenzbedingungen

Gratis für nicht kommerzielle Nutzung unter der PolyForm Noncommercial License 1.0.0. Alle
Bedingungen (englisch): https://www.codescry.app/license

### Bildunterschriften

1. Übersicht: jedes Projekt in deinem Ordner auf einen Blick
2. Portfolio-Bericht: Heatmap und was du zuerst beheben solltest
3. Befunde eines Projekts, nach Schweregrad sortiert, mit Begründung
4. Alle deine Projekte mit ihren Zustandswerten
