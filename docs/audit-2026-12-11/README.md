# Production stabilization and product-quality campaign: 2026-12-11

Scope: correctness, reliability, usability, performance and maintainability of the existing product, with
**no new features, no change to reviewed evidence, estimators, scenario arithmetic or release status**.
During the campaign nothing was pushed, published, merged or deployed, and no GitHub PR, issue or setting was touched.
The branch was later published for review; commit references below are mapped in the [publication note](#publication-note).

| | |
| --- | --- |
| Baseline | `main@3061e4944fe2012ec712e20fc78d76cb91fa99eb` (PRs #183, #170, #182, #180, #181 merged; post-merge CI green) |
| Branch | `chore/stabilization-campaign-20261211` (local) |
| Campaign verified commit | `86bc4217177c0ecd85dda89996ed9f3a8e449bb1` (15 commits on the baseline; `caa984a` recorded the results) |
| Closeout | Investigator decisions D1–D6 were applied in later commits; see [Closeout](#closeout-investigator-decisions-d1d6) |
| Environment | Linux batch compute nodes, Node 22.23.3 / npm 10.9.x, Python 3.12.16 with the exact `jsonschema==4.26.0` pin, R 4.6.2, Playwright 1.64.0 with bundled Chromium 1248 and Firefox 157 |

Reading order: [findings register](#findings-register), [what changed](#implemented-fixes), [verification](#final-qualification),
[performance](#performance), [residual risks](#residual-risks-and-deferred-findings) and [decisions](#decisions-for-the-investigator).

## Method

1. **Baseline.** On the exact baseline tree: clean install, typecheck, lint, all workspace and tooling tests,
   characterization, reviewed-artifact and active-manifest verification, docs links, Python and synthetic R
   tests, build, repeated-build identity and the offline (network-denied) test run. Then 13 browser suites
   against a local production build, per-route screenshots at 390/768/1440 px in both themes, a throttled
   performance benchmark and a memory probe.
2. **Independent diagnosis.** A read-only code audit of three areas (Strategy Lab and saved scenarios; Brief,
   exports, data requests, boardroom and AI handoff; landing, burden, local context, evidence, synthesis, county
   map and shell). **Every finding below was re-checked against the source, and where possible reproduced,
   before it was accepted**. Claims that could not be confirmed were dropped or listed as suspected.
3. **Repair.** Small atomic commits, each with a regression test (unit, source-contract or browser). No golden
   file was regenerated; the one intended golden change is a hand edit recorded in
   `tests/characterization/golden/PROVENANCE.md`.

## Findings register

Severity: **S1** scientific/numerical presentation, **S2** broken workflow or state loss, **S3** security/fail-closed,
**S4** accessibility/usability, **S5** performance, **S6** test reliability/maintainability.
"Latent" means the code is wrong but today's reviewed data does not trigger it.

| ID | Sev. | Finding | Reproduction | Status |
| --- | --- | --- | --- | --- |
| F01 | S1 | Saved comparison "Basis (as saved)" labels a version's local indicator from whatever local-context release is loaded now | Save with an indicator attached under release A; load release B (same id, different definition) and compare: the B label is shown for an A selection | **Fixed** `c4b8256` |
| F02 | S1 | Saved comparison recalculates a version saved under a different calculation contract, while restore refuses it | Edit a stored version's `calculationContractVersion` (catalog still validates) and compare it: outputs are shown as "recalculated now" | **Fixed** `c4b8256` |
| F03 | S2 | Compare checkboxes stop working after a delete or scope switch | Tick 3 versions, delete one family (or switch scope): boxes look enabled, clicking does nothing | **Fixed** `c4b8256` |
| F04 | S2 | Saving while an edited input is invalid stores the earlier applied values and then discards the edit | Type `abc` in capacity, change reach, Save as new: the saved version has the old reach and the form resets | **Fixed** `c4b8256` |
| F05 | S1 | Concise AI prompt rounds inputs the Brief states exactly | Cost per participant 1234.56 → prompt `$1,235`; reach 12.345% → `12.35%` | **Fixed** `85bc4c3` |
| F06 | S1 | Coverage headline rounds across boundaries the arithmetic does not cross | 10,000 × 30.01% with capacity 3,000 → "100%" beside a gap of 1; 1 of 3,000 → "0%" | **Fixed** `0fe1c0b` (+ one reviewed golden edit) |
| F07 | S1 | Decision inspector prints the raw window subtraction | Baseline 12, planning 8.3 → "−3.6999999999999993 mo"; equal windows "−0 mo"; longer planning window "−-2 mo" | **Fixed** `0fe1c0b` |
| F08 | S1 | Boardroom deck and Brief/JSON/print carry different "Generated" instants | Export JSON, then Present: title and sources slides show a later time than the file the deck calls "the record of what was presented" | **Fixed** `011b33c` |
| F09 | S4 | Leaving the boardroom deck pushes a history entry, so Back reopens it | Brief → Present → Esc → Back: deck reopens at the last slide | **Fixed** `457b11e` |
| F10 | S4 | "More states: preview planned editions (4)" opens the ME/CFS entry and counts non-geographies | Local context → More states | **Fixed** `0de0b39` |
| F11 | S4 | Burden page's linked-condition link has no target when that evidence is unavailable (latent) | Force the linked-condition loader to fail; follow the link | **Fixed** `0de0b39` |
| F12 | S6 | Strategy Lab still called by its retired name "Simulate" | Evidence page button "Return to Simulate" | **Fixed** `0de0b39` |
| F13 | S1 | Coverage matrix styles and labels "awaiting review" records as reviewed and released (latent: no evidence records today) | Load a bundle with one pending record | **Fixed** `db06ced` |
| F14 | S4 | At 390 px the coverage table clips its third column; legend keys wrap away from their labels | `/evidence` at 390 px (also noted in PR #181) | **Fixed** `db06ced`; see [screenshots](#before-and-after-evidence) |
| F15 | S4 | Synthesis default study labels count only filled rows | Leave row 1 blank, fill rows 2–3: plotted and validated as "Study 1/2" | **Fixed** `550fdca` |
| F16 | S1 | Synthesis shows a small positive τ² as "0" | Any input with τ² < 0.0005 on the log scale (I² ≈ 5–15%) | **Fixed** `550fdca` |
| F17 | S1 | County map labels counties the local test did not cover as "No significant local pattern" (latent) | A county with no usable neighbour, or a failed analysis | **Fixed** `550fdca` |
| F18 | S6 | PR #179's `analyst-journey` CI failure ("disclosure navigation timeout") | Reproduced locally: main 6/6, #179 head 2/6, each failure waiting on `details.workspace-disclosure` | **Fixed** `25d4765`, a baseline test race (see below) |
| F19 | S6 | Five browser specs hard-code system Chrome, so they cannot run where only Playwright's Chromium exists | `landing-evidence` fails on launch on a host without system Chrome | **Fixed** `25d4765` |
| F20 | S6 | `workspace-screenshots.mjs` ignores `QA_BASE_URL`/`QA_OUTPUT`, which `docs/guided-workspace/verification.md` says it uses | Run it as documented: "Pass a preview URL…" | **Fixed** `25d4765` |
| F21 | S1 | Window visual ignores the horizon cap the arithmetic applies | Baseline 12, planning 6, horizon 6: bars differ, exposure difference 0 pm | **Fixed** (caption) `a57dc45` |
| F22 | S4 | Cost slider step (25 from 50) cannot represent the Focused Clinic preset's $220; sliders have no spoken value | Apply Focused Clinic: thumb and `aria-valuenow` read 225 | **Fixed** `a57dc45` |
| F23 | S4 | Saved-scenario Rename/Delete/Confirm/Keep drop keyboard focus to `<body>`; repeated controls are indistinguishable to screen readers | Tab to Delete, press Enter | **Fixed** `68c23bd` (browser-tested) |
| F24 | S1 | AI dialog promises "21-measure / 34-indicator" provenance regardless of the Brief | Deselect local records, open Analyze with AI in concise mode | **Fixed** `e972dd7` |
| F25 | S4 | Command-palette measure results open the top of a domain page | Search "out-of-pocket", choose the measure | **Fixed** `e972dd7` |
| F26 | S1 | Capacity request rationale depends on the browser locale and reaches JSON/AI exports | de-DE browser: "3.000 participants" | **Fixed** `e972dd7` |
| F27 | S5 | Apparent DOM/listener leak on repeated navigation (+275 listeners per lap) | Measurement artifact of the benchmark harness, not the app: `waitForFunction` returned the matched `<h1>` as a live handle. With the harness fixed, nodes and listeners are flat | **Not a defect** |

**Not reproduced or not accepted:** the suspected scroll failure on reload of `/pilot#pilot-saved` (timing-dependent, not
observed); `planning-intelligence-integration`, `ai-handoff` and `acquisition-hints` failing locally (they need the
build-flag variants and fixture servers that CI builds; CI passes them on main).

### F18: PR #179's analyst-journey failure, a baseline test race

`tests/browser/planning-request-handoff.mjs` clicked *Open sensitivity explorer* (and later *Review assumptions and
sensitivity*) and immediately called `prepareWorkspace`. Since react-router 7 navigation completes asynchronously, the
helper enumerated the disclosures of the page being left. On main the Data Requests page has no workspace disclosure,
so the race was invisible. PR #179 adds one ("Start from a national finding"), whose locator then resolved to a hidden
summary on `/pilot` and timed out. Evidence:

| Tree | planning-request-handoff |
| --- | --- |
| main `3061e49` | 6/6 |
| PR #179 head `406564d` | 2/6 (4 × `locator.click: Timeout … details.workspace-disclosure`) |
| PR #179 head + only the test-helper commit | 6/6 |

The fix (`followRouteLink`) waits for the destination URL, for the previous heading to leave and for the new heading.
The #179 feature itself was not integrated.

The **stale screenshot selector** reported in PR #181 belongs to the local, uncommitted scene tooling (the *Edition 01*
button moved in the stage-bar redesign), not to a committed suite. The committed `workspace-screenshots.mjs` was
checked against the current DOM; its selectors are current, and F19/F20 make it runnable as documented.

## Implemented fixes

Each fix has a regression test. Source-contract tests follow the repository's existing convention for component
behaviour; behaviour that only a browser can show is checked in the browser suites.

| Commit | Fixes | Tests |
| --- | --- | --- |
| `c4b8256` fix(scenarios) | F01–F04 | `scenario-library.test.ts` (version-aware label, contract-mismatch comparison), `stabilization-regressions.test.ts`, `guided-workspace.mjs` (invalid-draft refusal, compare slot reuse) |
| `85bc4c3` fix(ai-handoff) | F05 | `ai-handoff.test.ts` (exact inputs; established short forms unchanged) |
| `0fe1c0b` fix(pilot) | F06, F07 | `pilot-decision-presentation.test.ts`; characterization case `pilot/coverage/over-capacity` hand-edited `"0%"` → `"<1%"` with justification in `golden/PROVENANCE.md` |
| `011b33c` fix(brief) | F08 | `planning-brief-composition.test.ts` (one object while sources are unchanged; new Brief when any source changes) |
| `457b11e` fix(boardroom) | F09 | `boardroom.mjs` (Back after leaving lands on the Brief) |
| `0de0b39` fix(navigation) | F10–F12 | `stabilization-regressions.test.ts`, `plain-language-orientation.test.ts`, `future-ai-experience.mjs` |
| `db06ced` fix(evidence) | F13, F14 | `stabilization-regressions.test.ts`, screenshots |
| `550fdca` fix(tools) | F15–F17 | `stabilization-regressions.test.ts` |
| `25d4765` test(browser) | F18–F20 | the suites themselves |
| `e66214d` test(web) | regression checks for the above | |
| `a57dc45` fix(pilot) | F21, F22 | `pilot-decision-presentation.test.ts` (horizon caption), `stabilization-regressions.test.ts` (every preset on a slider step) |
| `68c23bd` fix(scenarios) | F23 | `guided-workspace.mjs` (keyboard: Delete → Confirm → Keep → Delete → Confirm → heading), `stabilization-regressions.test.ts` |
| `e972dd7` fix | F24–F26 | `stabilization-regressions.test.ts` |
| `d001e21` test(browser) | Firefox smoke spec | itself |

## Before and after evidence

Screenshots are kept outside the repository, in the gitignored `work/shots/` of each worktree: `shots-base`
(baseline) and `shots-c2` (this branch), at 390/768/1440 px in light and dark.

- **F14 (Evidence, 390 px).** Before: the burden table's third column ("Typical range") is cut off inside its
  scroller, and "Nothing catalogued yet" wraps onto a line away from its dashed key. After: all three columns
  (13/13/1, 4/4/1, 4/4/–) sit inside the card, and each key wraps together with its label. Light and dark, 390/768/1440:
  all 24 after-captures report `horizontalOverflowPx: 0`.
- **F27 (memory).** Baseline probe with the faulty harness: +69 listeners and +1,346 detached nodes per `/burden`
  round trip. Same build with the harness fixed: 0 and 0. The app did not change between the two runs.
- **Firefox.** In Firefox, Present enters full screen and Firefox keeps the first Esc to leave it; the second Esc leaves
  the deck. This is the documented behaviour (spec R4 notes; the help overlay says so). It was confirmed with a
  blank-page control and is not a defect.

## Performance

A production build was served locally and measured with Playwright Chromium on one compute node at **4× CPU throttling**,
desktop viewport, a fresh browser per cold load, n = 7 per route (median, IQR). Loopback network, so transfer time is
excluded; bytes are reported separately.

| Route | FCP ms | LCP ms | Long-task excess ms | CLS | DOM nodes |
| --- | --- | --- | --- | --- | --- |
| `/` | 380 (376–384) | 696 (688–724) | 289 (286–302) | 0 | 668 |
| `/burden` | 368 (364–392) | 552 (540–564) | 175 (173–182) | 0 | 448 |
| `/local-context` | 380 (376–396) | 564 (560–576) | 177 (176–204) | 0 | 753 |
| `/pilot` | 392 (388–400) | 592 (588–604) | 199 (196–205) | 0 | 396 |
| `/evidence` | 372 (368–392) | 552 (544–580) | 174 (164–186) | 0 | 320 |
| `/data-requests` | 376 (368–396) | 500 (500–516) | 115 (114–124) | 0 | 149 |
| `/brief` | 372 (372–388) | 676 (652–684) | 286 (273–297) | 0 | 2,203 |
| `/synthesis` (lazy) | 376 (376–404) | 768 (764–792) | 120 (119–125) | 0 | 209 |
| `/map` (lazy) | 384 (380–404) | 796 (792–812) | 128 (122–137) | 0 | 565 |
| `/brief/present` (lazy) | 380 (380–392) | 1,008 (1,008–1,016) | 87 (80–91) | 0 | 203 |

- **Payload.** The entry chunk is 851 KB raw / 217 KB gzip and serves every route (it includes the two reviewed
  artifacts, ~145 KB of JSON). Lazy chunks: county map 94 KB, Strategy AI Studio 54 KB, boardroom 20 KB,
  synthesis 17 KB. CSS 176 KB raw. The initial font requests total 130–195 KB.
- **Interaction.** Typing a capacity value to the second following frame, under 4× throttling: median 25.6 ms
  (IQR 24.3–26.4, max 40.6, n = 15).
- **Memory.** Six client-side round trips to each of 8 routes, with forced GC after each: DOM nodes and JS event
  listeners are unchanged (1,226 nodes, 239 listeners), and heap moves by less than 0.1 MB per route after the first
  visit. The earlier apparent leak (F27) was the harness.
- **Branch versus baseline** (same session, same node, same harness, n = 7): the medians of every route stay within the
  run-to-run spread of the baseline itself. Two baseline runs of identical code differed by up to 44 ms in LCP and 8% in
  long-task excess, so no difference below that is claimed. Entry chunk 850,595 → 853,701 bytes raw (217,188 → 218,078
  gzip, +0.4%). Navigation lap median 699 → 683 ms, input-to-paint 28.9 → 26.7 ms (both within noise). Over 15
  navigation laps both builds keep 673 nodes and 239 listeners, with the same heap drift (5.0 → 6.4 MB). That drift
  is the same in both builds and does not show as retained DOM or listeners.
- **Decision.** No optimization was made. Every route paints within 0.4 s and reaches LCP within 1.0 s under 4×
  throttling, with zero layout shift and no growth. Splitting the remaining eager routes would shorten only the
  first load on slow networks, and it would add loading states and route-transition latency that the browser
  suites and the analyst flow do not have today. It is listed as an option, not a defect.

## PR #148 release-audit tooling (issue #104)

PR #148's commit C (`scripts/postaward-release-audit/verifier.mjs`, 679 lines, plus fixtures and 13 tests) builds a
local JSON receipt for a build directory with four dimensions: source revision, clean source state, asset-manifest
SHA-256 integrity, and served bytes, which it never performs locally. Against current main:

- **Duplicated:** the source-revision stamp, its tests and the repeated-build byte identity check
  (`npm run verify:build`, 63 identical files) already cover dimensions (a) and part of (c).
- **Not duplicated:** a recorded asset manifest and a receipt format for later served-byte comparison.
- **Not recovered.** Issue #104 explicitly requires "a separate scoped PM decision, independent review and
  exact-revision CI" before implementation, and the non-duplicated part only becomes useful with a served-byte
  procedure, which needs deployment access. Recovering it here would implement #104 without that decision. It is
  listed under [decisions](#decisions-for-the-investigator). PR #148's other commits (pilot copy, navigation) are
  superseded by the stage-bar redesign.

## Residual risks and deferred findings

- **AI prompt wording (deferred, decision D2).** The concise evidence-audit prompt says "WV HRSA HPSA counts (N selected
  records) describe designations, not people", but by default N includes ACS percentages; "full 21 national" is
  hard-coded where it is true today. Correcting the prompt changes AI-handoff characterization digests and may
  warrant a template version change.
- **Uncertainty lens order (deferred, D3).** With the lens on, the two measures with a distribution summary still lead
  with mean and IQR before the CI. Changing it is a presentation design decision.
- **Forest plot (deferred).** A clamped prediction interval has no "continues" marker, and ratio axes can show a
  single tick for studies between 0.5 and 2. Exploratory workbench only.
- **Minor (deferred):** local-indicator palette results open the top of `/local-context`; the header *Burden* link's
  active styling and `aria-current` disagree on `/evidence`; the Brief keeps "JSON download requested" after the
  Brief changes; `@diagnostic-odyssey/condition-adapters` declares an unused dependency on `contracts`; approved
  evidence with `pathway_step: null` is counted in no coverage row (latent).
- **Environment.** WebKit could not run (missing system libraries), so cross-engine coverage is Chromium + Firefox
  only. Headless Chromium is unstable on several batch hosts; runs were pinned to one stable node and any
  retry is recorded. CI remains the authoritative Chrome run.

## Decisions for the investigator

- **D1. Characterization golden edit.** Accept the one hand-edited case (`pilot/coverage/over-capacity`, headline
  "0%" → "<1%"), recorded in `golden/PROVENANCE.md`.
- **D2. AI prompt wording** (above). Correct the evidence-audit line and interpolate counts, with or without a template
  version change.
- **D3. Uncertainty lens order** for the two distribution-summary measures.
- **D4. Issue #104 / PR #148.** Decide whether a local build-receipt tool should be implemented now.
- **D5. Optional route splitting** for first-load size on slow networks (see [performance](#performance)).
- **D6. Cross-engine smoke in CI.** `tests/browser/cross-engine-smoke.mjs` is opt-in; adding a Firefox job would
  cost about 2 minutes per run.

## Recommended integration order

1. This branch's test commit `25d4765` first, or the whole branch. It unblocks PR #179 (its analyst-journey job
   passes once rebased) and touches only test files.
2. The fix commits in order. They are independent apart from the shared regression test file.
3. Then rebase PR #179. Its Data Requests disclosure works with the new route-aware helper unchanged.
4. PR #184 (README) does not overlap: this branch does not touch `README.md`.

## Final qualification

All gates below ran on the final verified commit `86bc421` after deleting `node_modules` (clean `npm ci`), on batch
compute nodes. "Baseline" is `3061e49` under the same toolchain.

| Gate | Command | Baseline | Final |
| --- | --- | --- | --- |
| Clean install | `npm ci` | pass | pass |
| Types | `npm run typecheck` | pass | pass |
| Lint | `npm run lint` (0 warnings allowed) | pass | pass |
| Workspace unit tests | `npm test` | 617 / 617 | 636 / 636 (19 added, none removed) |
| Tooling tests | `npm run test:tools` | 34 / 34 | 34 / 34 |
| Characterization | `npm run test:characterization` | 3 / 3 | 3 / 3. 3,649 of 3,650 behaviour cases byte-identical; the one reviewed hand edit is F06. Package API snapshot and 387 endpoint cases unchanged |
| Reviewed artifacts | `npm run verify:artifacts` | 23 files / 4 artifacts; 8 selection sites | same |
| Docs links | `npm run verify:docs` | pass | pass (60 files, including this report) |
| Python | `npm run test:py` (Python 3.12.16, `jsonschema==4.26.0`) | 32 + 51 pass | 32 + 51 pass |
| Synthetic R | `npm run test:r` (R 4.6.2) | pass | pass |
| Build | `npm run build` | pass | pass |
| Reproducible build | `npm run verify:build` | 63 identical files | 63 identical files |
| Offline | `npm run test:offline` (network denied) | pass | 636 pass |
| Browser (Chromium 1248) | acceptance, gate0-accessibility 17, guided-workspace, visual-quality 20, workspace-continuity 2, boardroom 6, motion 4, opening-circuit 43, planning-insights 17, planning-request-handoff 6, landing-evidence 8 | all pass (guided-workspace 31; landing-evidence could not launch: hard-coded Chrome) | all pass (guided-workspace 32) |
| Cross-engine | `cross-engine-smoke.mjs` on Firefox 157 | 5 / 5 | 5 / 5 |
| Screenshots | 390/768/1440 × light/dark | 53 / 54 captured (one browser crash), 0 overflow | 24 / 24 (changed routes), 0 overflow |

**Not run locally:** `planning-intelligence-integration`, `ai-handoff`, `acquisition-hints`, `future-ai-experience` and
`security-headers` need build-flag variants, fixture servers or a CSP proxy that the CI workflows provide. They ran
locally only in a degraded form, and those results are not counted. WebKit could not run. GitHub Actions, the
Vercel function build (`scripts/verify/vercel-function-build.sh` downloads a CLI) and any deployed check were not
run, since nothing was pushed.

**Scientific, artifact and API equivalence.**

- `git diff 3061e49..86bc421 -- artifacts/` is empty, and all 48 tracked artifact files have identical SHA-256.
- In `packages/`, one line changed: the locale of one number in request text (F26), with en-US output identical.
  The package type-level API snapshot is unchanged.
- National and WV values, intervals, estimators, release status and scenario arithmetic are unchanged. The
  characterization of the scenario engine, evidence gating, Brief generation and serialization, acquisition hints
  and AI-handoff payloads is byte-identical, except the single coverage headline (F06).

## Closeout: investigator decisions D1–D6

The campaign was provisionally accepted, and the investigator decided D1–D6. Each approved item is a separate
commit on this branch, apart from D4, which has its own branch. The earlier evidence above is unchanged.

| Decision | Disposition | Commits | What was done and verified |
| --- | --- | --- | --- |
| **D1** coverage headline | Accepted conditionally; condition verified | `0fe1c0b` (fix), `66ccb13` | The headline is read only by the on-screen gauge. No Brief, JSON, deck or AI composition reads it (tested). `coveragePercent` stays unrounded, the aria label keeps exact counts, and scenario arithmetic and the calculation contract are unchanged. The gauge now says the share is rounded and the counts are exact. Tests cover zero, nonzero-near-zero (`<1%`), near-complete (`>99%`), complete (`100%`) and zero-denominator (`N/A`) |
| **D2** AI prompt wording | Approved; done | `7540fa9` | The concise evidence-audit line now names each selected local-record group by its own `source_agency` and `unit` (28 HRSA designations, 2 HRSA score points and 4 Census percentages by default), with the reading each unit allows. HPSA score wording respects the records' prohibited "calibrated access severity score". The two hard-coded "21" national counts now come from the payload. **No template version bump:** `AI_HANDOFF_TEMPLATE_VERSION` governs the stable instructions in `aiHandoffTemplates.ts` (fixture `ai-handoff-templates.v1.json`), and they are unchanged. A render of all 6 goals × concise/full against the baseline differs in this one line only |
| **D3** uncertainty lens | Approved; done | `be71243`, `82838fc` | With the lens on, the two skewed measures lead with the 95% CI of the mean (same `EstimateFigure` as every estimate). The median and 25th–75th percentile stay beneath it, labelled "Spread of responses (descriptive, not uncertainty in the mean)", and the detail chart draws the CI. The first attempt had the right order but the wrong emphasis (the interval was smaller than the note), and was corrected in `82838fc`. Lens off, the Brief, JSON and print are unchanged. Surfaces: `/burden`, every domain page and the provenance drawer; the Burden hero cards and boardroom deck already led with the interval |
| **D4** #104 / PR #148 | Approved as a separate workstream; done | branch `chore/release-verification-104-20261211`: `c75f6a7`, `a4f7f99` | See [D4 workstream](#d4-workstream-served-byte-parity) |
| **D5** bundle splitting | Deferred | none | Baseline preserved. Branch vs baseline stays within run-to-run noise on every route, entry chunk +4.7 KB raw (856,202 vs 851,519 bytes served). Nodes and listeners stay flat over 15 navigation laps. No remaining material bottleneck was measured |
| **D6** Firefox in CI | Approved; done | `31c122f` | `.github/workflows/firefox-smoke.yml`: pull requests touching the web app, bundled packages, active-artifact manifest, lockfile, `.nvmrc`, the spec or the workflow, plus `workflow_dispatch`. SHA-pinned actions, `contents: read`, standard concurrency, failures fail the job, artifacts always uploaded. `docs/testing.md` lists what Firefox covers and what stays Chrome-only or untested. actionlint 1.7.12 clean. **It has not run on GitHub**, since nothing is pushed |

Test-only follow-up: `0804134` fixed an ambiguous locator in the new D3 browser check (strict-mode violation; no
assertion weakened).

### Characterization differences (complete inventory)

There are 3,650 characterized behaviour cases. All are byte-identical to the baseline goldens except these five,
which were hand-edited and recorded in `tests/characterization/golden/PROVENANCE.md`. No golden file was regenerated.
The package API snapshot (8 packages) and the 387 endpoint cases are unchanged.

| Case | Change | Cause |
| --- | --- | --- |
| `pilot/coverage/over-capacity` | `headline` `"0%"` → `"<1%"` | F06 / D1 (1 of 3,000 served) |
| `handoff/concise/evidence_audit/none` | 73,098 → 73,257 bytes | D2 |
| `handoff/concise/evidence_audit/31` | 73,149 → 73,308 bytes | D2 |
| `handoff/concise/evidence_audit/39` | 73,177 → 73,336 bytes | D2 |
| `handoff/concise/evidence_audit/2000` | 77,087 → 77,246 bytes | D2 |

### D4 workstream: served-byte parity

Branch `chore/release-verification-104-20261211` is based on `main@3061e49` and is independent of this branch.
It adds `scripts/verify/served-parity.mjs` with tests and `docs/operations/served-parity.md`.

- **Compared with existing tooling:**
  - Artifact identity reuses `verifyReviewedArtifacts` and `verifyActiveReviewedArtifacts`.
  - The commit stamp and repeated-build identity already exist on main.
  - What was missing, and what PR #148 never performed, is a **served-byte** comparison.
  - The new tool reports commit, build (recorded only), artifact and served identity separately. Anything it cannot
    establish is UNKNOWN; overall PASS requires commit, artifact and served PASS.
  - It sends GET requests only, uses no credentials and follows no redirects.
- **Tests:** 40/40 tooling tests (6 new: synthetic builds and an in-process server covering tampering, 404, 401,
  cross-origin redirect, unreachable host, wrong/absent/foreign commit, and CLI refusals). Lint, docs and artifact
  checks pass.
- **Public read-only observation** of `https://diagnostic-odyssey-psi.vercel.app` at 2026-12-11T11:36:26Z against a
  Git-checkout build of `main@3061e49`:
  - Result: **overall PASS**. The commit matched, artifacts (23 files) verified, and **63/63 files were served
    byte-identical**.
  - The first run reported commit identity UNKNOWN because the PR #148 provenance pattern does not recognise
    the Vite 8 minifier's template literals. It was fixed and is now covered by a test.
  - This is an observation, not release approval.

### PR #179 regression and integration rehearsal

Fresh, independent runs of `planning-request-handoff` (Chromium, one compute node):

| Tree | Result |
| --- | --- |
| main `3061e49` | 6/6 |
| PR #179 head `406564d` | 2/6 (the same four `details.workspace-disclosure` timeouts) |
| `406564d` + test-helper commit `25d4765` | 6/6 |

**Rehearsal setup:** local branch `rehearsal/pr179-on-stabilization-20261211` (worktree `work/wt/rehearsal179`).
`406564d` was merged onto `31c122f` with no conflicts, and `0804134` was cherry-picked. The #179 feature code exists
only on that branch.

**Rehearsal results:**
- typecheck, lint, unit tests, characterization, artifacts, docs and build all pass;
- planning-request-handoff 6/6, guided-workspace 36/36 (including #179's own two checks);
- gate0-accessibility 17/17, visual-quality 20/20, workspace-continuity 2/2, boardroom 6/6, acceptance pass.

Two files changed on both sides and were checked semantically:
- `planningBriefComposition.ts`: the shared composer and #179's national-finding warning compose.
- `BurdenMeasureList.tsx`: the D3 lens code and #179's Burden link sit in separate blocks.

Passing tests are not product approval for #179.

### Final qualification of the closeout

The results for the exact final HEAD are given in the closeout handoff. They come from a full run after this report
was committed: clean install, every engineering, Python and R gate, characterization, artifacts, build
reproducibility, offline, actionlint, 11 Chromium suites, security headers, export parity, Firefox and
performance. Runs on the code-complete commits before it:

- `31c122f`: 14/14 gates; 11 Chromium suites pass apart from the new lens check's locator bug (fixed in
  `0804134`); security headers 18/18; export parity across 6 stages; Firefox 5/5.
- `82838fc`: lint, unit tests and build pass; guided-workspace 34/34, visual-quality 20/20, gate0-accessibility 17/17.

### Tests that need GitHub CI or protected environments

| Test | Why it was not run here |
| --- | --- |
| All GitHub Actions workflows, including the new `firefox-smoke.yml` | Nothing pushed |
| `planning-intelligence-integration.mjs`, `future-ai-experience.mjs` | Need the build-flag matrix (concept/insights on/off builds) that their workflows produce |
| `ai-handoff.mjs`, `acquisition-hints.mjs` | Need their fixture Vite servers and fixture builds (`ai-handoff-core.yml`, `acquisition-browser-qa.yml`) |
| `workstream-h-qa.mjs` + PDF verifiers | Four-mode physical PDF matrix built in CI; PyMuPDF/pdfplumber environment |
| `security-headers.mjs` against an actual immutable Vercel Preview | Preview deployment protection (SSO); only the simulated local proxy mode was run |
| `scripts/verify/vercel-function-build.sh`, Stage 2 `/api/ai-guidance` operator checks | Vercel CLI/project and operator secrets; out of scope |
| WebKit | Host lacks system libraries; no root |

## Publication note

The campaign ran on a local branch. For review it was republished, with every commit kept, after local
environment details (host and cluster names) were removed from this report. The first 14 commits keep
their identifiers, from `c4b8256` to `d001e21`, including the test-helper commit `25d4765`. The later commits
carry this report, so they have new identifiers. Their code trees are unchanged, and only this file differs.
Commit references in this report are to the original identifiers:

| Original | Published | Commit |
| --- | --- | --- |
| `86bc421` | `b0246b9` | docs: stabilization campaign report; reconcile saved-scenario capability |
| `caa984a` | `efc215b` | docs(audit): record final qualification results |
| `66ccb13` | `156598f` | fix(pilot): coverage share labelled as rounded (D1) |
| `7540fa9` | `5293391` | fix(ai-handoff): local records by their own source and unit (D2) |
| `be71243` | `2b47647` | fix(burden): lens leads skewed measures with the interval of the mean (D3) |
| `31c122f` | `f48ae5d` | ci: Firefox smoke workflow (D6) |
| `0804134` | `c59d617` | test(browser): measure's own article in the lens check |
| `82838fc` | `78affcb` | fix(burden): lens interval primary visual weight (D3) |
| `a727289` | `8323f5e` | docs(audit): closeout of investigator decisions D1–D6 |

An independent integration review followed. Its only change to this branch is the Firefox smoke path
filter, which now covers every input of the web build, and the two documents that describe it (see the
`ci(firefox)` commit after `8323f5e`). No application code, test or golden changed.
