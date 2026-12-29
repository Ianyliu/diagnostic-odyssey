"""Offline tests: a stub answers every search, so nothing contacts NIH RePORTER."""

import copy
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import research_horizon as horizon  # noqa: E402

GAP = {"gap_id": "gap-a", "unresolved_question": "q", "origin": "o", "search_text": "t"}
FIRST, SECOND = "2026-01-01T00:00:00Z", "2026-02-01T00:00:00Z"


def row(core="R01AA000001", title="Navigation  trial", year=2025, **extra):
    return {
        "core_project_num": core, "project_title": title, "fiscal_year": year,
        "organization": {"org_name": "Example University"},
        "project_start_date": "2024-07-01T00:00:00", "project_end_date": "2028-06-30T00:00:00",
        "is_active": True, "project_detail_url": "https://reporter.nih.gov/project-details/1",
        "award_amount": 500000, "contact_pi_name": "SOMEONE, NAMED", **extra,
    }


def answering(rows):
    def search(body):
        return {"meta": {"total": len(rows)}, "results": rows[body["offset"]:body["offset"] + body["limit"]]}
    return search


def run(ledger, rows, at, gaps=(GAP,)):
    return horizon.scan(copy.deepcopy(ledger), list(gaps), at, answering(rows), pause=0)


class ResearchHorizonTest(unittest.TestCase):
    def test_award_years_collapse_into_one_project(self):
        rows = [row(year=2023, title="Old title"), row(year=2025), row(core=None), row(core="K01BB000002")]
        for ordering in (rows, rows[::-1]):
            projects = run(None, ordering, FIRST)["projects"]
            self.assertEqual(list(projects), ["K01BB000002", "R01AA000001"])
            self.assertEqual(projects["R01AA000001"]["title"], "Navigation trial")
            self.assertEqual(projects["R01AA000001"]["latest_fiscal_year"], 2025)

    def test_every_page_is_read(self):
        rows = [row(core=f"R01AA{index:06d}") for index in range(250)]
        self.assertEqual(len(run(None, rows, FIRST)["projects"]), 250)

    def test_repeat_scan_adds_nothing_but_a_later_sighting(self):
        ledger = run(run(None, [row()], FIRST), [row()], SECOND)
        record = ledger["projects"]["R01AA000001"]
        self.assertEqual((record["first_seen"], record["last_seen"]), (FIRST, SECOND))
        self.assertEqual(record["changes"], [])
        self.assertEqual(ledger["scans"][-1]["unchanged"], 1)

    def test_changes_are_recorded_and_review_notes_survive(self):
        ledger = run(None, [row()], FIRST)
        ledger["projects"]["R01AA000001"]["review_status"] = "queued_for_evidence_review"
        ledger = run(ledger, [row(is_active=False)], SECOND)
        record = ledger["projects"]["R01AA000001"]
        self.assertEqual(record["changes"], [{"seen_at": SECOND, "fields": {"active": {"from": True, "to": False}}}])
        self.assertEqual(record["review_status"], "queued_for_evidence_review")

    def test_a_project_no_longer_returned_is_kept(self):
        ledger = run(run(None, [row()], FIRST), [], SECOND)
        self.assertEqual(ledger["projects"]["R01AA000001"]["last_seen"], FIRST)

    def test_one_project_can_serve_two_gaps(self):
        ledger = run(None, [row()], FIRST, gaps=(GAP, {**GAP, "gap_id": "gap-b"}))
        self.assertEqual(ledger["projects"]["R01AA000001"]["gap_ids"], ["gap-a", "gap-b"])

    def test_no_amounts_or_names_and_nothing_is_promoted(self):
        ledger = run(None, [row()], FIRST)
        stored = json.dumps(ledger)
        for absent in ("500000", "SOMEONE", "award", "score", "grade_"):
            self.assertNotIn(absent, stored)
        self.assertIn("Not evidence", ledger["label"])
        self.assertEqual(ledger["projects"]["R01AA000001"]["review_status"], "not_reviewed")

    def test_unusable_input_stops_the_scan(self):
        with self.assertRaisesRegex(horizon.ScanError, "too broad"):
            horizon.scan(None, [GAP], FIRST, lambda body: {"meta": {"total": 9999}, "results": []}, pause=0)
        with self.assertRaisesRegex(horizon.ScanError, "no results list"):
            horizon.scan(None, [GAP], FIRST, lambda body: {"message": "changed"}, pause=0)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "gaps.json"
            path.write_text(json.dumps({"gaps": [{**GAP, "origin": " "}]}), encoding="utf-8")
            with self.assertRaisesRegex(horizon.ScanError, "missing origin"):
                horizon.load_gaps(path)

    def test_the_shipped_gaps_are_usable(self):
        self.assertGreaterEqual(len(horizon.load_gaps()), 1)


if __name__ == "__main__":
    unittest.main()
