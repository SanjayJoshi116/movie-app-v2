"""vulnerability-scans: the CI gate over pip-audit, npm audit and Trivy reports
(.github/scripts/vuln_gate.py), run against fixture reports."""
import importlib.util
import io
import json
import sys
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[3]
_spec = importlib.util.spec_from_file_location("vuln_gate", REPO / ".github" / "scripts" / "vuln_gate.py")
gate = importlib.util.module_from_spec(_spec)
# dataclasses looks its class's module up in sys.modules, so register it first.
sys.modules["vuln_gate"] = gate
_spec.loader.exec_module(gate)

TODAY = "2026-12-12"

PIP_AUDIT = {
    "dependencies": [
        {"name": "django", "version": "5.2.1", "vulns": [
            {"id": "PYSEC-2026-1", "fix_versions": ["5.2.9"], "aliases": ["CVE-2026-1"], "description": "x"},
        ]},
        {"name": "requests", "version": "2.32.4", "vulns": []},
        {"name": "private-pkg",
         "skip_reason": "Dependency not found on PyPI and could not be audited: private-pkg (1.0)"},
    ],
    "fixes": [],
}

NPM_AUDIT = {
    "auditReportVersion": 2,
    "vulnerabilities": {
        "react-router": {
            "name": "react-router", "severity": "high", "isDirect": False,
            "via": [{"source": 1124268, "name": "react-router", "title": "Open redirect", "severity": "high",
                     "url": "https://github.com/advisories/GHSA-aaaa-bbbb-cccc", "range": ">=6.0.0 <7.18.0"}],
            "fixAvailable": {"name": "react-router-dom", "version": "7.18.7", "isSemVerMajor": True},
        },
        # Only points at react-router's advisory: no finding of its own.
        "react-router-dom": {"name": "react-router-dom", "severity": "moderate", "isDirect": True,
                             "via": ["react-router"], "fixAvailable": True},
        "tiny": {"name": "tiny", "severity": "low", "via": [
            {"source": 42, "name": "tiny", "title": "t", "severity": "low", "url": "", "range": "<1"}],
            "fixAvailable": False},
    },
    "metadata": {},
}

TRIVY = {
    "ArtifactName": "cinedb-backend:ci",
    "Results": [
        {"Target": "debian 12", "Class": "os-pkgs", "Vulnerabilities": [
            {"VulnerabilityID": "CVE-2026-9", "PkgName": "openssl", "InstalledVersion": "3.0.1",
             "FixedVersion": "3.0.9", "Severity": "CRITICAL"},
        ]},
        {"Target": "Python", "Class": "lang-pkgs"},
    ],
}


def _write(tmp_path, name, data):
    path = tmp_path / name
    path.write_text(data if isinstance(data, str) else json.dumps(data), encoding="utf-8")
    return str(path)


def _allow(tmp_path, *entries):
    return _write(tmp_path, "allowlist.json", {"entries": list(entries)})


def _run(tmp_path, monkeypatch, *args):
    monkeypatch.delenv("VULN_GATE_MODE", raising=False)
    summary = tmp_path / "summary.md"
    monkeypatch.setenv("GITHUB_STEP_SUMMARY", str(summary))
    out, err = io.StringIO(), io.StringIO()
    with redirect_stdout(out), redirect_stderr(err):
        code = gate.main(["--today", TODAY, *args])
    return code, out.getvalue(), err.getvalue(), summary.read_text(encoding="utf-8") if summary.exists() else ""


def _reports(tmp_path):
    return [
        "--pip-audit", _write(tmp_path, "pip.json", PIP_AUDIT),
        "--npm-audit", _write(tmp_path, "npm.json", NPM_AUDIT),
        "--trivy", _write(tmp_path, "trivy.json", TRIVY),
    ]


def test_unlisted_high_and_critical_fail_in_enforce_mode(tmp_path, monkeypatch):
    code, out, _, summary = _run(
        tmp_path, monkeypatch, "--mode", "enforce", "--allowlist", _allow(tmp_path), *_reports(tmp_path))
    assert code == 1
    assert out == summary
    for name in ("GHSA-aaaa-bbbb-cccc", "CVE-2026-9", "PYSEC-2026-1", "7.18.7", "3.0.9", "5.2.9"):
        assert name in summary
    # pip-audit (unrated), the package it couldn't audit, npm high, trivy critical
    assert summary.count("**blocking**") == 4
    assert "| private-pkg | not audited | unaudited |" in summary
    assert "| tiny | 42 | low |" in summary
    # react-router-dom only points at react-router's advisory.
    assert "| react-router-dom |" not in summary


def test_report_mode_lists_the_same_and_passes(tmp_path, monkeypatch):
    code, _, _, summary = _run(
        tmp_path, monkeypatch, "--mode", "report", "--allowlist", _allow(tmp_path), *_reports(tmp_path))
    assert code == 0
    assert summary.count("**blocking**") == 4
    assert "would fail in enforce mode" in summary


def test_mode_defaults_to_report(tmp_path, monkeypatch):
    code, _, _, summary = _run(tmp_path, monkeypatch, "--allowlist", _allow(tmp_path), *_reports(tmp_path))
    assert code == 0
    assert "(report mode)" in summary


def test_listed_findings_pass_and_show_as_accepted(tmp_path, monkeypatch):
    allow = _allow(
        tmp_path,
        {"id": "GHSA-aaaa-bbbb-cccc", "package": "react-router", "reason": "client-only app",
         "review_by": "2027-02-01"},
        {"id": "CVE-2026-9", "package": "openssl", "reason": "base bump pending", "review_by": "2027-01-15"},
        {"id": "PYSEC-2026-1", "package": "django", "reason": "not reachable", "review_by": "2027-01-01"},
        {"id": "not audited", "package": "private-pkg", "reason": "our own package", "review_by": "2027-01-01"},
    )
    code, _, _, summary = _run(tmp_path, monkeypatch, "--mode", "enforce", "--allowlist", allow, *_reports(tmp_path))
    assert code == 0
    assert "**blocking**" not in summary
    assert "accepted until 2027-02-01: client-only app" in summary
    assert "Result: passed." in summary


def test_an_entry_for_another_package_does_not_accept(tmp_path, monkeypatch):
    allow = _allow(tmp_path, {"id": "CVE-2026-9", "package": "libssl", "reason": "x", "review_by": "2027-01-01"})
    code, _, _, _ = _run(tmp_path, monkeypatch, "--mode", "enforce", "--allowlist", allow,
                         "--trivy", _write(tmp_path, "trivy.json", TRIVY))
    assert code == 1


@pytest.mark.parametrize("entry, message", [
    ({"id": "CVE-2026-9", "package": "openssl", "reason": "x", "review_by": "2026-12-11"}, "has passed"),
    ({"id": "CVE-2026-9", "package": "openssl", "reason": "x", "review_by": "2027-06-01"}, "more than 90 days out"),
    ({"id": "CVE-2026-9", "package": "openssl", "reason": "", "review_by": "2027-01-01"}, "no reason given"),
    ({"id": "CVE-2026-9", "package": "openssl", "reason": "x", "review_by": "soon"}, "not a YYYY-MM-DD date"),
])
def test_bad_or_expired_entries_fail_and_are_named(tmp_path, monkeypatch, entry, message):
    code, _, _, summary = _run(tmp_path, monkeypatch, "--mode", "enforce", "--allowlist", _allow(tmp_path, entry),
                               "--npm-audit", _write(tmp_path, "npm.json", {"vulnerabilities": {}}))
    assert code == 1
    assert "CVE-2026-9 (openssl)" in summary
    assert message in summary


def test_an_expired_entry_no_longer_accepts_its_finding(tmp_path, monkeypatch):
    allow = _allow(tmp_path, {"id": "CVE-2026-9", "package": "openssl", "reason": "x", "review_by": "2026-12-01"})
    _, _, _, summary = _run(tmp_path, monkeypatch, "--mode", "report", "--allowlist", allow,
                            "--trivy", _write(tmp_path, "trivy.json", TRIVY))
    assert "**blocking**" in summary


def test_no_findings_passes(tmp_path, monkeypatch):
    code, _, _, summary = _run(tmp_path, monkeypatch, "--mode", "enforce", "--allowlist", _allow(tmp_path),
                               "--npm-audit", _write(tmp_path, "npm.json", {"vulnerabilities": {}}),
                               "--trivy", _write(tmp_path, "trivy.json", {"ArtifactName": "x"}))
    assert code == 0
    assert "No known vulnerabilities found." in summary


@pytest.mark.parametrize("flag, content", [
    ("--pip-audit", ""),
    ("--pip-audit", "not json"),
    ("--npm-audit", {"error": {"code": "ENOTFOUND"}}),
    ("--trivy", {"Results": "nope"}),
])
def test_an_unreadable_report_fails_even_in_report_mode(tmp_path, monkeypatch, flag, content):
    code, _, err, _ = _run(tmp_path, monkeypatch, "--mode", "report", "--allowlist", _allow(tmp_path),
                           flag, _write(tmp_path, "report.json", content))
    assert code == 1
    assert err.startswith("FAIL:")


def test_a_missing_report_file_fails(tmp_path, monkeypatch):
    code, _, err, _ = _run(
        tmp_path, monkeypatch, "--allowlist", _allow(tmp_path), "--trivy", str(tmp_path / "absent.json"))
    assert code == 1
    assert "can't read" in err


def test_the_committed_allowlist_is_valid():
    entries = gate.load_allowlist(str(REPO / "security" / "allowlist.json"))
    assert all(e.id and e.reason and e.review_by for e in entries)
