#!/usr/bin/env python3
"""Scan NIH RePORTER for funded work related to a named evidence gap (issue #35).

Each search starts from a gap listed in research-horizon-gaps.json. Results go to one ledger that keeps
when each project was first and last seen and what changed between scans. The ledger is a reading list:
a funded project is not evidence, nothing here is graded or promoted, and the application does not load it.
Award amounts and investigator names are deliberately left out.

Standard library only. Usage:
    python3 pipelines/evidence/research_horizon.py            # scan and update the ledger
    python3 pipelines/evidence/research_horizon.py --dry-run  # show the counts, write nothing
"""

from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
GAPS_PATH = HERE / "research-horizon-gaps.json"
LEDGER_PATH = ROOT / "artifacts" / "candidates" / "research-horizon" / "ledger.json"
SEARCH_URL = "https://api.reporter.nih.gov/v2/projects/search"
# Generic client string: no project or operator identity is sent.
USER_AGENT = "research-horizon-scan/1.0"
PAGE_SIZE = 100
ATTEMPTS = 3
# A broader search than this needs narrower terms, not a longer reading list.
MAX_PROJECTS_PER_GAP = 300
SECONDS_BETWEEN_REQUESTS = 1.1  # RePORTER asks for no more than one request per second.
LABEL = "Research horizon: emerging funded work. Not evidence, not reviewed, not graded."
# The fields whose changes are worth recording. Everything else is identity or bookkeeping.
TRACKED_FIELDS = ("title", "organization", "latest_fiscal_year", "start_date", "end_date", "active")


class ScanError(RuntimeError):
    """The request failed, the response changed shape, or a gap is not usable."""


def load_gaps(path: Path = GAPS_PATH) -> list[dict[str, str]]:
    gaps = json.loads(path.read_text(encoding="utf-8"))["gaps"]
    required = ("gap_id", "unresolved_question", "origin", "search_text")
    for gap in gaps:
        missing = [key for key in required if not str(gap.get(key, "")).strip()]
        if missing:
            raise ScanError(f"gap {gap.get('gap_id', '?')} is missing {', '.join(missing)}")
    if len({gap["gap_id"] for gap in gaps}) != len(gaps):
        raise ScanError("gap ids must be unique")
    return gaps


def post_search(body: dict[str, Any]) -> dict[str, Any]:
    request = urllib.request.Request(
        SEARCH_URL,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": USER_AGENT},
        method="POST",
    )
    # The public service is slow to answer at times, so a failed request is retried twice.
    for attempt in range(ATTEMPTS):
        try:
            with urllib.request.urlopen(request, timeout=90) as response:
                return json.loads(response.read())
        except urllib.error.HTTPError as error:
            raise ScanError(f"NIH RePORTER answered {error.code}") from error
        except (OSError, ValueError) as error:
            if attempt == ATTEMPTS - 1:
                raise ScanError(f"NIH RePORTER request failed: {error}") from error
            time.sleep(5 * (attempt + 1))
    raise AssertionError("unreachable")


def search_gap(gap: dict[str, str], search: Callable[[dict[str, Any]], dict[str, Any]], pause: float) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    while True:
        body = {
            "criteria": {
                "advanced_text_search": {
                    "operator": "advanced",
                    "search_field": "projecttitle,abstracttext",
                    "search_text": gap["search_text"],
                },
                "include_active_projects": True,
            },
            "include_fields": [
                "CoreProjectNum", "ProjectTitle", "Organization", "FiscalYear",
                "ProjectStartDate", "ProjectEndDate", "IsActive", "ProjectDetailUrl",
            ],
            "offset": len(rows),
            "limit": PAGE_SIZE,
            "sort_field": "fiscal_year",
            "sort_order": "desc",
        }
        payload = search(body)
        results = payload.get("results")
        total = (payload.get("meta") or {}).get("total")
        if not isinstance(results, list) or not isinstance(total, int):
            raise ScanError("NIH RePORTER response has no results list or total")
        if total > MAX_PROJECTS_PER_GAP:
            raise ScanError(f"{gap['gap_id']}: {total} matches is too broad; narrow its search_text")
        rows += results
        if len(rows) >= total or not results:
            return rows
        time.sleep(pause)


def day(value: Any) -> str | None:
    return value[:10] if isinstance(value, str) and len(value) >= 10 else None


def summarize_projects(rows: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """One record per core project. RePORTER returns a row for every award year and subproject."""
    projects: dict[str, dict[str, Any]] = {}
    for row in rows:
        core = row.get("core_project_num")
        title = " ".join(str(row.get("project_title") or "").split())
        year = row.get("fiscal_year")
        if not core or not title or not isinstance(year, int):
            continue
        current = projects.get(core)
        # The newest award year describes the project. Ties break on the title, so row order never matters.
        if current and (current["latest_fiscal_year"], current["title"]) >= (year, title):
            continue
        projects[core] = {
            "title": title,
            "organization": (row.get("organization") or {}).get("org_name"),
            "latest_fiscal_year": year,
            "start_date": day(row.get("project_start_date")),
            "end_date": day(row.get("project_end_date")),
            "active": bool(row.get("is_active")),
            "source_url": row.get("project_detail_url"),
        }
    return projects


def merge_scan(
    ledger: dict[str, Any], gap_id: str, found: dict[str, dict[str, Any]], scanned_at: str
) -> dict[str, int]:
    """Add one gap's results. Existing review notes and first-seen dates are never overwritten."""
    projects = ledger["projects"]
    counts = {"new": 0, "changed": 0, "unchanged": 0}
    for core, details in found.items():
        record = projects.get(core)
        if record is None:
            projects[core] = {
                **details,
                "gap_ids": [gap_id],
                "first_seen": scanned_at,
                "last_seen": scanned_at,
                "review_status": "not_reviewed",
                "changes": [],
            }
            counts["new"] += 1
            continue
        changed = {
            field: {"from": record.get(field), "to": details[field]}
            for field in TRACKED_FIELDS if record.get(field) != details[field]
        }
        if changed:
            record["changes"].append({"seen_at": scanned_at, "fields": changed})
        record.update(details)
        record["last_seen"] = scanned_at
        record["gap_ids"] = sorted({*record["gap_ids"], gap_id})
        counts["changed" if changed else "unchanged"] += 1
    return counts


def scan(
    ledger: dict[str, Any] | None,
    gaps: list[dict[str, str]],
    scanned_at: str,
    search: Callable[[dict[str, Any]], dict[str, Any]] = post_search,
    pause: float = SECONDS_BETWEEN_REQUESTS,
) -> dict[str, Any]:
    ledger = ledger or {"schema_version": "1", "label": LABEL, "source": SEARCH_URL, "scans": [], "projects": {}}
    for index, gap in enumerate(gaps):
        if index:
            time.sleep(pause)
        found = summarize_projects(search_gap(gap, search, pause))
        ledger["scans"].append({
            "scanned_at": scanned_at,
            "gap_id": gap["gap_id"],
            "search_text": gap["search_text"],
            "projects_found": len(found),
            **merge_scan(ledger, gap["gap_id"], found, scanned_at),
        })
    ledger["projects"] = dict(sorted(ledger["projects"].items()))
    return ledger


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--ledger", type=Path, default=LEDGER_PATH)
    parser.add_argument("--dry-run", action="store_true", help="show the counts without writing the ledger")
    args = parser.parse_args()
    try:
        existing = json.loads(args.ledger.read_text(encoding="utf-8")) if args.ledger.exists() else None
        scanned_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        gaps = load_gaps()
        ledger = scan(existing, gaps, scanned_at)
    except ScanError as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    for entry in ledger["scans"][-len(gaps):]:
        print(f"{entry['gap_id']}: {entry['projects_found']} projects "
              f"({entry['new']} new, {entry['changed']} changed, {entry['unchanged']} unchanged)")
    if not args.dry_run:
        args.ledger.parent.mkdir(parents=True, exist_ok=True)
        args.ledger.write_text(json.dumps(ledger, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"wrote {args.ledger}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
