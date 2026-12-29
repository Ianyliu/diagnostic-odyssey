# Evidence processing

Evidence processing is separate from statistical estimation.

Planned flow:

1. Add an allowlisted source to an ingestion manifest.
2. Extract candidate structured fields.
3. Require exact source locator and preserve unsupported fields as empty.
4. Human reviewer accepts/corrects/rejects the record.
5. Deterministic admissibility logic controls allowed use.
6. Only reviewed records may be surfaced as evidence-backed parameters or brief language.

An LLM may assist with step 2 or mismatch flagging later. It may not set final release/admissibility state or introduce quantitative estimates.

## Research horizon scan (issue #35)

`research_horizon.py` looks for NIH-funded projects related to an unresolved evidence gap. Every search starts from a gap
in `research-horizon-gaps.json`, which says what is unresolved and where in the product it surfaces.

```bash
python3 pipelines/evidence/research_horizon.py --dry-run   # counts only
python3 pipelines/evidence/research_horizon.py             # update the ledger
```

The ledger (`artifacts/candidates/research-horizon/ledger.json`) keeps one record per project with its RePORTER link, when
it was first and last seen, and what changed between scans.

- **It is a reading list, not evidence.** A funded project shows that work exists, not that something works.
- **Nothing is promoted automatically.** Every project starts as `not_reviewed`. A reviewer who finds a usable publication
  starts an evidence record by hand, through steps 2 to 6 above.
- **Award amounts and investigator names are left out**, so the list cannot become a funding score.
- **The application does not load it.**

**Status:** the offline tests pass, but no live scan has been run. `api.reporter.nih.gov` did not answer from the cluster
where this was written (connection timeouts on 2026-12-29), so the request format still needs one confirming run from
another network. NIH asks for at most one request per second, which the script respects.
