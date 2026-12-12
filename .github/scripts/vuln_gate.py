#!/usr/bin/env python3
"""Vulnerability gate (vulnerability-scans): reads pip-audit, npm audit and
Trivy JSON reports, lists every finding in the job summary, and in `enforce`
mode fails on a high or critical finding that security/allowlist.json doesn't
accept, or on an allowlist entry whose review date has passed (or is more than
90 days out, or has no reason). `report` mode lists the same and always passes.

A report that can't be read always fails, in either mode: a scanner that hit a
network error must not pass as "nothing found".

pip-audit's PyPI/OSV advisories carry no severity, so its findings are shown
as "unrated" and gate like high ones; a package it couldn't audit (its
`skip_reason`) is "unaudited" and gates too, since unchecked isn't clean.

Stdlib only, so CI needs nothing installed to run it.

Usage:
  vuln_gate.py [--mode report|enforce] [--allowlist PATH] [--today YYYY-MM-DD]
               [--pip-audit FILE] [--npm-audit FILE] [--trivy FILE ...]
The mode defaults to $VULN_GATE_MODE, else report. The summary goes to stdout
and, when set, $GITHUB_STEP_SUMMARY.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys
from dataclasses import dataclass
from pathlib import Path

BLOCKING = {"critical", "high", "unrated", "unaudited"}
MAX_REVIEW_DAYS = 90
SEVERITY_ORDER = {"critical": 0, "high": 1, "unrated": 2, "unaudited": 2, "moderate": 3, "medium": 3, "low": 4, "unknown": 5, "info": 6}


class ReportError(Exception):
    """A scanner report that is missing, not JSON, or an error answer."""


@dataclass(frozen=True)
class Finding:
    tool: str
    package: str
    id: str
    severity: str
    fixed_in: str
    where: str

    @property
    def blocking(self) -> bool:
        return self.severity in BLOCKING


def _load(path: str, tool: str):
    try:
        text = Path(path).read_text(encoding="utf-8")
    except OSError as e:
        raise ReportError(f"{tool}: can't read {path} ({type(e).__name__})") from e
    if not text.strip():
        raise ReportError(f"{tool}: {path} is empty (did the scan run?)")
    try:
        return json.loads(text)
    except ValueError as e:
        raise ReportError(f"{tool}: {path} is not JSON") from e


def parse_pip_audit(data) -> list[Finding]:
    if not isinstance(data, dict) or not isinstance(data.get("dependencies"), list):
        raise ReportError("pip-audit: no dependency list in the report")
    out = []
    for dep in data["dependencies"]:
        if dep.get("skip_reason"):
            out.append(Finding("pip-audit", str(dep.get("name", "?")), "not audited", "unaudited", "n/a",
                               str(dep["skip_reason"])))
        for vuln in dep.get("vulns") or []:
            fixes = ", ".join(vuln.get("fix_versions") or []) or "none"
            out.append(Finding("pip-audit", str(dep.get("name", "?")), str(vuln.get("id", "?")), "unrated", fixes,
                               f"{dep.get('name')}=={dep.get('version')}"))
    return out


def _npm_advisory_id(via: dict) -> str:
    url = str(via.get("url") or "")
    tail = url.rstrip("/").rsplit("/", 1)[-1]
    if tail.startswith("GHSA-"):
        return tail
    return str(via.get("source", "?"))


def parse_npm_audit(data) -> list[Finding]:
    if not isinstance(data, dict):
        raise ReportError("npm audit: report is not an object")
    if "error" in data:
        raise ReportError("npm audit: the audit itself failed (see the step log)")
    vulns = data.get("vulnerabilities")
    if not isinstance(vulns, dict):
        raise ReportError("npm audit: no vulnerabilities object in the report")
    out = []
    for name, vuln in vulns.items():
        fix = vuln.get("fixAvailable")
        if isinstance(fix, dict):
            fixed_in = f"{fix.get('name')}@{fix.get('version')}" + (" (major)" if fix.get("isSemVerMajor") else "")
        else:
            fixed_in = "yes" if fix else "none"
        # String entries only point at another package's advisory; count each
        # advisory once, on the package it's filed against.
        for via in vuln.get("via") or []:
            if isinstance(via, dict):
                out.append(Finding("npm audit", name, _npm_advisory_id(via), str(via.get("severity", vuln.get("severity", "unknown"))).lower(),
                                   fixed_in, str(via.get("range", ""))))
    return out


def parse_trivy(data, label: str = "") -> list[Finding]:
    if not isinstance(data, dict):
        raise ReportError(f"trivy{label}: report is not an object")
    results = data.get("Results")
    if results is None:
        return []  # Trivy omits Results for an image with nothing to scan.
    if not isinstance(results, list):
        raise ReportError(f"trivy{label}: Results is not a list")
    image = str(data.get("ArtifactName", label))
    out = []
    for result in results:
        for vuln in result.get("Vulnerabilities") or []:
            out.append(Finding("trivy", str(vuln.get("PkgName", "?")), str(vuln.get("VulnerabilityID", "?")),
                               str(vuln.get("Severity", "unknown")).lower(), str(vuln.get("FixedVersion") or "none"),
                               f"{image} {result.get('Target', '')}".strip()))
    return out


@dataclass(frozen=True)
class Entry:
    id: str
    package: str
    reason: str
    review_by: dt.date | None


def load_allowlist(path: str) -> list[Entry]:
    data = _load(path, "allowlist")
    entries = data.get("entries") if isinstance(data, dict) else None
    if not isinstance(entries, list):
        raise ReportError("allowlist: expected {\"entries\": [...]}")
    out = []
    for raw in entries:
        if not isinstance(raw, dict):
            raise ReportError("allowlist: every entry must be an object")
        try:
            review_by = dt.date.fromisoformat(str(raw.get("review_by", "")))
        except ValueError:
            review_by = None
        out.append(Entry(str(raw.get("id", "")), str(raw.get("package", "")), str(raw.get("reason", "")).strip(), review_by))
    return out


def entry_problems(entries: list[Entry], today: dt.date) -> list[str]:
    problems = []
    for e in entries:
        name = f"{e.id} ({e.package or 'any package'})"
        if not e.id:
            problems.append("an allowlist entry has no id")
        if not e.reason:
            problems.append(f"{name}: no reason given")
        if e.review_by is None:
            problems.append(f"{name}: review_by is not a YYYY-MM-DD date")
        elif e.review_by < today:
            problems.append(f"{name}: review date {e.review_by} has passed; re-read it and renew or remove it")
        elif e.review_by > today + dt.timedelta(days=MAX_REVIEW_DAYS):
            problems.append(f"{name}: review date {e.review_by} is more than {MAX_REVIEW_DAYS} days out")
    return problems


def accepted_by(finding: Finding, entries: list[Entry], today: dt.date) -> Entry | None:
    for e in entries:
        if e.id == finding.id and e.package in ("", finding.package) and e.review_by is not None and e.review_by >= today:
            return e
    return None


def _cell(text: str) -> str:
    return text.replace("|", "\\|").replace("\n", " ")


def summarize(findings: list[Finding], entries: list[Entry], today: dt.date, mode: str, problems: list[str]) -> tuple[str, bool]:
    lines = [f"## Vulnerability scan ({mode} mode)", ""]
    failing = False
    if findings:
        lines += ["| Tool | Package | Advisory | Severity | Fixed in | Where | Status |", "|---|---|---|---|---|---|---|"]
        for f in sorted(findings, key=lambda f: (SEVERITY_ORDER.get(f.severity, 9), f.tool, f.package, f.id)):
            entry = accepted_by(f, entries, today)
            if entry:
                status = f"accepted until {entry.review_by}: {entry.reason}"
            elif f.blocking:
                status = "**blocking**"
                failing = True
            else:
                status = "listed"
            lines.append("| " + " | ".join(_cell(x) for x in (f.tool, f.package, f.id, f.severity, f.fixed_in, f.where, status)) + " |")
    else:
        lines.append("No known vulnerabilities found.")
    if problems:
        failing = True
        lines += ["", "### Allowlist entries to review", ""] + [f"- {p}" for p in problems]
    lines.append("")
    if failing and mode == "enforce":
        lines.append("Result: **failed**: fix or bump the blocking packages, or accept them in `security/allowlist.json` with a reason and a review date.")
    elif failing:
        lines.append("Result: report mode; the items above would fail in enforce mode.")
    else:
        lines.append("Result: passed.")
    return "\n".join(lines) + "\n", failing


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    # No argparse `choices`: it doesn't check a default, and the default comes
    # from $VULN_GATE_MODE, so the one check below covers both.
    parser.add_argument("--mode", default=os.environ.get("VULN_GATE_MODE", "report") or "report")
    parser.add_argument("--allowlist", default="security/allowlist.json")
    parser.add_argument("--today", type=dt.date.fromisoformat, default=None)
    parser.add_argument("--pip-audit", dest="pip_audit")
    parser.add_argument("--npm-audit", dest="npm_audit")
    parser.add_argument("--trivy", action="append", default=[])
    args = parser.parse_args(argv)
    if args.mode not in ("report", "enforce"):
        print(f"VULN_GATE_MODE must be report or enforce (got {args.mode!r})", file=sys.stderr)
        return 2
    today = args.today or dt.datetime.now(dt.timezone.utc).date()

    try:
        findings: list[Finding] = []
        if args.pip_audit:
            findings += parse_pip_audit(_load(args.pip_audit, "pip-audit"))
        if args.npm_audit:
            findings += parse_npm_audit(_load(args.npm_audit, "npm audit"))
        for path in args.trivy:
            findings += parse_trivy(_load(path, "trivy"), f" ({path})")
        entries = load_allowlist(args.allowlist)
    except ReportError as e:
        print(f"FAIL: {e}", file=sys.stderr)
        return 1
    if not (args.pip_audit or args.npm_audit or args.trivy):
        print("FAIL: no report given", file=sys.stderr)
        return 1

    text, failing = summarize(findings, entries, today, args.mode, entry_problems(entries, today))
    print(text)
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        with open(summary_path, "a", encoding="utf-8") as f:
            # A newline like print(), so a second gate run in the same job starts
            # its own block in the summary.
            f.write(text + "\n")
    return 1 if failing and args.mode == "enforce" else 0


if __name__ == "__main__":
    sys.exit(main())
