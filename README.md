<div align="center">

<img src="apps/web/public/diagnostic-odyssey-horizontal.png" alt="Diagnostic Odyssey" width="420" />

# Diagnostic Odyssey

### See the burden. Find the leverage.

**Decision intelligence for the burden of invisible illness.**

Turn reviewed health data into a defensible decision: understand the burden, assess local implementation conditions, stress-test a pilot, and communicate what to do next.

**First Place · 2026 TOPx HHS Tech Sprint for AI and Invisible Illness — Cost of Illness track**  
[Competition announcement](https://www.hhs.gov/press-room/hhs-awards-3-million-topx-ai-prizes-lyme-disease-invisible-illnesses.html) · [Winner coverage](https://www.lymedisease.org/topx-winners/)

[**Explore the live workspace**](https://diagnostic-odyssey-psi.vercel.app/) · [The workflow](#the-workflow) · [Scientific guardrails](#scientific-guardrails) · [Quick start](#quick-start) · [Documentation](docs/README.md)

![React and TypeScript](https://img.shields.io/badge/React%20%2B%20TypeScript-3157D5?style=flat)
![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-101B32?style=flat)
![Survey analysis in R](https://img.shields.io/badge/analysis-R-2457A6?style=flat)
![Public AI boundary](https://img.shields.io/badge/public%20build-no%20live%20inference-7154D8?style=flat)

![Diagnostic Odyssey Strategic Atlas Edition 01 share artwork](apps/web/public/og-image.png)

<sub>Strategic Atlas Edition 01 share artwork, not a live application screenshot. Competition recognition does not imply federal endorsement or clinical validation.</sub>

</div>

## Why this exists

For complex chronic conditions, the economic and human burden may be fragmented across national surveys, healthcare access indicators and local service records. Knowing the burden alone does not tell a planner where a service intervention is feasible, what it would require, or which information is missing.

Diagnostic Odyssey connects those questions without confusing them. It is a research-grounded decision workspace for public-health analysts, healthcare planners and research teams—not an individual diagnostic or treatment tool. **Edition 01 focuses on Long COVID**, using national U.S. evidence and West Virginia implementation context. The same architecture is designed to support future reviewed condition, geography and cost-of-illness editions.

## At a glance

> [!IMPORTANT]
> **Current evidence:** 21 reviewed national 2024 MEPS estimates across three populated domains (13 economic/healthcare, 4 administrative, 4 mental-health; Work & Function stays explicitly missing) · **34** reviewed West Virginia state-level HRSA + ACS indicators (no reviewed county-level context) · 2 descriptive Typical Ranges · 1 specialized documentation-linked secondary indicator (Candidate A, separate from the primary burden ledger).

### Evidence you can inspect

| Evidence layer | What it supports | What it does not support |
| --- | --- | --- |
| National MEPS HC-256 | Survey-weighted spending, utilization, administrative time and distress for the operational-current Long COVID cohort, ages 18–64 | Long COVID-attributable or delay-attributable costs |
| West Virginia HRSA + ACS | Statewide access, shortage and implementation context | Local disease prevalence, local disease costs or county-level reviewed context |
| Typical Ranges and linked-condition indicator | Descriptive distribution context and a narrowly scoped secondary measure | Intervention effects or a synthetic average patient |

The application retains the published unit, uncertainty, universe and source identity rather than combining different kinds of burden into a composite score.

### Decisions you can stress-test

- Compare bounded pilot assumptions, reach, capacity and modeled program-resource requirements.
- Identify the operational information needed to reduce uncertainty, including starting a structured data request directly from a reviewed national finding.
- Prepare a source-traceable decision brief, compare saved scenario versions and present the current Brief to stakeholders.

## The workflow

| Step | Question | Output |
| --- | --- | --- |
| **01 · Burden** | What does reviewed national evidence show? | Evidence ledger with uncertainty, source timing and limitations |
| **02 · Local context** | What local conditions affect implementation? | Selected statewide context and explicit information gaps |
| **03 · Strategy Lab** | What would a bounded pilot require? | Deterministic scenario, sensitivity analysis and saved comparisons |
| **Data requests** (optional companion) | What should we learn before deciding? | Structured operational questions, potential owners and aggregate collection guidance |
| **04 · Planning Brief** | What can we responsibly carry forward? | Known / Assumed / Unknown executive memo, JSON record and print/PDF |

### Working vertical slice

Start with the reviewed evidence, select an implementation constraint, then explore a Strategy Lab preset or set the eight planning assumptions. Test sensitivity and capacity sufficiency, create a data request from the relevant uncertainty, and assemble the Planning Brief.

The scenario calculations test assumptions; they do not estimate an intervention effect. The full sensitivity series remains in Strategy Lab. Selected current data requests can carry the decision question into the Brief. Saved scenarios enter the Brief by explicit restoration; a side-by-side comparison itself is not exported.

## What is working

| Capability | Status and boundary |
| --- | --- |
| Evidence ledgers, uncertainty lens and provenance lineage | Reviewed national and statewide records; source dates, intervals and limitations remain visible |
| Evidence coverage matrix and payer lens | Show evidence coverage and the reviewed nested out-of-pocket component; no full payer/source-of-payment decomposition |
| Scenario planning and saved versions | Explicit save, rename, duplicate, delete, restore and compare two or three versions with their saved assumptions and evidence-release basis; tab-local by default, device-local only by opt-in |
| Decision Inspector, sensitivity and capacity threshold | Deterministic arithmetic and rule-based interpretation, not predictions, rankings or savings |
| Data requests and Planning Brief | Explicit selection, stale-request handling, traceable executive memo, JSON archival companion and browser print/PDF |
| Flag a mismatch | Flags on figures and planning inputs, listed on Data requests; cleared on reload, with a separate optional JSON download; never evidence, never in the Brief or AI handoff ([specification](docs/specs/flag-a-mismatch.md)) |
| Present (boardroom mode) | Full-screen view of the current Brief with keyboard navigation; adds no data or claim and is not a separate export ([specification](docs/specs/boardroom-mode.md)) |
| Evidence synthesis workbench | Exploratory fixed/random-effects meta-analysis of analyst-entered results; not a systematic review, not admitted to the Brief or any export |
| County map preview | Unreviewed CDC PLACES candidate context for West Virginia, with spatial association analysis; not Long COVID data and excluded from the Brief, AI handoff and exports |
| ME/CFS edition compatibility | The adapter demonstrates reuse of the scenario and Brief architecture with all burden estimates explicitly unavailable; no ME/CFS analytical release ([compatibility notes](conditions/mecfs/README.md)) |
| Strategy AI Studio | Deterministic insights, user-operated AI handoff and illustrative exploration; protected on-site inference is Preview-only |

Most workspace state is session-only. Only explicitly saved scenarios may be kept on the device; no account-based synchronization is provided. JSON export archives the Brief and cannot restore a workspace session.

**December 30, 2026 status:** the backlog integration (#196), redesign (#197), development dependency lockfile update (#198), and session-only mismatch feature (#199) are merged. Twelve issues remain open as of this snapshot; the [backlog](docs/governance/backlog-2026-12-29.md) identifies the review and owner decisions still needed. No new evidence was promoted by these changes. The actual Strategy Lab is part of the main app at `/pilot`, not a standalone deployment ([Vercel projects](docs/operations/vercel-projects.md)).

See [Capability status](docs/capability-status.md) for the complete distinction between production, exploratory, candidate, illustrative and Preview-only features.

## Scientific guardrails

The platform is designed to make evidence boundaries inspectable, not hide uncertainty behind a score.

- **Gross burden is not attributable burden.** National all-cause expenditures are not costs caused by Long COVID or diagnostic delay.
- **National evidence is not local prevalence or cost.** West Virginia context never rescales the national MEPS estimates.
- **Missing, suppressed and unreleased are not zero.** Only eligible reviewed records may enter analytical exports.
- **Assumptions are not effects.** Deterministic scenarios are not forecasts, and resource requirements are not savings or ROI.
- **Screening scores are not diagnoses.** K6 and PHQ-2 retain their survey interpretation.
- **Data requests are not observed evidence.** They identify questions, not confirmed data availability, clinical claims or operational costs.
- **AI cannot admit evidence or change arithmetic.** Human review and explicit release gates control every analytical promotion.

Read the full [scientific guardrails](docs/scientific-guardrails.md) and [analytical release workflow](docs/analytical-release-workflow.md).

## Planning intelligence & Strategy AI Studio

The Planning Brief is the canonical handoff. Optional intelligence tools help analysts examine it without transferring scientific authority to a model.

| Surface | Implemented behavior | Boundary |
| --- | --- | --- |
| Planning Insights | Deterministic summaries, gaps and traceable planning implications | No model inference or effect estimation |
| Prompt Studio / Analyze with AI | Six analysis goals, frozen Markdown prompt and canonical JSON companion, with explicit regeneration after changes | Analyst-operated copy/download; public builds call no provider |
| Illustrative exploration | Four clearly labeled exploratory lenses inside Strategy AI Studio | Unadmitted illustrations; never modify analyst state |
| Authenticated Preview guidance | Server-owned reviewed artifact selection, signed challenges and bounded Gemini guidance | Protected, explicitly enabled Vercel Preview only; unavailable in public production |

### Build-time availability

| Public build switch | Unset / `on` | `off` |
| --- | --- | --- |
| `VITE_PLANNING_INSIGHTS_PREVIEW` | Deterministic insights and optional print summary | Insights hidden |
| `VITE_FUTURE_AI_EXPERIENCE_DEMO` | Strategy AI Studio and visitor controls | Studio chunk excluded; routes return to Brief |

```bash
# Core workspace and modal manual handoff only
VITE_PLANNING_INSIGHTS_PREVIEW=off VITE_FUTURE_AI_EXPERIENCE_DEMO=off npm run build
```

The `VITE_*` switches are public build-time configuration, never secrets.

## AI boundary

Public production builds contain **zero embedded AI inference**, provider calls, API keys or token consumption. Prompt Studio prepares a user-operated handoff locally; analysts decide whether to transfer it.

The on-site `POST /api/ai-guidance` route requires protected `VERCEL_ENV=preview`, explicit Preview flags, operator credentials, signed challenges, same-origin validation and durable Redis/KV rate/replay controls. It accepts only bounded reviewed-artifact selections and returns validated, pending-only guidance. It is disabled in public production (`404`), and the legacy `/api/ai-preview` route is permanently retired (`404`). No patient-level data, arbitrary uploaded records, source admission or model-authored scenario arithmetic is supported.

See [Gemini Preview setup](docs/gemini-preview-setup.md), [operator acceptance](docs/operations/stage2-gemini-reviewed-preview.md) and [Security](SECURITY.md).

## What is intentionally incomplete

Edition 01 does not claim coverage beyond reviewed evidence. Among the deliberately gated or incomplete capabilities are:

- Work/function burden estimates, adjusted spending comparator and full payer decomposition.
- Reviewed county-level context, additional state releases, and CMS local-context ingestion.
- Comparable reviewed annual Long COVID evidence beyond 2024. The [multi-year comparability review](docs/methods/meps-multi-year-comparability.md) is a methods investigation, not released annual estimates or an authorized trend display.
- Reviewed external literature admission, evidence-backed intervention parameters and ME/CFS analytical estimates.
- Saved-scenario comparison export, cross-device synchronization and publication-grade tagged accessible PDFs.
- Public live inference, autonomous literature retrieval and broader real-world usability and accessibility validation.

Exploratory analyses and illustrative fixtures remain separate from promoted runtime evidence. The checked-in `artifacts/examples/fixture-2026-09-v1/` fixture cannot enter analytical exports.

## Quick start

### Run locally

The tested development/CI baseline is Node.js 22.23.3 (pinned in [`.nvmrc`](.nvmrc); the package engine permits Node 22+). The current web stack uses React 19, Vite 8 and TypeScript 5.9. R and Python are not required to view the app.

```bash
npm ci
npm run dev
```

Open the Vite URL printed in your terminal, normally [http://localhost:5173](http://localhost:5173). The app loads the checked-in reviewed national and West Virginia artifacts as distinct evidence layers; it does not need raw survey microdata to run.

### Run the checks

Install the pinned Python test dependency in an active virtual environment for schema-agreement tests:

```bash
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r requirements-test.txt

npm run check
npm run check:full
```

`npm run check` covers typechecking, lint, workspace and tooling tests, scientific/API characterization, offline mock/stub provider bakeoff tests, reviewed-artifact verification, documentation links and production build. `check:full` additionally runs Python and synthetic R tests and repeated-build byte stability. Browser acceptance, offline verification and the Vercel function build check are separate.

See [Contributing](CONTRIBUTING.md#what-npm-run-check-covers), [Testing](docs/testing.md), and [browser suites](tests/browser/README.md) for prerequisites and exact commands.

### Use the dev container

The optional VS Code dev container provides Node 22, R, analytical libraries and port 5173 forwarding. Install Docker and the [Dev Containers extension](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-containers), reopen the repository in the container, and run `npm run dev`. Raw data stays local.

## Analytical pipeline

The offline R pipeline uses official AHRQ MEPS data and survey-aware cohort construction, weights, variance estimation and release diagnostics. Synthetic tests require no respondent-level data:

```bash
Rscript analysis/r/install_dependencies.R
Rscript analysis/r/tests/run_tests.R
```

Generate a **preliminary** candidate locally only after reading the [data instructions](data/README.md), [source manifest](data/manifests/sources.json) and [MEPS methods](docs/methods/meps-2024-long-covid.md):

```bash
Rscript analysis/r/meps/run_meps_2024.R --download
```

The manual `MEPS 2024 Long COVID Candidate` GitHub Actions workflow can also produce aggregate review files. Neither pathway changes runtime evidence. If automatic download is unavailable, use the documented official HC-256 Stata ZIP at `data/raw/meps/2024/meps_hc256_2024_stata.zip` and run without `--download`.

Runtime selection is declared in [the active reviewed-artifact manifest](artifacts/active-reviewed-artifacts.json). Loaders, CI, registered selection sites and embedded AI evidence are checked for consistency with that selection. The separate authoritative inventory/hash verifier remains in force; a manifest edit is **not** authorization to promote a new artifact.

## Design & brand (Strategic Atlas)

Strategic Atlas uses a route mark that is solid where evidence is known, dashed where it is assumed and dotted or open where it is unknown, editorial typography and a semantic visual grammar that distinguishes reviewed evidence, local context, assumptions, information gaps and warnings. Light, dark and print presentations use the shared UI tokens; fonts are self-hosted and status meaning is never conveyed by color alone.

See [Design and motion](docs/design-and-motion.md) for typography, tokens, responsive layout, motion and branding details. The December redesign (PR #197) unifies these semantics across the site without changing calculation or export behavior; nine suggested functional changes remain proposals ([design review](docs/design-review-2026-12-29.md)).

## Visual QA & design documentation

- [Design and motion](docs/design-and-motion.md) — the maintained visual specification.
- [Testing and validation](docs/testing.md) — accessibility, browser, JSON/PDF, security headers and scientific regression.
- [Strategic Atlas consolidation](docs/design-experiments/strategic-atlas-consolidation-20261123.md) — design history.
- [Historical October 16 audit and screenshots](docs/audit-2026-10-16/README.md) — evidence for the recorded revision, not current screenshots.

## Repository map

```text
apps/web/              React/Vite workspace and Preview-only API
packages/
  contracts/           canonical types and runtime validation
  evidence-core/       evidence and admissibility gates
  scenario-engine/     deterministic calculations
  brief-core/          canonical Brief and export filtering
  condition-adapters/  condition reuse boundaries
  planning-guidance/   constrained planning-guidance contracts
  acquisition-hints/   governed acquisition hints
  narrative-references/ reviewed reference contracts
  ui/                  shared visual tokens
analysis/r/            survey methods and synthetic tests
analysis/local_context/ HRSA/ACS candidate pipeline
pipelines/             data and evidence acquisition foundations
conditions/            condition-specific compatibility notes
data/manifests/        source inventory; raw data stays local
artifacts/reviewed/    reviewed aggregate runtime evidence
artifacts/examples/    non-exportable illustrative fixtures
docs/                  methods, architecture, design and release rules
scripts/               verification, maintenance and testing tools
tests/                 browser, characterization and tooling suites
```

## Data and working agreements

Do not commit raw public-use microdata, large intermediate files or generated candidate outputs. Do not admit unreviewed evidence, bypass suppression, infer local disease burden from national evidence, or turn pilot assumptions into observed outcomes. Changes to scientific behavior and evidence promotion need separate review.

Follow [data instructions](data/README.md), [Contributing](CONTRIBUTING.md), [Security](SECURITY.md) and the [analytical release workflow](docs/analytical-release-workflow.md). A passing build or deployment is not a scientific release authorization.

## Documentation

| Guide | Purpose |
| --- | --- |
| [Documentation index](docs/README.md) | Complete entry point for maintained guides and historical records |
| [Architecture](docs/architecture.md) · [ADRs](docs/adr/README.md) | Runtime flow, package boundaries and engineering decisions |
| [Scientific guardrails](docs/scientific-guardrails.md) · [MEPS methods](docs/methods/meps-2024-long-covid.md) | Estimands, uncertainty, provenance and interpretation |
| [Multi-year comparability](docs/methods/meps-multi-year-comparability.md) · [Analytical release workflow](docs/analytical-release-workflow.md) | Candidate qualification and reviewed evidence promotion |
| [Capability status](docs/capability-status.md) · [Implementation plan](docs/implementation-plan.md) | Current and planned coverage |
| [Testing](docs/testing.md) · [CI workflows](docs/operations/ci-workflows.md) · [Engineering release checklist](docs/operations/engineering-release-checklist.md) | Verification, acceptance and operational boundaries |
| [Design and motion](docs/design-and-motion.md) · [Boardroom specification](docs/specs/boardroom-mode.md) | Product presentation and interaction |
| [Preview setup](docs/gemini-preview-setup.md) · [Security](SECURITY.md) | AI and security boundaries |
