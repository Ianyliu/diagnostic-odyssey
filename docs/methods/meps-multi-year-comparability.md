# MEPS Long COVID multi-year comparability review

Issue #33 asks for a comparable multi-year series before any trend chart or time slider. This document covers the first two checklist items: finding candidate years with a comparable Long COVID definition, coding, survey design, universe and estimand, and recording each comparability break in a harmonization matrix.

## Scope and status

- **Research and documentation only.** Nothing here is an estimate. No microdata were downloaded, no analysis code was written, and no artifact or UI changed.
- **No trend line yet.** A trend chart or time control may show a year only after a reviewed annual artifact exists for it, built under the rules below and judged comparable in this document. Until then the product shows the 2024 release alone.
- **Reference year.** The released 2024 analysis is the reference. Its rules are in [MEPS 2024 Long COVID methods](meps-2024-long-covid.md) and `analysis/r/config/meps_2024_variable_map.json`, and its 21 estimates are in `artifacts/reviewed/meps-2024-long-covid-candidate-20260926T011343Z/bundle.json`. In short: adults 18–64 by `AGE31X`, operational current Long COVID at the Round 3/1 interview (`COVIDEVER31` → `LCEVER31` → `COVSYMNOW31 = 1`, read with the questionnaire's routing), person weight `PERWT24F`, ESAQ weight `ESAQWT24F`, PSAQ weight `SAQWT24F`, and Taylor-series variance with `VARSTR`/`VARPSU`.
- **Sources.** Every finding below comes from official AHRQ MEPS pages read on 2026-12-11 (listed under [Sources read](#sources-read)). Quotations are short phrases. If a page could not be read, or did not cover a point, the cell says **unverified**.

## Year-by-year source inventory

| Year | File (release) | Panels and rounds in the file | Long COVID items | ESAQ (time, prior approval) | K6 / PHQ-2 | Design |
| --- | --- | --- | --- | --- | --- | --- |
| 2021 | HC-233 | Panels 23–26 (rr 31 = P23 R7, P24 R5, P25 R3, P26 R1) | **None.** The codebook has no `COV*` or `LCEVER*` names. COVID content is limited to delayed-care items (`CVDLAYCA31`…) and vaccination items (`CVVACCINE42/53`, `BOOSTERSHOT53`). | None | `K6SUM42`, `PHQ242` present (SAQ fielded P23 R8, P24 R6, P25 R4, P26 R2) | Not reviewed further: no Long COVID cohort is possible |
| 2022 | HC-243 | Panel 24 R7 (2022 part) to R9; Panel 26 R3 (2022 part) to R5; Panel 27 R1, R2 and the 2022 part of R3 | **Round 5/3 only:** `COVIDEVER53`, `LCEVER53`, `COVSYMNOW53`, `COVREDABIL53`, `COVID12MO53`, `COVMNTHX53`, `COVYRDX53`, all listed as "Added" for 2022. Asked in "Panel 24 Round 9, Panel 26 Round 5, and Panel 27 Round 3". No suffix-31 versions. | None (no `EQ*`/`ESAQ*` names in the codebook) | `K6SUM42`, `PHQ242`, `SAQWT22F`, `SAQELIG` present (Preventive SAQ fielded P24 R8, P26 R4, P27 R2) | `PERWT22F`; `VARSTR` 2001–2117; `VARPSU` 1–8; three panels composited |
| 2023 | HC-251 (August 2025) | Panel 27 R3 (2023 part) to R5; Panel 28 R1, R2 and the 2023 part of R3 | **Round 3/1 and 5/3:** `COVIDEVER31/53`, `LCEVER31/53`, `COVSYMNOW31/53`, `COVREDABIL31/53`, `COVID12MO31/53`, `COVMNTHX31/53`, `COVYRDX31/53`. The suffix-31 items are listed as "Added" for 2023. Asked in "Panel 27 Rounds 3 and 5 and Panel 28 Rounds 1 and 3". | None (no `EQ*`/`ESAQ*` names in the codebook) | `K6SUM42`, `PHQ242`, `SAQWT23F`, `SAQELIG` present (SAQ fielded P27 R4, P28 R2, for the first time as a multimode questionnaire with web added) | `PERWT23F`; 105 strata numbered 2001–2117; `VARPSU` 1–6; two panels composited 0.40 / 0.60 |
| 2024 (reference) | HC-256 (August 2026; Update 1 November 2026) | Panel 28 R3 (2024 part) to R5; Panel 29 R1, R2 and the 2024 part of R3 | Same names and rounds as 2023 ("Panel 28 Rounds 3 and 5 and Panel 29 Rounds 1 and 3"). No COVID variable is listed as added or deleted for 2024. | **New in 2024.** All `EQ*`, `ESAQ*` and `PESAQWT24F` variables are listed as "Added". AHRQ calls the ESAQ "a one-time multi-mode supplement" fielded in P28 R5 and P29 R3. | `K6SUM42`, `PHQ242`, `SAQWT24F` (Preventive SAQ fielded P28 R4, P29 R2) | `PERWT24F`; 105 strata numbered 2001–2117; "up to seven" PSUs per stratum |
| 2025 | Not released | — | Unknown | The questionnaire listing names no 2025 supplements | Unknown | — |

Notes on the inventory:

- **Pooled variance file.** HC-036, "1996-2024 Pooled Linkage File for Common Variance Structure", was released in August 2026 and links to every person-level file through 2024. Its page also names "FY 1996-2023" as the source files in one sentence, so the page is internally inconsistent about its coverage.
- **Pandemic data quality.** HC-243 asks analysts to take care with estimates from 2020–2022. HC-251 says analysts "should continue to exercise caution", especially for 2020 through 2022. HC-256 says pandemic effects "have been recovering since 2023" and that the related bias concerns no longer apply to the 2024 file.
- **Other documented breaks** fall before 2023 and do not affect a 2023–2024 comparison. They are the 2016 NHIS sample redesign, the spring 2018 CAPI instrument redesign, the 2017 prescribed-medicine price-imputation change, and the 2021 changes to prescribed-medicine outlier and flat-fee rules. Industry and occupation codes change from 2023, but no released estimate uses them.

## Harmonization matrix

Each cell compares that year with the 2024 reference. Values:

- **comparable**: same item, coding, universe, weight family and estimand.
- **comparable with stated change**: reproducible, but a named change must be carried in the artifact and its label.
- **break**: the 2024 estimand cannot be reproduced.
- **unavailable**: the item or file does not exist.
- **unverified**: the official pages read did not settle the question.

Every outcome row inherits the cohort row. "n" labels point to [Notes to the matrix](#notes-to-the-matrix).

| Measure family (released 2024 estimate IDs) | 2021 (HC-233) | 2022 (HC-243) | 2023 (HC-251) | 2025 |
| --- | --- | --- | --- | --- |
| Cohort rule: Round 3/1 operational current Long COVID, adults 18–64 (shared by all 21) | unavailable (n1) | break (n2) | comparable with stated change (n3) | unavailable (n10) |
| Survey design and weights (shared by all 21) | unavailable (n1) | comparable with stated change (n11) | comparable with stated change (n11) | unavailable (n10) |
| Represented population (`meps24-current-long-covid-population`) | unavailable (n1) | break (n2) | comparable with stated change (n4) | unavailable (n10) |
| Gross all-cause spending, total and mean (`meps24-gross-all-cause-spending-total`, `-mean`; `TOTEXPyy`) | unavailable (n1) | break (n2) | comparable with stated change (n5) | unavailable (n10) |
| Out-of-pocket spending, total and mean (`meps24-out-of-pocket-spending-total`, `-mean`; `TOTSLFyy`) | unavailable (n1) | break (n2) | comparable with stated change (n5) | unavailable (n10) |
| Utilization, mean and any-use for office-based, outpatient, emergency room and inpatient (`meps24-office-based-provider-visits-mean`, `-any`; `meps24-outpatient-provider-visits-mean`, `-any`; `meps24-emergency-room-visits-mean`, `-any`; `meps24-hospital-discharges-mean`, `-any`) | unavailable (n1) | break (n2) | comparable (n6) | unavailable (n10) |
| Own medical visit time (`meps24-own-medical-visit-time-mean`; `EQMVAM53`) | unavailable (n7) | unavailable (n7) | unavailable (n7) | unavailable (n7, n10) |
| Medical bills and insurance time (`meps24-medical-bills-insurance-time-mean`; `EQMBAM53`) | unavailable (n7) | unavailable (n7) | unavailable (n7) | unavailable (n7, n10) |
| Health-care paperwork time (`meps24-healthcare-paperwork-time-mean`; `EQPPAM53`) | unavailable (n7) | unavailable (n7) | unavailable (n7) | unavailable (n7, n10) |
| Prior approval denied or delayed (`meps24-prior-approval-denied-delayed`; `EQDENY53`) | unavailable (n7) | unavailable (n7) | unavailable (n7) | unavailable (n7, n10) |
| K6 score and serious distress (`meps24-k6-score-mean`, `meps24-k6-serious-distress`; `K6SUM42`) | unavailable (n1) | break (n2, n9) | unverified (n8) | unavailable (n10) |
| PHQ-2 score and screen-positive (`meps24-phq2-score-mean`, `meps24-phq2-screen-positive`; `PHQ242`) | unavailable (n1) | break (n2, n9) | unverified (n8) | unavailable (n10) |

Cell counts (12 rows × 4 years = 48): comparable 1, comparable with stated change 6, break 7, unavailable 32, **unverified 2**.

### Notes to the matrix

- **n1. 2021 has no Long COVID items.** The HC-233 codebook has no variable starting with `COV` or `LCEVER`. Its COVID content is delayed-care and vaccination items only. The outcome variables exist, but no 2021 cohort can be formed, so no released estimate can be reproduced.
- **n2. 2022 cannot reproduce the Round 3/1 anchor.**
  - **Items.** The 2022 Long COVID items exist only with suffix 53. The `COVIDEVER31` codebook page for HC-243 returned no variable, and the codebook index lists only the 53 versions. The items were first added in 2022.
  - **When the items were asked.** They were asked once, in the end-of-panel or cross-year round of each of three panels (Panel 24 Round 9, Panel 26 Round 5, Panel 27 Round 3). Panel 24 had been extended to nine rounds.
  - **Why this is a break.** A 2022 cohort would measure status at a different point in time, from a different mix of panels, with no earlier round to supply a remembered Yes. The 2024 methods already rejected a suffix-53 rule as the primary estimand.
  - **Wording.** The 2022 question wording is unverified. The Fall 2022 PE questionnaire page has no COVID items, and the section that carried them in 2022 was not found.
  - **Data quality.** 2022 also falls within AHRQ's 2020–2022 caution for pandemic-era data quality.
  - **What could be done instead.** A separately defined 2022 estimate is possible but belongs to a different series (see open question 9).
- **n3. The 2023 cohort can be reproduced, with four stated changes.**
  - **What matches 2024.** HC-251 has `COVIDEVER31`, `LCEVER31`, `COVSYMNOW31` and `AGE31X`. It documents the same rounds, the same rule that "'Yes' responses from previous rounds were preserved", and the same practice of coding children's answers as Inapplicable (-1) for confidentiality. The Fall 2023 and Fall 2024 PE questionnaire pages word PE350, PE362, PE364 and PE366 the same way, including the "3 months or longer" Long COVID wording and the same interviewer probe for PE350. The 2023 codebook labels for these items match the 2024 labels.
  - **(a) Code set.** In 2023, `COVSYMNOW31` includes code -7 (Refused). The reviewed 2024 code set is {-8, -1, 1, 2}, so the current fail-closed contract would correctly stop on 2023 data. A reviewed 2023 code set is needed; the proposal is to treat -7 like -8 as unresolved. The 2023 `COVIDEVER31` and `LCEVER31` code sets match 2024 ({-8, -7, -1, 1, 2}).
  - **(b) Which round supplies the earlier Yes.** In 2023 the continuing panel is Panel 27, and its Round 3 was its first Long COVID question. Nothing earlier could carry a preserved Yes into the Round 3/1 measurement. In 2024 the continuing panel is Panel 28, and its Round 3 follows a Round 1 ask whose Yes answers are preserved. So the continuing panel's history is gathered differently in the two years.
  - **(c) Questionnaire version.** The Fall 2023 PE page is the version used for rounds where only newly added people are asked: its BOX_65 routes only them and it has no BOX_67. The Spring 2023 questionnaire that governed the Round 3/1 interviews was not found. The routing is therefore taken from the HC-251 documentation (section 2.5.5), not from the questionnaire itself.
  - **(d) Shared interview.** Panel 27 Round 3 is the 2022 file's suffix-53 interview and the 2023 file's suffix-31 interview.
- **n4. Represented population, 2023.** This row inherits n3. HC-256 notes updated population controls with "a noticeable effect on estimated totals" from the 2021 files onward. Whether 2023 and 2024 use the same control vintage is an open data check, so the year-to-year difference in weighted totals carries that caveat.
- **n5. Spending, 2023.**
  - **Variables.** `TOTEXP23` ("TOTAL HEALTH CARE EXP 23") and `TOTSLF23` ("TOTAL AMT PAID BY SELF/FAMILY 23") exist. Both are calendar-year totals built across the same round pattern as 2024.
  - **Methods.** The expenditure sections of HC-251 and HC-256 list no 2023 or 2024 method change. The prescribed-medicine and flat-fee changes they mention date from 2017 and 2021.
  - **The stated change is the price year.** Released values are nominal dollars of their own year. Converting to constant dollars changes the estimand, so it must be explicit and labeled.
  - **Price-index guidance.** AHRQ's price-index page recommends the GDP price index for trends in total expenditures and the CPI (all items, all urban consumers) for trends in out-of-pocket expenditures. When pooling years, it recommends PCE-Health or the CMS Personal Health Care index for totals and the medical-care CPI for out-of-pocket amounts.
- **n6. Utilization, 2023.** `OBTOTV23`, `OPTOTV23`, `ERTOT23` and `IPDIS23` exist. HC-251 and HC-256 both say telehealth events are reclassified "as either office-based or outpatient". No change affecting these counts was found. The row still inherits the cohort changes in n3.
- **n7. The ESAQ exists only in 2024.**
  - **2024.** HC-256 section 2.5.13 lists every `EQ*` and `ESAQ*` variable, including `EQMVAM53`, `EQMBAM53`, `EQPPAM53`, `EQDENY53`, `ESAQWT24F` and `PESAQWT24F`, under "Added", explaining that variables changed "because of changes in the questions asked in 2024". AHRQ describes the ESAQ as "a one-time multi-mode supplement" administered on the web and on paper.
  - **Other years.** The HC-251 and HC-243 codebooks contain no `EQ*` or `ESAQ*` names. AHRQ's questionnaire listing shows the ESAQ only for 2024 and lists no 2025 supplements.
  - **Consequence.** The four ESAQ estimates cannot form a series with any year now available.
- **n8. K6 and PHQ-2, 2023: unverified.**
  - **What matches.** `K6SUM42`, `PHQ242`, `SAQWT23F` and `SAQELIG` exist with the same item names (`ADNERV42` to `ADWRTH42`; `ADINTR42` and `ADDPRS42`) and the same universe (adults "AGE42X >= 18").
  - **What changed.** The 2023 instrument is the SAQ, fielded in P27 R4 and P28 R2 and administered "for the first time" as multimode with web added. The 2024 instrument is the Preventive SAQ (PSAQ), fielded in P28 R4 and P29 R2. AHRQ alternated the SAQ (odd years) and the PSAQ (even years), and says "Starting with 2024, only one version of PSAQ was administered."
  - **What is unverified.** HC-256 does not state the 2024 PSAQ mode in the sections read. It is therefore unverified whether 2023 and 2024 share a mode and an instrument context for these screens. A mode or context change could shift score distributions.
- **n9. K6 and PHQ-2, 2022.** These rows inherit the cohort break in n2. The 2022 questionnaire was also the Preventive SAQ for a three-panel sample, and HC-243 describes it as paper-only.
- **n10. 2025 has not been released.** AHRQ's file search for data year 2025 returned "No data meet search criteria". The consolidated-file listing ends at HC-256 (2024), and the questionnaire listing ends at 2024. Recent consolidated files were released in August two years after the data year (HC-251 in August 2025, HC-256 in August 2026). Whether 2025 keeps the Round 3/1 Long COVID items is unknown.
- **n11. Design.**
  - **Strata and PSUs.** From 2019 there are 105 variance strata numbered 2001–2117. 2021–2022 had "up to eight" PSUs per stratum (`VARPSU` 1–8 in HC-243). 2023 onward has "up to seven" (`VARPSU` 1–6 in HC-251).
  - **Pooling.** HC-256 section 3.11.1 says pooling 2019-or-later years with earlier years needs HC-036, and that analysts "can no longer" routinely pool with the file's own variance variables. Whether 2023 and 2024 can be combined with their own `VARSTR`/`VARPSU` is therefore not clearly stated. HC-036 (1996–2024) gives a common structure.
  - **Overlapping panels.** Panel 28 contributes to both the 2023 and the 2024 Round 3/1 cohorts (Round 1 and Round 3), so adjacent-year estimates are correlated. HC-256 does not address testing differences between years with overlapping panels.
  - **Weights.** Weights are year-specific (`PERWT23F`, `SAQWT23F`), and the panel compositing factors differ by year.

## Recommended first comparable series

**2023 and 2024, Round 3/1 anchor, person-weight measures only:**

- represented population (1 estimate);
- gross and out-of-pocket spending (4 estimates);
- utilization (8 estimates).

These 13 estimates can be rebuilt for 2023 with the same items, routing, age anchor, weight family and estimators. They must carry the stated changes in n3 (the -7 code, the continuing-panel history, the shared Panel 27 interview), n4 (population controls), n5 (price year) and n11 (correlated years). They become a series only once a 2023 artifact is built, independently reviewed and released through the [analytical release workflow](../analytical-release-workflow.md), exactly as 2024 was.

**Not in the first series:**

- **The ESAQ time and prior-approval estimates (4)** exist only in 2024 (n7). They stay single-year.
- **K6 and PHQ-2 (4)** wait until the 2024 PSAQ mode and the effect of moving from the SAQ to the PSAQ are checked (n8).
- **Anything from 2022** is a break (n2). No 2022 value may share a line, axis segment or slider position with the Round 3/1 series.
- **2021** has no Long COVID items.

**Two years are not a trend.** Even when 2023 is reviewed, the honest display is two separate annual points, each with its interval, plus an explicitly labeled year-to-year difference whose variance accounts for the shared panel. A time slider or trend line needs at least a third comparable reviewed year (2025, if AHRQ keeps the items). This threshold is an owner decision (open question 1).

A cleaner sensitivity series uses only each year's new panel at Round 1: Panel 28 in 2023 and Panel 29 in 2024. In both years the Long COVID question is then asked for the first time in the same kind of round. This removes the history difference in n3(b) at the cost of roughly half the sample.

## TemporalSeries contract (prose sketch, no code)

A `TemporalSeries` is a reviewed collection of annual points for one measure under one estimand. The contract would require:

- **Series identity.** A stable measure ID without the year prefix (for example, current Long COVID represented population) and a written estimand: cohort rule, age anchor, temporal anchor, universe, weight family, unit and price-year policy. The estimand text is the same for every point. Anything that differs is a stated change, not a silent edit.
- **Per-year provenance.** Each point records:
  - data year and AHRQ file ID (for example, HC-251);
  - the pinned source checksums and source-revision note;
  - the reviewed artifact path and release status, which must be reviewed and released;
  - the cohort-rule and code-set versions applied;
  - the weight and design variables;
  - the variance method and the full-design degrees of freedom;
  - the point estimate, standard error, interval, unweighted N and weighted denominator;
  - the unit, with the price year (nominal) or the index and base year (constant).
- **Compatibility notes.** Each point carries its judgment against the series reference year (comparable, comparable with stated change, or break), the matrix note that justifies it, and the plain-language change notes the UI must show next to that year.
- **Segments.** Points are grouped into comparability segments. A break always starts a new segment. A renderer may connect points only within one segment and must never draw a continuous line, interpolate or animate across a segment boundary. A point judged a break against the reference never joins the reference segment.
- **Differences.** A year-to-year difference may be shown only within a segment. Its record states the covariance treatment (for example, a common variance structure from HC-036 and linking of the overlapping panel). If that cannot be done, no difference is shown.
- **Eligibility for a trend display.** A segment needs a minimum number of reviewed points before a trend chart or time control is offered. The proposal is three; the owner decides. Below that, years appear as separate labeled points.
- **Prohibited interpretations.** The series carries forward every prohibited interpretation from the per-year artifacts (not attributable spending, not causal, not a diagnosis, not scalable to a state or locality). It adds two of its own: a change between years is not evidence of a policy effect, and different years' cohorts are different people.
- **Fail-closed.** Points with unknown comparability (any unverified cell) are not plotted.

## Open questions

These need the owner, a data check or a methods review.

1. **Owner: when to show time.** Should a two-year, 2023 versus 2024 comparison be released as two points plus a difference, or should nothing temporal appear until a third comparable year exists? What is the minimum number of points for a time control?
2. **Data check: interview timing.** Confirm from the HC-251 interview-date or reference-period fields that both Round 3/1 interviews (Panel 27 Round 3 and Panel 28 Round 1) took place in 2023, as the 2024 review established for 2024.
3. **Methods: the -7 code.** Approve a reviewed 2023 code set for `COVSYMNOW31` that includes -7, treated as unresolved like -8. Record the observed 2023 counts in diagnostics.
4. **Methods: continuing-panel history.** Is the history difference in n3(b) acceptable as a stated change, or should the primary series be the new-panel Round 1 sensitivity? Should both be reported?
5. **Methods: variance for differences.** Use HC-036's common structure, or the within-year `VARSTR`/`VARPSU`, for 2023 and 2024? How should the correlation from the shared Panel 28 be handled in a difference? HC-256 does not answer this directly.
6. **Owner: dollars.** Nominal dollars per year, or constant dollars? If constant, which index (AHRQ: GDP price index for total-expenditure trends, all-items CPI for out-of-pocket trends) and which base year? The adjusted series is a separate, explicitly labeled estimand.
7. **Data or documentation check: PSAQ mode.** What was the 2024 PSAQ mode of administration? Does the SAQ (2023) versus PSAQ (2024) context affect K6 or PHQ-2? This decides whether the two unverified cells become comparable with a stated change or a break.
8. **Data check: population controls.** Confirm that HC-251 and HC-256 use the same population-control vintage for weighted totals.
9. **Owner: 2022.** Is a separately defined suffix-53 2022 artifact wanted at all? If so, it is its own single-point series with its own label. It is never part of the Round 3/1 series.
10. **Watch item: 2025 file.** When the 2025 consolidated file is released (August 2027 on recent cadence), recheck the Long COVID item names, rounds, code sets and routing, and check whether any ESAQ-type items return.
11. **Documentation gap: Spring 2023 questionnaire.** The Spring 2023 PE questionnaire, which governed the Round 3/1 interviews, was not located. Routing for 2023 currently rests on HC-251 section 2.5.5.

## Sources read

All pages were read on 2026-12-11.

- HC-256 (2024) documentation, sections 2.5.5, 2.5.6, 2.5.8, 2.5.12, 2.5.13, 3.1, 3.9–3.13: https://meps.ahrq.gov/data_stats/download_data/pufs/h256/h256doc.shtml
- HC-256 codebook, `COVSYMNOW31`: https://meps.ahrq.gov/mepsweb/data_stats/download_data_files_codebook.jsp?PUFId=H256&varName=COVSYMNOW31
- HC-251 (2023) documentation, sections 1–2.5.12, 3.1–3.7: https://meps.ahrq.gov/data_stats/download_data/pufs/h251/h251doc.shtml
- HC-251 codebook index: https://meps.ahrq.gov/mepsweb/data_stats/download_data_files_codebook.jsp?PUFId=H251
- HC-251 codebook variable pages (`COVIDEVER31`, `LCEVER31`, `COVSYMNOW31`, `SAQWT23F`, `SAQELIG`, `TOTEXP23`, `TOTSLF23`, `VARPSU`): https://meps.ahrq.gov/mepsweb/data_stats/download_data_files_codebook.jsp?PUFId=H251&varName=COVSYMNOW31 (and the same URL with each `varName`)
- HC-243 (2022) documentation, sections 1–2.5.9, 2.5.12, 3.1–3.2: https://meps.ahrq.gov/data_stats/download_data/pufs/h243/h243doc.shtml
- HC-243 codebook index: https://meps.ahrq.gov/mepsweb/data_stats/download_data_files_codebook.jsp?PUFId=H243
- HC-243 codebook variable pages (`COVIDEVER53`, `LCEVER53`, `COVSYMNOW53`, `COVIDEVER31` [no variable content returned], `SAQWT22F`, `SAQELIG`, `TOTEXP22`, `TOTSLF22`, `VARSTR`, `VARPSU`): https://meps.ahrq.gov/mepsweb/data_stats/download_data_files_codebook.jsp?PUFId=H243&varName=COVSYMNOW53 (and the same URL with each `varName`)
- HC-233 (2021) documentation: https://meps.ahrq.gov/data_stats/download_data/pufs/h233/h233doc.shtml
- HC-233 codebook index: https://meps.ahrq.gov/mepsweb/data_stats/download_data_files_codebook.jsp?PUFId=H233
- PE questionnaire, Fall 2024: https://meps.ahrq.gov/survey_comp/hc_survey/2024/PE_2024.htm
- PE questionnaire, Fall 2023: https://meps.ahrq.gov/survey_comp/hc_survey/2023/PE_2023.htm
- PE questionnaire, Fall 2022 (no COVID items): https://meps.ahrq.gov/survey_comp/hc_survey/2022/PE_2022.htm
- Questionnaire and supplement listing: https://meps.ahrq.gov/mepsweb/survey_comp/survey.jsp
- Consolidated-file listing: https://meps.ahrq.gov/mepsweb/data_stats/download_data_files_results.jsp?cboDataYear=All&cboDataTypeY=1%2CHousehold+Full+Year+File&buttonYearandDataType=Search&cboPufNumber=All&SearchTitle=Consolidated+Data
- Data-year 2025 file search: https://meps.ahrq.gov/mepsweb/data_stats/download_data_files_results.jsp?cboDataYear=2025&buttonYearandDataType=Search
- HC-036 pooled linkage file: https://meps.ahrq.gov/mepsweb/data_stats/download_data_files_detail.jsp?cboPufNumber=HC-036
- AHRQ price-index guidance (tables updated April 2026): https://meps.ahrq.gov/about_meps/Price_Index.shtml
