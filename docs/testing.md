# Testing and validation strategy

## Automated now

### Contracts
- suppressed/not-released numeric leakage checks;
- scenario reach validation;
- export eligibility gates.

### Scenario engine
- golden reach/capacity arithmetic;
- capacity-constrained behavior;
- person-month exposure and horizon handling;
- invalid recognition windows;
- target pathway-step/mechanism isolation;
- one-way sensitivity behavior.

### Brief
- illustrative and suppressed estimates are excluded from export.

### Evidence
- human review + admissibility + pathway/mechanism checks gate scenario parameter use.

### Design, brand, contrast, and security
- `wcag-contrast.test.ts`: enforces `>=4.5:1` text contrast and `>=3.0:1` UI border, focus, and chart contrast across light and dark palettes in `packages/ui/src/styles.css`.
- `strategic-atlas-consolidation.test.ts`, `foundation-platform-ux.test.ts`, `lovable-visual-grammar.test.ts`, `opening-motion.test.ts`, `theme.test.ts`: enforce landing chapter order, Strategy Sandbox deterministic transfer, navigation stage labels, zero inline `style={{}}`, non-color/semantic role cues, and first-paint theme bootstrap.
- `overview-inventory-claims.test.ts` & `social-preview.test.ts`: enforce exact reviewed inventory counts, no county/work-loss overclaims, and non-numeric deterministic `og-image.png` rendering.
- `capacity-threshold-curve.test.ts` & `scenario-comparison.test.ts`: verify Strategy Lab's capacity sufficiency threshold geometry and deterministic multi-scenario comparison rows.
- `platform-design-language.test.ts`: scale tokens exist in one file with no duplicate motion scale; elevation never derives from text ink; the sticky offset clears the header in each shell layout; on-dark ink-band tokens meet AA on both stage colours; status pills carry role glyphs; shared stylesheets stay un-minified; the landing page leads with the platform, names one live edition, and every planned edition lists no dataset and no figure.
- `workspace-navigation.test.ts`: every supporting route is listed with the stage it serves and nowhere else (domain ledgers, Evidence limits and Synthesis under Burden; the county map under Local context; Strategy AI beside the Brief only when the build includes it); Strategy Lab sections are fragment links whose targets exist and whose tab opens on the click; the header keeps two tools; Scope facts sit inside one disclosure; and pages do not repeat the stage bar's links.
- `analyst-decision-flow.test.ts`: the resource requirement states its denominator from the engine's own result (served within capacity, gap excluded, not savings) identically in Strategy Lab and the Brief; the session-only disclosure exists on workspace routes without introducing persistence; the sensitivity series is disclosed as outside the Brief/JSON/AI handoff; scenario names shown to analysts are never internal identifiers.
- `condition-compatibility.test.ts`: the ME/CFS adapter marks every burden output unavailable and states no number, while the scenario engine, data requests and a Planning Brief with an empty burden section all work for it and carry no Long COVID measure.
- `evidence-synthesis.test.ts`: distribution functions against table values; a hand-derived three-study example; the published BCG vaccine DerSimonian-Laird analysis (τ², I², Q, Hartung-Knapp and prediction intervals, weights, leave-one-out); input rejection.
- `spatial-association.test.ts`: Moran's I on lattices with exact answers (checkerboard = −1, split chain = 0.5), local Moran clusters and outliers, bivariate Moran's I and Lee's L reducing to the univariate case, seeded permutation reproducibility, and exclusion of areas with missing values.
- `scenario-library.test.ts`: the #32 Phase 1 contract: explicit immutable versions, id allocation that fails closed, caps, rejection of tampered stored catalogs, restore blocked on a calculation-contract mismatch, and storage that reports rejected and unconfirmed writes truthfully.
- `planning-brief-composition.test.ts`: the shared Brief composition used by the Brief page and boardroom mode serializes byte-identically to the former inline composition across five workspace states, and the decision-state rows match the former inline strings ([ADR 0001](adr/0001-behavior-preserving-changes-need-exact-equivalence-evidence.md)).
- `mismatch-flags.test.ts`: flags never change evidence, a scenario or its result; a resolution claims a change only when the session shows one; notes with obvious identifiers are refused; no Brief, handoff or engine code reads flags.
- `lab-route.test.ts`: the route to a decision. What the figure calls sure, possible or impossible is compared with every combination of a grid of answers over seeded plans; answers can only narrow it; a kept plan that was tampered with does not open.
- `design-candidates.test.ts`: every design keeps text, controls and focus readable in light and dark, leaves the evidence colours alone, quotes figures through the release gate, and stays out of production builds.
- `lab-models.test.ts` & `lab-workspace.test.ts`: the experimental Strategy Lab concepts. Breaking points, worst cases and advice about places are compared with brute force over seeded cases; quantities equal the scenario engine's; examples, answers, decisions and accepted risks are never reported as more than they are; the concepts are absent from production builds and nothing outside `/lab` reads them.
- `boardroom-deck.test.ts`: boardroom invariants I1–I6: every number on a slide appears in the Brief's own rendering; each figure keeps its interpretation sentence and published interval; a missing scenario, local context, evidence or request list is an explicit empty slide; no exploratory, candidate or AI module is imported and the deck is never persisted; every warning is listed in order. Also slide order, stable ids, balanced pagination and withheld headlines.
- `boardroom-stage.test.ts`: key and clicker bindings (modifiers and focused controls left alone), touch gestures, fullscreen against a stubbed API, the route sitting outside the application shell and out of the main bundle, focus return to *Present*, slide-id deep links, modal overlays, no inline styles, and a `Permissions-Policy` that leaves fullscreen allowed.
- `analytical-tools.test.ts`: coverage counts from the reviewed bundle, the payer lens showing only the declared nested component, onboarding gates, the uncertainty lens never inventing an interval, the county candidate being real, complete, unreviewed and excluded from the Brief and exports, and command-palette search ranking.
- `security-headers.test.ts`, `ai-guidance.test.ts`, `ai-preview.test.ts`: enforce strict CSP headers in `apps/web/vercel.json`, Preview-only `/api/ai-guidance` validation/rate-limit/replay guards, and permanent `404` retirement of `/api/ai-preview`.

### Equivalence, artifacts and tooling

- `tests/characterization` (`npm run test:characterization`): ~3,650 deterministic cases over real reviewed artifacts and boundary inputs, a type-level public API snapshot of every package, and 387 cases for the Preview-only `/api/ai-guidance` handler. Compared exactly with goldens generated from pre-refactor code ([ADR 0001](adr/0001-behavior-preserving-changes-need-exact-equivalence-evidence.md)).
- `npm run verify:artifacts`: reviewed artifacts against `scripts/verify/reviewed-artifacts.inventory.json`; fails on any missing or extra directory, manifest or file.
- `npm run test:tools`: tests of that verifier and of the documentation link checker (`npm run verify:docs`).
- `apps/web/test/api-self-contained.test.ts` and `scripts/verify/vercel-function-build.sh`: Vercel functions stay self-contained and load when built by the real builder ([ADR 0003](adr/0003-vercel-api-functions-stay-self-contained.md)). The script builds in a private temporary copy and never touches an existing `apps/web/.vercel`; `tests/unit/vercel-function-build-safety.test.mjs` proves this with a sentinel directory on success, failure and SIGTERM. CLI provisioning needs the npm registry unless `VERCEL_BIN` is set.
- `tests/bakeoff` (`npm run test:bakeoff`): the synthetic provider bakeoff harness ([how to run it](../tests/bakeoff/README.md)). Tests use a mock, a stubbed `fetch` and a server on this machine; they cover each rejection category, key and error-text leakage, the paid-call opt-in and option bounds. They make no provider call and measure no model.
- `tests/browser/boardroom.mjs` (workflow *Boardroom Mode QA*): opens *Present* from the Brief on the production build at 1920×1080, 1366×768 and 390×844 in both themes; walks every slide by keyboard checking position, focus, horizontal overflow, inline styles and absent application chrome; checks no wrap-around, the lens, and that Esc closes an overlay before the deck; runs axe (WCAG 2.1 A/AA) on the title slide, help and overview; and requires focus back on *Present* after leaving.
- `tests/browser/pilot-parity.mjs` (rendered parity for `/pilot`) and `tests/unit/pilot-parity.test.mjs` (its negative tests: empty or incomplete captures, duplicate or malformed states, failed interactions and unbounded noise exclusions cannot pass).

### CI
Each push/PR runs the `CI` workflow (typecheck, unit tests, tooling tests, characterization, Python validators, reviewed-artifact inventory, ESLint, build, repeated-build byte stability, and informational coverage; plus a separate R job). Path-filtered browser, accessibility and security workflows run for relevant pull requests. See the [workflow matrix](operations/ci-workflows.md).

## Still required before analytical release

- MEPS/NHIS variable coding and universe tests;
- weighted/unweighted denominator checks;
- survey-design preservation;
- tail/extreme review;
- nested-spending reconciliation;
- reliability/suppression rules;
- external plausibility benchmarks;
- provenance completeness for every released headline result;
- accessibility/keyboard/contrast QA;
- end-to-end tests for partial/suppressed/error states;
- deterministic export leakage tests against real candidate artifacts;
- optional AI extraction benchmark if/when AI is enabled.

Passing software CI does **not** constitute scientific release approval.

## Reproduce the application checks

Use Node 22.23.3 (`.nvmrc`) and Python 3 with the pinned test dependency installed in the active environment (`python3 -m pip install -r requirements-test.txt`; `python3` must resolve to that environment). Tests never install packages. From the repository root:

```bash
npm ci
npm run check        # typecheck, lint, test, test:tools, test:characterization, test:bakeoff, verify:artifacts, verify:docs, build
npm run check:full   # plus test:py, test:r, verify:build
```

The individual steps are `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`. `npm run test:offline` repeats `npm test` with outbound networking denied, which is the proof that tests are hermetic. `npm run test:coverage` writes `coverage/lcov.info` and prints a table; it is informational, with no thresholds.

R synthetic tests (`npm run test:r`) need R with `haven`, `jsonlite`, `survey` and `testthat`. CI installs the latest public binaries (unpinned); the set used for local qualification was haven 2.5.5, jsonlite 2.0.0, survey 4.5, testthat 3.3.2 on R 4.5.2.

`scripts/testing/run-python-json.ts` runs the actual Python validators with a regular-file stdin, a 15-second timeout and a 16 MiB output bound. The file descriptor avoids a reproduced sandbox pipe-EOF stall; it does not change the validator or its assertions. Missing executables/dependencies, nonzero exits, timeouts and malformed JSON fail with diagnostics. Temporary input is private and removed after execution.

## Browser acceptance

Keep browser tooling outside the production dependency tree:

```bash
npm install --prefix /tmp/odyssey-browser --save-exact playwright@1.64.0 axe-core@4.11.1
export PLAYWRIGHT_RUNNER=/tmp/odyssey-browser/package.json
# Uses installed Chrome by default. Every spec also accepts another Chromium executable,
# for example Playwright's bundled Chromium where no system Chrome is installed:
# export QA_CHROME=/absolute/path/to/chromium
export QA_BASE_URL=http://127.0.0.1:4186
./node_modules/.bin/vite preview apps/web --host 127.0.0.1 --port 4186 --strictPort
```

In another terminal with the same exported variables, run suites individually to avoid resource contention during screenshot capture:

```bash
QA_OUTPUT=/tmp/odyssey-acceptance node tests/browser/acceptance.mjs
QA_OUTPUT=/tmp/odyssey-a11y node tests/browser/gate0-accessibility.mjs
QA_OUTPUT=/tmp/odyssey-continuity node tests/browser/workspace-continuity.mjs
QA_OUTPUT=/tmp/odyssey-visual node tests/browser/visual-quality.mjs
QA_OUTPUT=/tmp/odyssey-motion node tests/browser/motion.mjs
```

The continuity suite verifies an unfinished numeric draft survives route navigation while exports retain the last valid scenario, and that a failed JSON download can recover. The visual suite checks intact number/unit tokens, rendered burden topic groups, and no overflow at 320/390/768/1440px in both themes, plus keyboard menu closure and focus restoration. The motion suite checks a fresh opening, interruption, session replay suppression, deep links, reduced motion and layout stability.

Additional Strategic Atlas browser suites (run individually with the same `PLAYWRIGHT_RUNNER` and `QA_BASE_URL` exports; see also `.github/workflows/opening-circuit-qa.yml`):

```bash
QA_OUTPUT=/tmp/odyssey-opening-circuit node tests/browser/opening-circuit.mjs
QA_OUTPUT=/tmp/odyssey-landing-evidence node tests/browser/landing-evidence.mjs
QA_OUTPUT=/tmp/odyssey-guided node tests/browser/guided-workspace.mjs
python3 tests/browser/verify-guided-pdf.py /tmp/odyssey-guided
QA_OUTPUT=/tmp/odyssey-handoff-142 node tests/browser/planning-request-handoff.mjs
QA_OUTPUT=/tmp/odyssey-exports-142 node tests/browser/planning-request-exports.mjs
QA_OUTPUT=/tmp/odyssey-security node tests/browser/security-headers.mjs
QA_OUTPUT=/tmp/odyssey-workstream-h node tests/browser/workstream-h-qa.mjs
```

- `opening-circuit.mjs` & `landing-evidence.mjs`: verify Chapter I *Care Horizon*, Chapter IV *From data to action* sweeping pathway geometry and reduced-motion/interruption semantics across viewports, plus live bundle fixture integrity on the landing strata.
- `guided-workspace.mjs` and `verify-guided-pdf.py` cover `01 Burden` through `04 Planning Brief` and `Data requests`, the resource requirement basis, the export path from *Scope* and current-tab state, `EditionDrawer`, Focus/Overview disclosures, `og-image.png` metadata, and Brief print pagination.
- `route-and-designs.mjs`: the route to a decision and the design candidates. Trying, recording, sending and keeping answers; an ordinary visit looks like the released site; no design changes the exported Brief; each new first screen does what it claims; every page fits at four widths and passes WCAG A/AA in every design. `QA_DESIGNS="atlas stage"` limits the page-by-page checks to some designs, so that several runs can share them. Run it by hand; no CI workflow runs it.
- `strategy-lab-concepts.mjs`: the experimental `/lab` pages at four widths in both themes, WCAG A/AA, keyboard and pointer use, the way into Data requests and Strategy Lab, downloads, and proof that lab edits leave the Planning Brief unchanged. Run it by hand; no CI workflow runs it.
- `security-headers.mjs` (behind `csp-preview-proxy.mjs` locally or against an immutable Vercel Preview URL): validates CSP, MIME types, `/theme-init.js`, and absence of external network egress.
- `planning-request-handoff.mjs`, `planning-request-exports.mjs`, and `workstream-h-qa.mjs`: verify sensitivity-to-request handoff, exact JSON/PDF export parity, and fail-closed 4-mode PDF/JSON acceptance.

Since react-router 7, in-app navigation completes asynchronously. After clicking a link to another route, wait for the destination before reading or preparing the page: `navigateWorkspace` does this for the header and stage links, and `followRouteLink(page, link)` (in `workspace-helpers.mjs`) does it for any other in-page link.

Cross-engine smoke. Every other suite runs Chrome only. `tests/browser/cross-engine-smoke.mjs` runs Playwright's Firefox (or WebKit or Chromium through `QA_ENGINE`). In CI, `.github/workflows/firefox-smoke.yml` runs it on Firefox for pull requests that change any input of the web build (the app and its Vite plugins, the packages it bundles, the active-artifact manifest and its verifier, the workspace, lockfile and TypeScript configuration) or the spec, and on manual dispatch. It is not run for documentation-only or analysis-only changes. A failure fails the job; results and screenshots are uploaded either way.

```bash
node /tmp/odyssey-browser/node_modules/playwright/cli.js install firefox   # or webkit
QA_ENGINE=firefox QA_OUTPUT=/tmp/odyssey-firefox node tests/browser/cross-engine-smoke.mjs
```

What it covers in Firefox:

- every route (`/`, `/burden`, `/burden/medical`, `/local-context`, `/map`, `/pilot`, `/evidence`, `/synthesis`, `/data-requests`, `/brief`, `/brief/present`) at 390 and 1440 px in light and dark: the page heading renders, there are no page or console errors and no horizontal overflow;
- one journey: a Strategy Lab input, the Brief's JSON download (parsed, with all 21 national findings), Present, paging the deck by keyboard and leaving it. In full screen, Firefox keeps the first Esc to leave full screen, as the deck's help says.

What it does not cover in Firefox (Chrome suites only): axe accessibility checks, keyboard focus order, reduced motion, print and PDF output, the data-request handoff and stale-request flow, saved scenarios, the AI handoff dialog, security headers, the county map and synthesis interactions, the uncertainty lens, and 768 px or other widths. WebKit/Safari is not covered at all. It needs system libraries (GStreamer, GTK 4, ICU 74) that `playwright install-deps webkit` provides on supported Linux distributions.

For Strategy AI Studio (`/advisor` and `/concept/future-ai`) and AI handoff tests, also start the isolated fixture:

```bash
./node_modules/.bin/vite --config tests/browser/ai-handoff-fixture/vite.config.mjs
# In the browser-test terminal:
QA_OUTPUT=/tmp/odyssey-handoff node tests/browser/ai-handoff.mjs
QA_OUTPUT=/tmp/odyssey-concept node tests/browser/future-ai-experience.mjs
QA_OUTPUT=/tmp/odyssey-insights node tests/browser/planning-insights.mjs
python3 -m pip install pdfplumber==0.11.7
python3 tests/browser/verify-insights-pdfs.py /tmp/odyssey-insights
```

Run all four `on`/`off` combinations of `VITE_PLANNING_INSIGHTS_PREVIEW` and `VITE_FUTURE_AI_EXPERIENCE_DEMO`; rebuild before starting each preview. Pass the corresponding `QA_INSIGHTS_MODE` and `QA_CONCEPT_MODE` to `planning-intelligence-integration.mjs`. For the concept-disabled suite, set `QA_BUILD=off` and `QA_DIST` to the exact built directory. The existing [integration workflow](../.github/workflows/planning-intelligence-integration.yml) records these combinations. Its case named `default` explicitly disables both flags; an unconfigured local build enables both.

Browser PDF generation and text/geometry checks do not certify tagged PDFs or native print dialogs. Chromium automation and axe also do not replace assistive-technology testing on real devices.

## Scientific comparison

Use separate baseline and candidate checkouts. Never write comparison output into `artifacts/reviewed`.

```bash
node --experimental-strip-types scripts/maintenance/capture-governed-regression.mjs /path/to/baseline /tmp/before.json
node --experimental-strip-types scripts/maintenance/capture-governed-regression.mjs /path/to/candidate /tmp/after.json
node scripts/maintenance/compare-governed-regression.mjs /tmp/before.json /tmp/after.json /tmp/scientific-comparison.json
node tests/browser/compare-results.mjs /tmp/before-browser/qa-results.json /tmp/after-browser/qa-results.json /tmp/browser-comparison.json
```

The governed comparison checks reviewed-file hashes, manifest entries, scenario and sensitivity snapshots, and fixed-time Brief exports. The browser comparison ignores only the Brief's top-level execution timestamp; provenance dates, selected records, requests and calculations remain compared.


## MEPS analytical synthetic tests

GitHub Actions also runs an R job that installs the declared offline-analysis dependencies and executes synthetic MEPS tests. These do **not** require or download HC-256.

Current R coverage includes:
- Long COVID round-resolution and reserved-code behavior;
- person vs ESAQ vs PSAQ weight separation;
- weighted totals, means, proportions, and interval serialization;
- weighted/unweighted denominator propagation;
- out-of-pocket component metadata to prevent double counting;
- prohibition on a combined administrative-time burden score;
- required analytical provenance before a candidate artifact can validate.

Real-data plausibility and methods review remain separate from software CI.
