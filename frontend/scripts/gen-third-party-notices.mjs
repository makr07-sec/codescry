#!/usr/bin/env node
/**
 * Regenerates THIRD_PARTY_NOTICES.md at the repo root.
 *
 *   node scripts/gen-third-party-notices.mjs           # write the file
 *   node scripts/gen-third-party-notices.mjs --check   # fail if it is stale
 *
 * Sources:
 *   - npm  : frontend/package-lock.json, non-dev entries (what ships in the bundle),
 *            enriched with repository URLs from node_modules when it is installed
 *   - cargo: `cargo metadata` for src-tauri/ (all target platforms, dev-deps excluded)
 *
 * Output is deterministic (no timestamp) so `--check` works in CI and diffs stay clean.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = resolve(SCRIPT_DIR, '..');
const REPO_ROOT = resolve(FRONTEND_DIR, '..');
const TAURI_MANIFEST = resolve(REPO_ROOT, 'src-tauri', 'Cargo.toml');
const OUT_FILE = resolve(REPO_ROOT, 'THIRD_PARTY_NOTICES.md');
const MAX_BUFFER = 256 * 1024 * 1024;

const CHECK_ONLY = process.argv.includes('--check');
const UNKNOWN = '_not declared — see package_';

function runJson(cmd, args, cwd) {
  let stdout;
  try {
    stdout = execFileSync(cmd, args, { cwd, maxBuffer: MAX_BUFFER, encoding: 'utf8' });
  } catch (err) {
    throw new Error(`${cmd} ${args.join(' ')} failed:\n${err.stderr || err.message}`, { cause: err });
  }
  return JSON.parse(stdout);
}

/** Normalizes a package.json `repository` field to a browsable https URL. */
function repoUrl(repository) {
  const raw = typeof repository === 'string' ? repository : repository?.url;
  if (!raw) return null;

  // npm shorthands: "owner/repo", "github:owner/repo", "gitlab:…", "bitbucket:…".
  const shorthand = raw.match(/^(?:(github|gitlab|bitbucket):)?([\w.-]+\/[\w.-]+)$/);
  if (shorthand) {
    const hosts = { github: 'github.com', gitlab: 'gitlab.com', bitbucket: 'bitbucket.org' };
    return `https://${hosts[shorthand[1] || 'github']}/${shorthand[2].replace(/\.git$/, '')}`;
  }

  return raw
    .replace(/^git\+/, '')
    .replace(/^git:\/\//, 'https://')
    .replace(/^ssh:\/\/git@/, 'https://')
    .replace(/^git@([^:]+):/, 'https://$1/')
    .replace(/\.git$/, '');
}

function spdx(license, licenseFile) {
  if (typeof license === 'string' && license.trim()) return license.trim();
  // Legacy npm shape: { licenses: [{ type }] }
  if (Array.isArray(license) && license.length) {
    return license.map((l) => l.type || l).join(' OR ');
  }
  if (license?.type) return license.type;
  if (licenseFile) return `See \`${licenseFile}\` in package`;
  return UNKNOWN;
}

/** Reads an installed package's manifest, if node_modules is present. */
function installedManifest(lockPath) {
  try {
    return JSON.parse(readFileSync(resolve(FRONTEND_DIR, lockPath, 'package.json'), 'utf8'));
  } catch {
    return null;
  }
}

function collectNpm() {
  const lock = JSON.parse(readFileSync(resolve(FRONTEND_DIR, 'package-lock.json'), 'utf8'));
  if (lock.lockfileVersion < 2) {
    throw new Error(`package-lock.json v${lock.lockfileVersion} is unsupported; run npm install.`);
  }

  const out = [];
  for (const [path, entry] of Object.entries(lock.packages)) {
    // "" is the root project; `dev` marks devDependency-only installs; `link`
    // entries are workspace symlinks whose real entry appears separately.
    if (!path.startsWith('node_modules/') || entry.dev || entry.link) continue;

    const name = path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
    const version = entry.version || 'unknown';
    const manifest = installedManifest(path);
    out.push({
      name,
      version,
      license: spdx(entry.license ?? manifest?.license ?? manifest?.licenses, null),
      url:
        repoUrl(manifest?.repository) ||
        manifest?.homepage ||
        `https://www.npmjs.com/package/${name}/v/${version}`,
    });
  }
  return out;
}

function collectCargo() {
  const meta = runJson(
    'cargo',
    ['metadata', '--format-version', '1', '--locked', '--manifest-path', TAURI_MANIFEST],
    REPO_ROOT,
  );
  const pkgById = new Map(meta.packages.map((p) => [p.id, p]));
  const nodeById = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
  const rootId = meta.resolve.root;

  // BFS the resolve graph, skipping dev-only edges. A crate reached only through a
  // build-dependency edge is build-time; anything on a normal path is runtime.
  const kindById = new Map();
  const queue = [[rootId, 'runtime']];
  while (queue.length) {
    const [id, kind] = queue.shift();
    const known = kindById.get(id);
    if (known === 'runtime' || known === kind) continue;
    kindById.set(id, kind);
    for (const dep of nodeById.get(id)?.deps || []) {
      const kinds = dep.dep_kinds.map((k) => k.kind);
      if (kinds.every((k) => k === 'dev')) continue;
      const edgeKind = kinds.includes(null) ? kind : 'build';
      queue.push([dep.pkg, edgeKind]);
    }
  }
  kindById.delete(rootId);

  const CRATES_IO = 'registry+https://github.com/rust-lang/crates.io-index';
  return [...kindById.entries()].map(([id, kind]) => {
    const p = pkgById.get(id);
    const fromCratesIo = (p.source || '').startsWith(CRATES_IO);
    return {
      name: p.name,
      version: p.version,
      license: spdx(p.license, p.license_file),
      kind,
      url: fromCratesIo
        ? `https://crates.io/crates/${p.name}/${p.version}`
        : repoUrl(p.repository) || p.homepage || p.source || '_local path dependency_',
    };
  });
}

const byNameVersion = (a, b) =>
  a.name.localeCompare(b.name, 'en') || a.version.localeCompare(b.version, 'en', { numeric: true });

function table(rows) {
  const lines = ['| Package | Version | License | Source |', '| --- | --- | --- | --- |'];
  for (const r of rows) {
    const src = r.url.startsWith('http') ? `<${r.url}>` : r.url;
    lines.push(`| \`${r.name}\` | ${r.version} | ${r.license} | ${src} |`);
  }
  return lines.join('\n');
}

function licenseSummary(rows) {
  const counts = new Map();
  for (const r of rows) counts.set(r.license, (counts.get(r.license) || 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en'))
    .map(([license, n]) => `- ${license} — ${n}`)
    .join('\n');
}

function render(npm, cargo) {
  const runtime = cargo.filter((c) => c.kind === 'runtime').sort(byNameVersion);
  const build = cargo.filter((c) => c.kind === 'build').sort(byNameVersion);
  const all = [...npm, ...cargo];

  return `# Third-Party Notices

Codescry bundles third-party open-source software. This file lists every dependency that
ships in, or is used to produce, a Codescry desktop build, with the license each one is
distributed under.

**Do not edit by hand.** Regenerate with \`npm run licenses\` from \`frontend/\`
(see [frontend/scripts/gen-third-party-notices.mjs](frontend/scripts/gen-third-party-notices.mjs)).

Codescry itself is licensed under the terms in [LICENSE](LICENSE).

## The on-device model is not bundled

Codescry ships **no model weights**. The analysis model runs on your machine through a local
[Ollama](https://ollama.com) server (\`127.0.0.1:11434\`) that you install and manage yourself.
Ollama and any model you pull through it are **fetched separately and covered by their own
licenses** — Ollama's own license, plus the individual license of each model (for example the
Llama Community License, the Gemma Terms of Use, Apache-2.0, or MIT). Those terms differ per
model and some restrict commercial use or redistribution. Codescry grants you no rights to
those artifacts; review the license of any model you pull. Nothing in this file applies to them.

## Summary

| Ecosystem | Packages |
| --- | --- |
| npm (frontend, production dependencies) | ${npm.length} |
| Cargo (\`src-tauri\`, runtime dependencies) | ${runtime.length} |
| Cargo (\`src-tauri\`, build-time dependencies) | ${build.length} |
| **Total** | **${all.length}** |

Licenses in use across all ${all.length} packages:

${licenseSummary(all)}

## npm dependencies (\`frontend/\`)

Production dependencies only — devDependencies (test, lint, and build tooling) are not
redistributed and are excluded.

${table(npm.slice().sort(byNameVersion))}

## Cargo runtime dependencies (\`src-tauri/\`)

Crates linked into the shipped desktop binary. Resolved across **all** supported target
platforms (macOS, Windows, Linux), so any single build links a subset of this list.

${table(runtime)}

## Cargo build-time dependencies (\`src-tauri/\`)

Crates used to produce the binary (proc-macros, code generation, build scripts). Their code is
generally not redistributed, but they are listed for completeness. Dev-dependencies are excluded.

${table(build)}
`;
}

const npm = collectNpm();
const cargo = collectCargo();
const output = render(npm, cargo);

if (CHECK_ONLY) {
  let current = null;
  try {
    current = readFileSync(OUT_FILE, 'utf8');
  } catch {
    // Missing file counts as stale; handled below.
  }
  if (current !== output) {
    console.error('THIRD_PARTY_NOTICES.md is out of date. Run `npm run licenses`.');
    process.exit(1);
  }
  console.log('THIRD_PARTY_NOTICES.md is up to date.');
} else {
  writeFileSync(OUT_FILE, output, 'utf8');
  console.log(`Wrote ${OUT_FILE} — ${npm.length} npm, ${cargo.length} cargo packages.`);
}
