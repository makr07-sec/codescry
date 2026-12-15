<p align="center">
  <img src="handoff/appicon-256.png" alt="Codescry" width="128" height="128">
</p>

<h1 align="center">Codescry</h1>

<p align="center">
  <strong>Audit your whole folder of side projects with a model that never leaves your machine.</strong>
</p>

<p align="center">
  <a href="https://github.com/makr07-sec/codescry/releases/latest">Download</a> ·
  <a href="docs/USER_GUIDE.md">User guide</a> ·
  <a href="docs/REQUIREMENTS.md">Requirements</a> ·
  <a href="https://www.codescry.app">codescry.app</a> ·
  <a href="LICENSE">License</a>
</p>

## What it does

Point Codescry at the folder where your projects live. It detects each project, reads it, and
grades it with an on-device model.

**Portfolio auditor**

- **Five analysis axes** — *Missing* (what a project of this type should have but doesn't),
  *Feature* (additions that fit what it actually is), *Outdated* (installed vs. latest versions),
  *UI* (screenshot-based quality read), *Bloat* (dead-weight files, deps and features).
- **Severity-ranked findings** per project, each with the reasoning behind it. Resolve or snooze
  one and Codescry remembers — it reopens only if the problem comes back.
- **Health score** per project, tracked over time so you can see a project improve or rot.
- **Portfolio heatmap + priority list** — which projects are worst off, and what to fix first
  across all of them.

**Idea generator**

Fill in an "About Me" profile — skills, tools, hours per week, domains you care about — and get
personal project ideas back, sorted into your chosen categories and tagged with effort and impact.
Star the ones worth keeping.

**English and German**

Codescry speaks English and German. It follows your system language; change it in
**Settings → Appearance → Language**. Results from earlier scans keep the language they were
scanned in.

## Local-first, private by default

No account. No sign-up. No telemetry. No cloud inference. Your code is read on your machine, sent
to a model running on your machine, and the results are stored on your machine.

(That is the app. The codescry.app *website* keeps a cookieless, aggregate visitor count on its
home page — see [PRIVACY.md](PRIVACY.md#the-website). Nothing ships in the desktop build.)

The app makes exactly two kinds of outbound request, and **one toggle — "Go fully offline" in
Settings — stops both**:

- The **Outdated** axis looks up latest package versions on public registries
  (npm · PyPI · NuGet). It sends package names, never your code.
- Once per launch it asks GitHub whether a newer release exists. It sends nothing about you or
  your projects, and never downloads or installs anything on its own — an update is fetched
  and installed only when you click "Install update".

Full detail, endpoint by endpoint: [PRIVACY.md](PRIVACY.md) and
[TERMS.md §4](TERMS.md#4-data-and-network-use).

Everything Codescry stores lives in one app-data folder. Settings shows you where it is and wipes
it on request; your project folders are never modified.

## Install

Grab the build for your OS from the
**[latest release](https://github.com/makr07-sec/codescry/releases/latest)**:

| OS      | File            |
| ------- | --------------- |
| macOS   | `.dmg`          |
| Windows | `.exe` setup, or `.msi` to install for all users |
| Linux   | `.AppImage` / `.deb` |

On Windows you can also install Codescry from the
**[Microsoft Store](https://apps.microsoft.com/detail/9NGDQPSC7SDK)**: signed by Microsoft, so there is no SmartScreen
prompt, and the Store installs the updates.

## Model requirements

Codescry needs a local model engine — **[Ollama](https://ollama.com)** — installed and running.
Install it once; Codescry downloads and manages the model itself from onboarding or Settings.

- **RAM:** 8 GB minimum for the default model, 16 GB for the large one.
- **Disk:** ~4 GB for the default model (plus the app).
- **GPU:** optional. Everything works on CPU, just slower.

| Model         | Size   | RAM   | Notes                                             |
| ------------- | ------ | ----- | ------------------------------------------------- |
| `gemma3:4b`   | 3.3 GB | 6 GB  | **Default** — balanced, sees screenshots (UI axis) |
| `qwen3:4b`    | 2.6 GB | 6 GB  | Strong code reasoning, no vision                   |
| `llama3.2:3b` | 2.0 GB | 4 GB  | Smallest and fastest, lighter findings, no vision  |
| `gemma3:12b`  | 8.1 GB | 12 GB | Slower, better — needs a beefier machine           |

Only vision-capable models can run the UI axis. Switch models any time in Settings.

**Scanning stays disabled until a model is ready** — the engine has to be reachable and the
selected model installed and digest-verified. Full detail, plus per-OS notes and what happens
on CPU-only machines: **[System requirements](docs/REQUIREMENTS.md)**.

## Documentation

**[User guide](docs/USER_GUIDE.md)** — first run, running scans, reading reports, resolving and
snoozing findings, what each of the five axes checks, offline mode, exporting, the idea
generator, and where your data lives.

**[System requirements](docs/REQUIREMENTS.md)** — supported Ollama tags, minimum and
recommended RAM and disk, how GPU/NPU acceleration is delegated to the engine (and why CPU-only
is fine), per-OS notes for Windows, macOS and Linux, and exactly how the model gate blocks
scanning until a model is installed and verified.

**[Security policy](SECURITY.md)** — supported versions, how to report a vulnerability
privately, response windows, and the threat model: what Codescry reads off disk, every host it
can ever contact, and what falls outside scope.

Found a vulnerability? Do not open a public issue — use a
[GitHub security advisory](https://github.com/makr07-sec/codescry/security/advisories/new) or
email <support@codescry.app> with a `SECURITY:` subject line.

## Build from source

```bash
cd frontend && npm ci
npm run tauri:dev
```

Needs [Rust](https://rustup.rs) plus a platform toolchain: Xcode command-line tools on macOS, the
Visual Studio "Desktop development with C++" workload on Windows, `webkit2gtk` and friends on Linux.

## Tech stack

React + TypeScript on [Tauri 2](https://v2.tauri.app) (Rust), SQLite for results, and
[Ollama](https://ollama.com) for on-device inference with schema-constrained output.

## Commercial licence

Codescry, the app and its source, is free for personal use, study, research, hobby projects and
noncommercial organisations (charities, schools, public bodies) under the
[PolyForm Noncommercial License 1.0.0](LICENSE).

Using it **for a business** — at work in a company, or for paid client work — needs a
commercial licence. Write to [support@codescry.app](mailto:support@codescry.app) with the company
name and the number of people who will use it.

Codescry 1.6.1 and earlier were published under the MIT License; copies of those versions keep
it. Every later version is under the PolyForm Noncommercial License.

## Legal

- **[PolyForm Noncommercial 1.0.0](LICENSE)** — © 2026 Marvin Krieg (HelveticLabs). Free for
  personal use, study, research, hobby projects and noncommercial organisations; see
  [Commercial licence](#commercial-licence) for use at work.
- **[Terms of use](TERMS.md)** — findings are advisory, not an audit of record; you supply the
  model and are responsible for its output.
- **[Privacy](PRIVACY.md)** — what stays on your device, and the two requests that don't.
- **[Third-party notices](THIRD_PARTY_NOTICES.md)** — licenses of bundled dependencies.
- **[Imprint](https://www.codescry.app/imprint)** — operator details.

Codescry does not bundle a language model. The model you download from
[Ollama](https://ollama.com) carries its own license and acceptable-use policy — see
[TERMS.md §5](TERMS.md#5-third-party-models-ollama).
