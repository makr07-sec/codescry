"""The dependency-audit gate (scripts/check_audit.py).

Driven with synthetic pip-audit reports: a real run reports whatever today's
advisory database says, which would make this suite change under its own feet.
"""

from __future__ import annotations

import importlib.util
import sys
from datetime import date
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest

pytestmark = pytest.mark.regression

TODAY = date(2026, 9, 12)


def _load() -> ModuleType:
    """scripts/ is not a package on the path — load the file directly.

    The module has to be in sys.modules *before* it executes: @dataclass looks
    its own class's module up there while processing the class body.
    """
    path = Path(__file__).resolve().parent.parent / "scripts" / "check_audit.py"
    spec = importlib.util.spec_from_file_location("check_audit", path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


check_audit = _load()


def report(*vulns: tuple[str, str]) -> dict[str, Any]:
    """(vuln id, package) pairs -> a pip-audit --format=json document."""
    return {
        "dependencies": [
            {
                "name": package,
                "version": "1.0.0",
                "vulns": [{"id": vuln_id, "fix_versions": ["1.0.1"]}],
            }
            for vuln_id, package in vulns
        ]
    }


def test_unaccepted_vulnerability_blocks() -> None:
    blocking, accepted, _, errors = check_audit.evaluate(
        report(("PYSEC-2026-1", "httpx")), {"allow": []}, TODAY
    )
    assert [f.id for f in blocking] == ["PYSEC-2026-1"]
    assert accepted == []
    assert errors == []


def test_clean_report_passes() -> None:
    blocking, accepted, unused, errors = check_audit.evaluate({}, {"allow": []}, TODAY)
    assert (blocking, accepted, unused, errors) == ([], [], [], [])


def test_live_allowlist_entry_accepts() -> None:
    allow = {"allow": [{"id": "PYSEC-2026-1", "reason": "no fix yet", "expires": "2026-12-01"}]}
    blocking, accepted, _, errors = check_audit.evaluate(
        report(("PYSEC-2026-1", "httpx")), allow, TODAY
    )
    assert blocking == []
    assert accepted[0][1]["reason"] == "no fix yet"
    assert errors == []


def test_entry_is_live_through_its_expiry_day() -> None:
    allow = {"allow": [{"id": "PYSEC-2026-1", "reason": "r", "expires": "2026-09-12"}]}
    _, errors = check_audit.read_allowlist(allow, TODAY)
    assert errors == []


def test_expired_entry_blocks_again_and_says_so() -> None:
    allow = {"allow": [{"id": "PYSEC-2026-1", "reason": "r", "expires": "2026-08-01"}]}
    blocking, _, _, errors = check_audit.evaluate(report(("PYSEC-2026-1", "httpx")), allow, TODAY)
    assert len(blocking) == 1
    assert "expired on 2026-08-01" in errors[0]


def test_entry_without_reason_or_expiry_is_an_error() -> None:
    allow = {
        "allow": [
            {"id": "PYSEC-2026-1", "expires": "2026-12-01"},
            {"id": "PYSEC-2026-2", "reason": "r"},
        ]
    }
    _, errors = check_audit.read_allowlist(allow, TODAY)
    assert "PYSEC-2026-1: allowlist entry has no reason" in errors
    assert any('PYSEC-2026-2: allowlist entry needs "expires"' in e for e in errors)


def test_stale_allowlist_entry_is_reported_but_not_fatal() -> None:
    allow = {"allow": [{"id": "PYSEC-2026-9", "reason": "fixed upstream", "expires": "2026-12-01"}]}
    blocking, _, unused, errors = check_audit.evaluate({}, allow, TODAY)
    assert unused == ["PYSEC-2026-9"]
    assert (blocking, errors) == ([], [])
