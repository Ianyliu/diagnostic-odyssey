# Analytical candidate review and release workflow

A Diagnostic Odyssey analytical result passes through four distinct states:

```text
raw public-use input
→ intermediate survey calculations
→ candidate analytical artifact
→ reviewed/released analytical artifact
```

The MEPS runner stops at **candidate analytical artifact**.

## Execution layers

Diagnostic Odyssey deliberately separates four different mechanisms:

1. **Ordinary CI** (`.github/workflows/ci.yml`) — runs on pushes/PRs and checks TypeScript correctness, build/lint/tests, and synthetic R scientific invariants. It does not touch real HC-256 microdata.
2. **Manual real-data candidate workflow** (`.github/workflows/meps-candidate.yml`) — runs only through `workflow_dispatch`, downloads the official public AHRQ HC-256 Stata file on an ephemeral GitHub-hosted runner, reruns synthetic checks, generates a preliminary candidate, validates it, and uploads only aggregate review files.
3. **Methods review** — a human/scientific assessment of cohort behavior, precision, denominators, plausibility, provenance, and interpretation.
4. **Release** — an explicit later promotion of only reviewed estimates to `reviewed_released`.

A green CI run or successful real-data workflow is therefore **not** a scientific release decision.

## GitHub Actions candidate generation

Workflow: **MEPS 2024 Long COVID Candidate**

The workflow checks out the exact `github.sha` selected by the manual dispatch, explicitly asserts `git rev-parse HEAD == GITHUB_SHA`, and records repository/ref, run ID, run attempt, SHA, and timestamp. The R runner repeats the commit-vs-`GITHUB_SHA` assertion before generating analytical output. It uses Node 22 and R 4.6.1, reruns TypeScript and synthetic R checks, then invokes the maintained HC-256 downloader and MEPS runner.

The workflow artifact contains only:

- `bundle.json`
- `diagnostics.json`
- `review-manifest.json`
- `hc256-source-metadata.json`
- `github-actions-run-manifest.json`
- `SHA256SUMS`

The review manifest also preserves SHA-256 values for `bundle.json` and `diagnostics.json`. The raw ZIP, `h256.dta`, person-level rows, and intermediate microdata are never uploaded. Raw files exist only ephemerally on the GitHub-hosted runner.

Workflow **candidate** artifacts are retained for 14 days and are named `meps-2024-long-covid-candidate-<run-id>`. This short-lived Actions copy is review transport only and is not the durable store for an approved artifact.

## Source-integrity gate

The current reviewed HC-256 bytes are pinned in `analysis/r/config/meps_hc256_source_integrity.json` using both the official ZIP SHA-256 and extracted Stata-file SHA-256. The downloader and runner fail on a mismatch. Expected hashes may be changed only after explicit review of an updated official AHRQ source; they must never be changed merely to make CI or a candidate run succeed. The first such review, for AHRQ HC-256 Update #1 (2026-11-23), is recorded in [the MEPS methods](methods/meps-2024-long-covid.md#source-revision-ahrq-hc-256-update-1-reviewed-2026-12-10).

## Candidate generation

The runner writes:

```text
artifacts/generated/meps-2024-long-covid-candidate/
  bundle.json
  diagnostics.json
  review-manifest.json
```

`bundle.json` uses `display_status="analytical_artifact"` but every generated numeric estimate uses `release_status="preliminary"`.

The runtime/export gate therefore cannot include these estimates in a released Planning Brief.

## Mandatory review

Before any estimate can be changed to `reviewed_released`, all checklist items must be explicitly reviewed:

1. **Methods review** — estimator matches the frozen variable/estimand map and survey design.
2. **Cohort review** — Long COVID round-resolution diagnostics are plausible; conflicts/missing histories are inspected.
3. **Weighted/unweighted N review** — every measure's analytical N and weighted denominator are plausible for its questionnaire universe.
4. **Interval review** — standard errors/CIs are finite, appropriately wide, and use the intended design.
5. **Denominator/universe review** — person, ESAQ, PSAQ, and EQDENY-specific denominators are accurately labeled.
6. **Plausibility review** — totals/means/proportions are compared with relevant AHRQ published distributions or other justified benchmarks.
7. **Provenance review** — source locator, dataset release, code commit, input checksum, weight, VARSTR/VARPSU, and method metadata are present.
8. **Interpretation review** — labels preserve gross-vs-attributable, national-vs-local, component-vs-total, screening-vs-diagnosis, and assumption-vs-effect boundaries.

A reviewer also confirms that no suppressed/unreliable value should be released.

## Durable reviewed-artifact storage

Actions retention is intentionally not relied upon for a reviewed release. Once a candidate has completed methods review and is explicitly approved, its **aggregate-only** reviewed package should be copied into:

`artifacts/reviewed/<artifact_version>/`

and committed to repository history together with:

- the reviewed `bundle.json`;
- reviewed `diagnostics.json`;
- completed review manifest;
- safe HC-256 source metadata;
- GitHub run provenance;
- `SHA256SUMS`.

A GitHub Release may additionally attach the same immutable aggregate package for convenient retrieval, but the version-controlled reviewed directory is the primary durable provenance record. Raw HC-256 ZIP/DTA files and respondent-level/intermediate data remain excluded.

The reviewed directory must not be created by the candidate workflow. Creating it is an explicit promotion action after human methods review.

## Promotion

Promotion is intentionally **not automated**. There is no script that silently changes `preliminary` to `reviewed_released`.

After review, a reviewer should:

1. copy the approved aggregate candidate into `artifacts/reviewed/<artifact_version>/`;
2. update only explicitly approved estimates to `reviewed_released`;
3. mark unavailable/suppressed estimates appropriately;
4. attach the completed review manifest;
5. rerun the TypeScript artifact validator;
6. rerun repository CI;
7. only then change runtime artifact selection to the reviewed version.

The completed review manifest is evidence of review, not a substitute for code review or statistical judgment.


## Completed reviewed promotion — MEPS 2024 Long COVID

The reviewed artifact at
`artifacts/reviewed/meps-2024-long-covid-candidate-20260923T020607Z/`
is an explicit release-state-only promotion of workflow run
`35808850878`, artifact ID `10728314484`, generated by analytical
commit `8952bb7446b7b0461e41f1794146ab5e612ebf40`.

Promotion convention for this reviewed package:

- all eight review-manifest checks use `status="approved"`;
- overall review-manifest `release_status="reviewed_released"`;
- `automatic_release=false`;
- all 21 analytical estimates use `release_status="reviewed_released"`;
- candidate and reviewed bundle SHA-256 identities are preserved separately;
- diagnostics, HC-256 source metadata, and GitHub Actions run provenance remain byte-identical to the approved candidate;
- no analytical recomputation occurred during promotion;
- runtime artifact selection was not changed by the promotion commit.

The promotion followed completed methods, cohort, weighted/unweighted N,
interval, denominator/universe, plausibility, provenance, interpretation,
and final promotion-gate review. No reviewer credentials are asserted.


## Separate local-context release path — HRSA + ACS

Local implementation context has an independent artifact family and does not alter the reviewed MEPS package.

```text
official HRSA/ACS source
→ validated source snapshot / label contract
→ preliminary local-context candidate
→ independent local-context review
→ reviewed_released local-context artifact
→ later runtime composition with the unchanged reviewed MEPS artifact
```

The manual workflow is `.github/workflows/local-context-candidate.yml` (**Local Context Candidate — WV HRSA + ACS**). It requires the repository Actions secret `CENSUS_API_KEY`, checks out the exact dispatched SHA, acquires the current HRSA Primary Care and Mental Health All-HPSAs CSVs plus the 2024 ACS 5-year Data Profile state query for West Virginia (FIPS 54), verifies source contracts, and uploads aggregate-only review files.

Candidate HRSA/ACS indicators use `release_status="preliminary"` and `context_type="contextual_indicator"`. They are not selected by the web runtime, do not populate Local Context, and cannot modify MEPS estimates or scenario arithmetic. Promotion remains an explicit later action after independent review.

### Evidence timing in the workspace and Brief

The workspace reads the measurement period, source release and retrieval date from the reviewed artifacts and their source manifests. The current approval manifests record an approval decision. The review date is unavailable. The Brief preserves source timing for the source references and artifact versions included in that export.

| Source | Freshness rule |
| --- | --- |
| AHRQ MEPS | The national survey year is a fixed vintage. A corrected source or a newer comparable survey and cohort requires a separately reviewed release before replacement. |
| Census ACS | The five-year estimate covers the full published period. A corrected profile or a newer compatible five-year profile requires a separately reviewed release before replacement. |
| HRSA HPSA | HRSA publishes daily snapshots. Treat a prior-UTC-day snapshot as stale for verifying current designations and retain it as dated context. The freshness assessment records its UTC date. The source resource modification date comes from HTTP Last-Modified. |

The workspace assesses the artifacts packaged with the app. Fixed vintage describes the measurement period. Check the upstream source for newer releases. Review cycles remain source-specific, and trend analysis requires comparable estimates over time.


### County candidate for the map preview (unreviewed)

`analysis/local_context/county_candidate.py` builds a separate, **unreviewed** county candidate for the `/map` preview. It copies, without computing or imputing anything:

- CDC PLACES county estimates (crude prevalence with the published 95% confidence limits) for a fixed measure list;
- when `CENSUS_API_KEY` is set, the four ACS Data Profile percentages already used statewide (the Census data API no longer serves keyless requests);
- generalized TIGERweb county boundaries, pre-projected to SVG path data, and first-order contiguity from the Census County Adjacency File.

```sh
python3 analysis/local_context/county_candidate.py --output artifacts/candidates/local-context-wv-county-places-candidate-<UTC stamp>
```

#### Obtaining CDC PLACES data

PLACES is public and needs no account or key. Dataset identifiers below were checked against the CDC open-data portal on 2026-12-10, when each was the **2025 release** (BRFSS 2023, with a few measures from BRFSS 2022). CDC replaces the contents of these identifiers at each annual release, so record the release named in the dataset title with anything you download.

| Geography | Dataset id | Portal page |
| --- | --- | --- |
| County (long format, used here) | `swc5-untb` | <https://data.cdc.gov/d/swc5-untb> |
| County (one row per county, one column per measure) | `i46a-9kgh` | <https://data.cdc.gov/d/i46a-9kgh> |
| Census tract | `cwsq-ngmh` | <https://data.cdc.gov/d/cwsq-ngmh> |
| Place (city or town) | `eav7-hnsx` | <https://data.cdc.gov/d/eav7-hnsx> |
| ZIP Code Tabulation Area | `qnzd-25i4` | <https://data.cdc.gov/d/qnzd-25i4> |

Three ways to get it, from least to most reproducible:

1. **Browser.** Open the portal page, filter (for example `StateAbbr` is `WV`), then **Export → CSV**. The PLACES home page, <https://www.cdc.gov/places/>, links the data dictionary and methodology.
2. **Query API.** Each dataset answers at `https://data.cdc.gov/resource/<id>.json` (or `.csv`). The repository's query for one state is:

   ```sh
   curl -G "https://data.cdc.gov/resource/swc5-untb.json" \
     --data-urlencode "\$where=stateabbr='WV' AND datavaluetypeid='CrdPrv'" \
     --data-urlencode "\$order=locationid,measureid,year" \
     --data-urlencode "\$limit=20000"
   ```

   `datavaluetypeid` is `CrdPrv` (crude prevalence) or `AgeAdjPrv` (age-adjusted). `locationid` is the five-digit county FIPS code. The default page size is 1,000 rows, so always set `$limit`; a state has 80 rows per county (40 measures, two value types). Unauthenticated requests are rate-limited; a free application token from the portal lifts the limit but is not required and must not be committed.
3. **The repository script** (the command below), which runs that query, adds boundaries and adjacency, and writes checksums and the retrieval time.

Fields used: `data_value`, `low_confidence_limit`, `high_confidence_limit` (percent, with the published 95% limits), `measureid`, `short_question_text`, `measure`, `category`, `datasource`, `year`, `locationname`, `locationid`. A suppressed value has an empty `data_value` and a footnote in `data_value_footnote`; the script stores it as `null`.

To change what the map shows, edit `PLACES_MEASURES` in the script; to change the state, extend `STATE_ABBREVIATIONS` (only West Virginia, FIPS 54, is configured). The 2025 release has no `ISOLATION` measure, so the script's entry for it is skipped; the nearest current measures are `LONELINESS` and `EMOTIONSPT`. They are different questions and were not substituted. A regenerated candidate has a new version, which must be bound explicitly in `apps/web/src/data/countyCandidate.ts`.

PLACES values are model-based small-area estimates (multilevel regression and poststratification over BRFSS), not direct county survey results. Neighbouring counties share model inputs, so some spatial clustering is produced by the model. PLACES has no Long COVID measure.

The output is written under `artifacts/candidates/` with `release_status: "candidate_unreviewed"` and a `SHA256SUMS` file. Generate the preview candidate from a commit that contains the exact generator and ACS configuration used for the run. The app binds to one exact candidate version in `apps/web/src/data/countyCandidate.ts` and requires a generator revision. The candidate is imported only by the lazily loaded map page, and tests check its exclusion from the reviewed loaders, the Planning Brief, the AI handoff and exports. County data follows the statewide review and promotion steps, with an additional review of how the map describes model-based PLACES estimates.

## Completed reviewed promotion — MEPS Typical Range Phase A

The reviewed artifact at
`artifacts/reviewed/meps-2024-long-covid-candidate-20260926T011343Z/`
is an explicit release-state-only promotion of workflow run
`36207596582`, artifact ID `10894637150`, generated by analytical
commit `7b56517442d75f6ac662e7f8db6bbd44cca3de33`.

This promotion performed **no numerical recomputation**. All 21 pre-existing
Estimate records are unchanged under the reviewed normalization that excludes
only `release_status`, `artifact_version`, and the newly reviewed
`distribution_summary` field.

The two reviewed survey-weighted Typical Ranges are:

- `meps24-gross-all-cause-spending-mean` (`TOTEXP24`): mean
  14237.696056344794 USD/person/year (95% CI
  10668.223034717283–17807.169077972307), median 3624, and Typical Range
  (25th–75th percentile) 1116–14840; unweighted n=380 and weighted
  denominator=6831165.1075489996 using `PERWT24F`, `VARSTR`, and `VARPSU`.
- `meps24-healthcare-paperwork-time-mean` (`EQPPAM53`): mean
  24.489576768149263 hours/person/year (95% CI
  12.761858181564543–36.217295354733984), median 3, and Typical Range
  (25th–75th percentile) 0–12; unweighted n=296 and weighted
  denominator=6814915.2541849995 using `ESAQWT24F`, `VARSTR`, and `VARPSU`.

These quartiles are survey-weighted point estimates. The interquartile range is
descriptive and is **not** a confidence interval; Phase A does not report
separate sampling-confidence intervals around the quantile cutpoints. The
520-hour `EQPPAM53` top code is far above p75=12, so it does not determine
the reported IQR, but it remains a documented limitation for the upper tail and
mean.

The Phase A runtime activation follow-up selects
`meps-2024-long-covid-candidate-20260926T011343Z` without rewriting the
historical reviewed West Virginia artifact. That artifact continues to declare
its original September 23 national-MEPS binding. Runtime compatibility is
instead fail-closed through an explicit allowlist containing only the original
September 23 artifact and the September 26 artifact. The September 26 version is
admitted because the reviewed promotion proved 21-estimate no-drift after
excluding release/version/distribution fields, with only additive reviewed
DistributionSummary content on the two approved parent means. Unknown or future
MEPS versions are not implicitly compatible. Future local-context candidates
are stamped with the September 26 national artifact version.

Phase 2 Pilot calibration remains unsupported: no current reviewed MEPS
distribution exactly matches a Pilot assumption in construct,
population/denominator, and unit. These reviewed ranges remain descriptive
national burden evidence and must not be represented as causal or attributable
burden, preventable spending, savings, or local/state burden.

## Separate reviewed promotion — exact-U09-linked service-use evidence

Issue #64 introduces a third, separate reviewed artifact family for the exact-U09-linked service-use candidates. It does not alter the ordinary national burden `ArtifactBundle` or the local-context artifact.

The reviewed package is:

`artifacts/reviewed/meps-2024-linked-condition-service-use-reviewed-20260929-v1/`

It is a governance-only promotion of schema-v2 workflow run `36609436930`, artifact ID `11053325408`, digest `sha256:48aadea0db4e1c0bb6a2191286f0481dd256279f5ee020037aa15d2a2909296a`, generated at analytical SHA `2a0309d1d29e623aac0d285fe49cf99717a3c777`.

Promotion performs no numerical recomputation. Exact candidate numerics, precision states, support diagnostics, Issue #20 reconciliation, source checksums, and historical candidate `product_release_eligible=false` are preserved and regression-tested.

Product policy `linked_condition_product_policy_v1` separately records Candidate A as `admitted_secondary_descriptive`, B and Office as `reviewed_not_product_admitted`, Outpatient/Emergency as `suppressed_precision`, and Inpatient as `suppressed_unsupported_zero`.

Both the reviewed manifest and product policy remain `runtime_selected=false`. Candidate A is not converted to a generic `Estimate`, is not added to `burden_domains`, and is not eligible for generic burden/Brief export logic. Active runtime loading and the proposed secondary `/burden/medical` presentation require a separately reviewed PR 2.

### Specialized runtime selection — linked-condition secondary evidence

The immutable reviewed package above continues to record
`runtime_selected=false` in both `review-manifest.json` and
`product-policy.json`. Those fields describe the PR-1 promotion event and are
not rewritten by runtime activation.

Active selection for the specialized product path is instead represented by the
checked-in, version-pinned loader at
`apps/web/src/data/reviewedLinkedConditionArtifact.ts`. That loader selects
only:

- reviewed artifact `meps-2024-linked-condition-service-use-reviewed-20260929-v1`;
- product policy `linked_condition_product_policy_v1`;
- Candidate A (`u09_linked_service_use_person_share`) when its reviewed
  precision/reporting/product-policy state remains exactly authorized.

The loader directly imports the known reviewed-package files and invokes
`assertValidReviewedLinkedConditionPackage(...)` before constructing a
purpose-built secondary-evidence view model. It does not use the preserved
historical `candidate-manifest.json` as a reviewed-package file index and does
not fall back to another estimate when validation fails.

Only Candidate A is rendered, as secondary documentation-linked evidence below
the ordinary all-cause content on `/burden/medical`. Candidate B and Office
remain non-admitted; Outpatient and Emergency remain precision-suppressed; and
Inpatient remains unsupported-zero suppressed. Candidate A remains outside the
ordinary national `ArtifactBundle`, `burden_domains`, generic
`Estimate[]` / `canExportEstimate` flow, Planning Brief, Overview,
DecisionStateRail counts, Pilot/scenario inputs, and intervention Evidence
workflow.
