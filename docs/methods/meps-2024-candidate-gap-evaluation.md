# Can the missing burden domains and the payer split be estimated?

Issue #30 asks which remaining burden measures are defensible. Issue #31 (part B) asks whether spending can be split by
source of payment. This evaluation answers both for the released cohort.

**Short answer: yes for almost all of them.** Four of five payer groups and all 13 function, access and financial
measures pass the precision rule already used in this repository. Medicare spending passes only with a caution.

**Nothing here is released.** No artifact, estimate or screen changes. Each measure below still needs a methods review
and the [release workflow](../analytical-release-workflow.md) before it can appear in the application.

## Method

- **Code:** `analysis/r/meps/candidate_gap_evaluation.R`, run with `Rscript analysis/r/meps/run_candidate_gap_evaluation.R`.
  It writes one aggregate JSON file to `artifacts/generated/`, which is not committed.
- **Data:** MEPS HC-256 with Update #1, checked against the pinned hash.
- **Cohort, weight and variance:** the same as the released person-level estimates: adults 18–64 with current Long COVID
  at the Round 3/1 interview (n = 380), `PERWT24F`, Taylor linearization, full-design degrees of freedom (159).
- **Precision rule:** at least 60 respondents, and a relative standard error (RSE) below 0.30. An RSE from 0.30 to 0.50
  needs a caution. Anything above 0.50 is withheld, and the code drops the number.
- **Missing answers:** "refused", "don't know" and "inapplicable" stay missing. They are never read as "No".

## Source of payment (#31 B)

The ten payer variables add up to `TOTEXP24` for every person in the file, within $3 of rounding. The analysis stops if
they ever do not. The group means add up to the released mean of $14,238, and the self/family group reproduces the
released out-of-pocket estimate exactly.

| Payer group | Mean per person (95% CI) | Share of spending (95% CI) | People with any payment | Precision of the mean |
| --- | --- | --- | --- | --- |
| Private insurance, including TRICARE | $7,971 ($5,675–$10,267) | 56.0% (44.4–67.6%) | 70.1% | Stable (RSE 0.15) |
| Medicare | $2,046 ($116–$3,975) | 14.4% (2.6–26.2%) | 11.9% | **Caution** (RSE 0.48, 59 people) |
| Self or family | $1,980 ($945–$3,014) | 13.9% (7.6–20.2%) | 87.7% | Stable (RSE 0.26) |
| Medicaid | $1,735 ($1,063–$2,407) | 12.2% (7.6–16.8%) | 24.7% | Stable (RSE 0.20) |
| All other sources | $507 ($304–$709) | 3.6% (2.0–5.1%) | 14.7% | Stable (RSE 0.20) |

"All other sources" combines VA/CHAMPVA, other federal, state or local, workers' compensation and other sources. Between
6 and 27 people had a payment from each, too few to report separately.

These are national survey payments of every kind. They are not state Medicaid claims, and they are not payments for Long
COVID.

## Work, function, access and financial friction (#30)

| Measure | Variable | Estimate (95% CI) | n |
| --- | --- | --- | --- |
| **Work and function** | | | |
| COVID symptoms reduce daily activities at all | `COVREDABIL31` | 71.0% (65.8–76.2%) | 380 |
| COVID symptoms reduce daily activities a lot | `COVREDABIL31` | 13.6% (9.7–17.5%) | 380 |
| Limited in work, housework or school | `ACTLIM31` | 19.6% (15.6–23.6%) | 379 |
| Limited in work at a job | `WRKLIM31` | 19.1% (15.2–23.0%) | 379 |
| Limited in social activities | `SOCLIM31` | 15.7% (12.1–19.2%) | 377 |
| Cognitive limitation | `COGLIM31` | 16.1% (12.0–20.1%) | 379 |
| Missed any work for illness or injury | `DDNWRK24_M24` | 60.8% (54.6–67.0%) | 296 |
| Work days missed per person | `DDNWRK24_M24` | 6.4 days (4.9–7.9) | 296 |
| **Access** | | | |
| Usual source of care over 30 minutes away | `TMTKUS42` | 8.1% (4.6–11.5%) | 292 |
| **Financial friction** | | | |
| Delayed care because of cost | `DLAYCA42` | 19.6% (15.4–23.9%) | 377 |
| Went without care that was unaffordable | `AFRDCA42` | 10.1% (7.0–13.3%) | 377 |
| Delayed a prescription because of cost | `DLAYPM42` | 10.0% (7.2–12.7%) | 377 |
| Family has problems paying medical bills | `PROBPY42` | 12.7% (8.9–16.5%) | 377 |

What each can and cannot say:

- **`COVREDABIL31` is the strongest candidate** for the empty Work & Function domain. It is the only one that asks about
  COVID symptoms. It was asked at the same interview that defines the cohort, and everyone in the cohort answered.
- **The limitation questions cover any health condition.** They describe the cohort and do not show an effect of Long COVID.
- **Work days missed** cover people with a job. The public file top-codes the count at 70 days, so the mean is a slight
  underestimate. It must not be turned into lost wages.
- **Travel time** covers people who have a usual source of care and travel to it. It says nothing about people without one.
- **Bill problems** are reported for the family, not the person.
- **None of these may be added together** or combined into a score.

## Not evaluated

- **Mental-health service use and cost.** This needs the event files and a condition link, and the
  [linked-condition review](meps-2024-linked-condition-reliability-governance.md) withheld most measures of that kind.
- **Adjusted comparator (#31 A).** The scientific decision is WITHHOLD (#146, PR #121). This evaluation does not reopen it.

## Decisions needed

1. **#30:** which measures go to methods review. Suggested first set: the two `COVREDABIL31` measures, limited in work at
   a job, and work days missed.
2. **#31 B:** whether to review the five-group payer split, and whether Medicare is shown with a caution or folded into
   "other".
3. **Reviewer:** an independent methods reviewer has to approve the definitions above before a candidate artifact is built.
