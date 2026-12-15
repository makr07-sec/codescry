# Security Policy

Codescry is a local-first desktop app. It reads folders you point it at, analyses them with
a model running on your own machine, and stores results in a local SQLite database. This
document explains which versions get fixes, how to report a vulnerability, how fast you can
expect a reply, and what the threat model actually is.

## Supported versions

Codescry ships as a desktop bundle with no server component, so there is nothing to patch
centrally — fixes reach users only when they install a new build. Only the latest release
receives security fixes; there are no backport branches.

| Version                   | Supported          |
| ------------------------- | ------------------ |
| Latest `1.x` release      | ✅ Security fixes  |
| Any earlier `1.x` release | ❌ Upgrade instead |
| `0.x` pre-releases        | ❌ Unsupported     |

If you are running an older build, upgrade before reporting — the issue may already be
fixed. Settings → About shows your installed version and checks for a newer one.

## Reporting a vulnerability

**Do not open a public GitHub issue for a security problem.** Use one of these instead:

1. **GitHub private advisory (preferred)** —
   [Report a vulnerability](https://github.com/makr07-sec/codescry/security/advisories/new)
   on this repository. This keeps the report private, gives us a place to collaborate on a
   patch, and handles CVE assignment if one is warranted.
2. **Email** — <support@codescry.app>, with a subject line starting `SECURITY:`. Use this
   if you cannot or would rather not use GitHub.

A useful report includes:

- Affected version and OS (Settings → About has the version string).
- What an attacker gains — read access to files outside the scanned root, code execution,
  data leaving the machine, and so on.
- Reproduction steps, ideally a minimal sample project folder that triggers it.
- Whether it needs the user to take an action (pick a specific folder, import a file).

Please do not test against machines or repositories you do not own, and do not include real
secrets in a report — a placeholder that shows the shape of the problem is enough.

## Response window

Codescry is maintained by one person, so these are realistic commitments rather than
enterprise SLAs:

| Stage                                        | Target                          |
| -------------------------------------------- | ------------------------------- |
| Acknowledge the report                       | 5 business days                 |
| Initial assessment (valid / severity / plan) | 10 business days                |
| Fix released — high or critical              | 30 days from confirmation       |
| Fix released — low or moderate               | Next feature release, ≤ 90 days |

If you have not heard back within the acknowledgement window, send a follow-up — assume the
message was lost rather than ignored.

We ask for **coordinated disclosure**: keep the issue private until a fix ships or 90 days
have passed since acknowledgement, whichever comes first. Reporters are credited in the
release notes and the advisory unless they ask not to be.

## Threat model

Codescry has a deliberately small attack surface: no accounts, no credentials, no telemetry,
no server. Two things cross a trust boundary — the **filesystem** it reads and the
**outbound network calls** (on by default, stopped by offline mode). Everything below is
scoped to those.

[PRIVACY.md](PRIVACY.md) covers the same two surfaces from a data-handling angle and is the
authoritative description of what leaves the machine; this document is about how they break.

### 1. Filesystem access

- **What it reads.** Only directories the user explicitly picks through the OS folder
  picker. Scanning walks a bounded depth and skips dot-directories, `node_modules`,
  `__pycache__` and `target`. What actually reaches the model prompt is narrow: a two-level
  file tree, a truncated README, a truncated manifest (`package.json`, `pyproject.toml`
  and friends) and, for the Missing pieces, Feature gaps and Bloat checks, a few short source
  excerpts (about 6 KB per check) picked by a keyword ranking on the device. Lines that look
  like credentials are withheld from the excerpts on a best-effort basis, so a format the
  filter misses can reach the local model. Source files are read into memory for that ranking
  during a scan, but they are not bulk-read into prompts.
- **What it writes.** Two places, both intentional: the SQLite results database in the
  app-data directory (see [docs/USER_GUIDE.md](docs/USER_GUIDE.md) for the per-OS path), and
  Markdown/JSON exports to a path chosen in a save dialog. **Codescry never writes into the
  projects it scans** — analysis is read-only against your code.
- **Trusted input?** No. A scanned project is untrusted input. Manifests, READMEs and
  directory names come from whatever repository you point at, including ones cloned from
  strangers. Escaping the selected root, following a symlink out of it, or turning a crafted
  manifest into code execution are all in scope.
- **At rest.** The results database is a plain, unencrypted SQLite file protected by normal
  OS file permissions. It holds project paths, findings text and your "About Me" profile.
  Anyone with your user account — or a backup of it — can read it. Codescry does not claim
  encryption at rest.

### 2. Outbound network calls (on by default, five hosts)

In normal operation Codescry talks to exactly five hosts, all over HTTPS, all skippable:

| Host                                   | Why                                                      | What is sent            |
| -------------------------------------- | -------------------------------------------------------- | ----------------------- |
| `registry.npmjs.org`                   | Latest version for the Outdated axis                     | Package name            |
| `pypi.org`                             | Same, Python                                             | Package name            |
| `api.nuget.org`                        | Same, .NET                                               | Package name            |
| `github.com`                           | Update check, once per launch (`codescry-downloads`)     | Nothing but the request |
| `release-assets.githubusercontent.com` | The installer, only after you click "Install update"     | Nothing but the request |

Three properties worth being explicit about:

- **Dependency names leave the machine.** Registry lookups necessarily send the name of each
  dependency being checked (at most 60 per project). If your manifests reference private or
  internal package names, those names — not their contents, not your code — become visible to
  the registry operator and to anyone observing the request. Enable **offline mode** in
  Settings if that matters for your work.
- **Offline mode is a hard switch.** With it enabled, registry lookups and the update check
  short-circuit before any socket is opened. Scanning still works; the Outdated axis degrades
  to what it can determine locally. Turning the Outdated axis off alone also stops the
  registry lookups.
- **The updater never self-installs.** The update check reads release metadata only. Codescry
  does not download or execute a new version on its own: that happens only after you click
  "Install update". The installer is then fetched from the public `codescry-downloads`
  repository on GitHub and nowhere else, and its signature is verified against the key built
  into the app before it is run — a file that fails the check is refused. "Download manually"
  opens the download page in your system browser instead; that is the only URL the app opens.

**There is no telemetry, analytics, crash reporting or account system, and none is planned.**
Any observed outbound connection to a host not in the table above is a vulnerability — please
report it.

### 3. The local model engine

Analysis runs against an [Ollama](https://ollama.com) server on `http://127.0.0.1:11434`.
Prompt content, and any screenshot you attach for the UI axis, go to that loopback address
and nowhere else. Two consequences:

- The connection is plaintext HTTP over loopback. That is fine against a network attacker and
  useless against an attacker already running code as your user — any local process able to
  reach loopback can also reach the engine.
- **Ollama is a separate product with its own trust boundary.** Vulnerabilities in Ollama, or
  in the models you pull through it, belong in Ollama's tracker, not here. What belongs here
  is Codescry mishandling the engine — for example sending prompt data anywhere other than the
  configured local engine, or treating model output as trusted.

One case looks like a fifth host and is worth naming: **pulling a model is a real download.**
When you start a pull from the Models screen, your local Ollama engine fetches the weights from
`ollama.com`. That connection is Ollama's, not Codescry's, it is initiated by you, and it
carries none of your data — but the bytes it brings back are what subsequently analyses your
code, so treat model provenance as part of your own supply chain.

Model output is untrusted text. It is rendered as findings and must never be executed,
evaluated, or used to construct a filesystem path or a shell command. A prompt-injection
payload planted in a README that makes Codescry do something beyond producing wrong findings
is in scope.

### 4. Webview and IPC boundary

The frontend is a webview with no direct capability to touch the disk, the network, or a
shell — see [src-tauri/capabilities/default.json](src-tauri/capabilities/default.json), which
grants `core:default` only. Every disk and network operation goes through an explicit Rust
command. A Tauri command that leaks data outside its intended scope, or a capability grant
wider than it needs to be, is in scope.

### 5. Supply chain

Dependencies are the largest realistic risk in a local app. Dependabot tracks updates and
[`.github/workflows/security.yml`](.github/workflows/security.yml) runs `npm audit` weekly.
Reports about a vulnerable dependency that Codescry actually reaches at runtime are welcome
and useful.

### Out of scope

Not vulnerabilities, and will be closed as such:

- **Inaccurate findings.** Codescry's output is advisory and model-generated; a wrong, missing
  or nonsensical finding is a quality bug, not a security issue. See [TERMS.md](TERMS.md).
- **Missing encryption at rest**, as documented above.
- **Attacks that assume the attacker already has code execution as your user**, root, or
  physical access to an unlocked machine.
- **Vulnerabilities in Ollama, in a downloaded model, or in your OS** — report those upstream.
- **Resource exhaustion from pointing Codescry at a pathologically large folder.** Bounded
  scanning is a robustness concern; file it as a normal issue.
- **The `backend/` FastAPI scaffold.** Inherited from the project template, unused by Codescry,
  and not shipped in any bundle.
- **Self-XSS**, and issues that require the user to paste attacker-supplied content into their
  own Settings fields.

## Hardening you can do yourself

- Turn on **offline mode** to eliminate all outbound traffic, including the update check.
- Scan copies rather than working trees when auditing repositories you do not trust.
- Back up or wipe the results database directly — it is one directory, documented in
  [docs/USER_GUIDE.md](docs/USER_GUIDE.md). Deleting it removes every stored finding, project
  path and profile.
