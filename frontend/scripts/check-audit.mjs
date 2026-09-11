// Fails the build on an unaccepted npm advisory.
//
// `npm audit` has no ignore file of its own, so the choice is between a check
// that cannot fail (`npm audit || true` — a report nobody reads) and one that
// blocks on advisories with no fix available. This is the middle: every
// advisory at or above THRESHOLD fails, unless it is listed in
// .npm-audit-allow.json with a reason and an expiry date. An expired entry is
// itself an error, so an accepted risk has to be re-accepted on purpose.
//
// Usage: node scripts/check-audit.mjs [--json <file>]
//   --json  read a saved `npm audit --json` report instead of running one
//           (used by the unit test; CI just runs the audit itself)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const ALLOW_FILE = resolve(root, ".npm-audit-allow.json");

// Everything at or above this fails. `npm audit --audit-level=high` uses the
// same ordering; kept explicit so the allowlist and the gate agree.
const SEVERITIES = ["info", "low", "moderate", "high", "critical"];
const THRESHOLD = "high";

function atOrAbove(severity) {
  const i = SEVERITIES.indexOf(severity);
  return i >= 0 && i >= SEVERITIES.indexOf(THRESHOLD);
}

function runAudit() {
  try {
    // Exits non-zero whenever anything was found, so the throw is the normal
    // path and the report lives on stdout either way.
    return execFileSync("npm", ["audit", "--json"], {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
      shell: process.platform === "win32",
    });
  } catch (err) {
    if (typeof err.stdout === "string" && err.stdout.trim()) return err.stdout;
    throw err;
  }
}

// GHSA id out of an advisory URL: that is the stable identifier across npm
// registries, while `source` is a numeric id local to the advisory database.
function ghsa(url = "") {
  const m = /GHSA-[0-9a-z-]+/i.exec(url);
  return m ? m[0] : null;
}

/** Flatten `npm audit --json` (auditReportVersion 2) into one row per advisory. */
export function collectAdvisories(report) {
  if (report.auditReportVersion !== 2) {
    throw new Error(
      `unsupported audit report version ${report.auditReportVersion ?? "?"} — expected 2 (npm 7+)`,
    );
  }
  const seen = new Map();
  for (const vuln of Object.values(report.vulnerabilities ?? {})) {
    for (const via of vuln.via ?? []) {
      // A string `via` is a transitive pointer at another vulnerable package;
      // the advisory itself is recorded on that package's own entry.
      if (typeof via !== "object") continue;
      const id = ghsa(via.url) ?? (via.source != null ? String(via.source) : via.title);
      if (!id || seen.has(id)) continue;
      seen.set(id, {
        id,
        package: via.name ?? vuln.name,
        severity: via.severity ?? vuln.severity ?? "unknown",
        title: via.title ?? "(no title)",
        url: via.url ?? "",
        fixAvailable: Boolean(vuln.fixAvailable),
      });
    }
  }
  return [...seen.values()];
}

/** Validate the allowlist itself. Returns { entries, errors }. */
export function readAllowlist(raw, today = new Date()) {
  const errors = [];
  const entries = new Map();
  const list = raw?.allow ?? [];
  if (!Array.isArray(list)) {
    return { entries, errors: ['.npm-audit-allow.json: "allow" must be an array'] };
  }
  for (const entry of list) {
    const id = entry?.id;
    if (!id) {
      errors.push(".npm-audit-allow.json: an entry has no id (use the GHSA id)");
      continue;
    }
    if (!entry.reason) errors.push(`${id}: allowlist entry has no reason`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.expires ?? "")) {
      errors.push(`${id}: allowlist entry needs "expires" as YYYY-MM-DD`);
      continue;
    }
    // End of the named day, so an entry is live through its expiry date.
    if (new Date(`${entry.expires}T23:59:59Z`) < today) {
      errors.push(
        `${id}: allowlist entry expired on ${entry.expires} — re-review it (bump the dep, or renew with a fresh reason)`,
      );
      continue;
    }
    entries.set(id, entry);
  }
  return { entries, errors };
}

/** The whole policy, pure so the test can drive it without npm. */
export function evaluate(report, allowRaw, today = new Date()) {
  const advisories = collectAdvisories(report);
  const { entries, errors } = readAllowlist(allowRaw, today);
  const blocking = [];
  const accepted = [];
  for (const adv of advisories) {
    if (!atOrAbove(adv.severity)) continue;
    const allow = entries.get(adv.id) ?? entries.get(adv.package);
    if (allow) accepted.push({ ...adv, allow });
    else blocking.push(adv);
  }
  const usedIds = new Set(accepted.map((a) => a.allow.id));
  const unused = [...entries.keys()].filter((id) => !usedIds.has(id));
  return { advisories, blocking, accepted, unused, errors };
}

function main() {
  const jsonArg = process.argv.indexOf("--json");
  const raw = jsonArg > -1 ? readFileSync(process.argv[jsonArg + 1], "utf8") : runAudit();
  const report = JSON.parse(raw);
  const allowRaw = existsSync(ALLOW_FILE) ? JSON.parse(readFileSync(ALLOW_FILE, "utf8")) : {};
  const { blocking, accepted, unused, errors } = evaluate(report, allowRaw);

  for (const entry of accepted) {
    console.log(
      `· accepted ${entry.id} (${entry.package}, ${entry.severity}) until ${entry.allow.expires} — ${entry.allow.reason}`,
    );
  }
  for (const id of unused) {
    console.log(`· allowlist entry ${id} matched nothing — drop it from .npm-audit-allow.json`);
  }
  for (const err of errors) console.error(`✕ ${err}`);
  for (const adv of blocking) {
    console.error(
      `✕ ${adv.severity} ${adv.id} in ${adv.package} — ${adv.title}${adv.url ? ` (${adv.url})` : ""}` +
        (adv.fixAvailable ? " [fix available: npm audit fix]" : " [no fix published]"),
    );
  }

  if (blocking.length || errors.length) {
    console.error(
      `\n${blocking.length} unaccepted advisory(ies) at ${THRESHOLD}+ and ${errors.length} allowlist problem(s).` +
        `\nFix the dependency, or accept the risk in frontend/.npm-audit-allow.json with a reason and an expiry` +
        ` (see docs/RUNBOOK.md → "Dependency audits").`,
    );
    process.exit(1);
  }
  console.log(`✓ no unaccepted npm advisories at ${THRESHOLD} or above`);
}

// Importable for the unit test; only the CLI path runs the audit.
if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  main();
}
