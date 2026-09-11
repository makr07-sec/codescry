"""Fails the build on an unaccepted pip-audit finding.

The mirror of frontend/scripts/check-audit.mjs, same policy, same allowlist
shape: every vulnerability pip-audit reports fails the Security audit workflow
unless `.pip-audit-allow.json` lists it with a reason and an expiry date, and an
expired entry is itself an error so an accepted risk gets re-accepted on purpose
rather than rotting.

Unlike npm, pip-audit reports no severity — PyPI advisories do not carry one
consistently — so there is no threshold here: anything it finds blocks until it
is fixed or explicitly accepted.

Usage:
    python scripts/check_audit.py            # runs pip-audit over this env
    python scripts/check_audit.py --json f   # reads a saved report (tests)
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from dataclasses import dataclass
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

ISO_DAY = re.compile(r"^\d{4}-\d{2}-\d{2}$")

ROOT = Path(__file__).resolve().parent.parent
ALLOW_FILE = ROOT / ".pip-audit-allow.json"


@dataclass(frozen=True)
class Finding:
    id: str
    package: str
    version: str
    fix_versions: tuple[str, ...]

    def describe(self) -> str:
        fix = f" [fix: {', '.join(self.fix_versions)}]" if self.fix_versions else " [no fix published]"
        return f"{self.id} in {self.package} {self.version}{fix}"


def run_pip_audit() -> str:
    """pip-audit exits non-zero when it finds anything, so stdout is the payload
    either way; only a missing binary or a crash is fatal here."""
    proc = subprocess.run(
        [sys.executable, "-m", "pip_audit", "--format=json", "--progress-spinner=off"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    if not proc.stdout.strip():
        raise SystemExit(f"pip-audit produced no report (exit {proc.returncode}):\n{proc.stderr}")
    return proc.stdout


def collect_findings(report: dict[str, Any]) -> list[Finding]:
    out: list[Finding] = []
    for dep in report.get("dependencies", []):
        for vuln in dep.get("vulns", []):
            out.append(
                Finding(
                    id=vuln.get("id", "UNKNOWN"),
                    package=dep.get("name", "?"),
                    version=dep.get("version", "?"),
                    fix_versions=tuple(vuln.get("fix_versions", []) or ()),
                )
            )
    return out


def read_allowlist(
    raw: dict[str, Any], today: date
) -> tuple[dict[str, dict[str, Any]], list[str]]:
    entries: dict[str, dict[str, Any]] = {}
    errors: list[str] = []
    allow = raw.get("allow", [])
    if not isinstance(allow, list):
        return entries, ['.pip-audit-allow.json: "allow" must be a list']
    for entry in allow:
        vuln_id = entry.get("id") if isinstance(entry, dict) else None
        if not vuln_id:
            errors.append(".pip-audit-allow.json: an entry has no id (PYSEC-… / GHSA-…)")
            continue
        if not entry.get("reason"):
            errors.append(f"{vuln_id}: allowlist entry has no reason")
        raw_expires = str(entry.get("expires", ""))
        try:
            if not ISO_DAY.match(raw_expires):
                raise ValueError(raw_expires)
            expires = date.fromisoformat(raw_expires)
        except ValueError:
            errors.append(f'{vuln_id}: allowlist entry needs "expires" as YYYY-MM-DD')
            continue
        # Live through the end of the named day.
        if expires < today:
            errors.append(
                f"{vuln_id}: allowlist entry expired on {expires} — re-review it"
                " (upgrade the dependency, or renew with a fresh reason)"
            )
            continue
        entries[vuln_id] = entry
    return entries, errors


def evaluate(
    report: dict[str, Any], allow_raw: dict[str, Any], today: date
) -> tuple[list[Finding], list[tuple[Finding, dict[str, Any]]], list[str], list[str]]:
    """-> (blocking, accepted, unused allowlist ids, allowlist errors)"""
    entries, errors = read_allowlist(allow_raw, today)
    blocking: list[Finding] = []
    accepted: list[tuple[Finding, dict[str, Any]]] = []
    for finding in collect_findings(report):
        entry = entries.get(finding.id)
        if entry:
            accepted.append((finding, entry))
        else:
            blocking.append(finding)
    used = {entry["id"] for _, entry in accepted}
    unused = [vuln_id for vuln_id in entries if vuln_id not in used]
    return blocking, accepted, unused, errors


def main() -> int:
    argv = sys.argv[1:]
    if "--json" in argv:
        raw = Path(argv[argv.index("--json") + 1]).read_text(encoding="utf-8")
    else:
        raw = run_pip_audit()
    report = json.loads(raw)
    allow_raw = json.loads(ALLOW_FILE.read_text(encoding="utf-8")) if ALLOW_FILE.exists() else {}

    blocking, accepted, unused, errors = evaluate(report, allow_raw, datetime.now(UTC).date())

    for finding, entry in accepted:
        print(f"· accepted {finding.describe()} until {entry['expires']} — {entry['reason']}")
    for vuln_id in unused:
        print(f"· allowlist entry {vuln_id} matched nothing — drop it from .pip-audit-allow.json")
    for err in errors:
        print(f"✕ {err}", file=sys.stderr)
    for finding in blocking:
        print(f"✕ {finding.describe()}", file=sys.stderr)

    if blocking or errors:
        print(
            f"\n{len(blocking)} unaccepted vulnerability(ies) and {len(errors)} allowlist problem(s)."
            "\nUpgrade the dependency, or accept the risk in backend/.pip-audit-allow.json with a"
            ' reason and an expiry (see docs/RUNBOOK.md → "Dependency audits").',
            file=sys.stderr,
        )
        return 1
    print("✓ no unaccepted Python vulnerabilities")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
