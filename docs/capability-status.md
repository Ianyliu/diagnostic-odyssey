# Capability status

What is production, Preview-only, illustrative/experimental, candidate-only, or only proposed. This page summarizes the
README and the guardrails; where they differ, the README and [scientific guardrails](scientific-guardrails.md) win. Nothing here
claims clinical validation, regulatory compliance or production-readiness beyond what the repository's own checks establish.

| Status | Capability | Boundary |
| --- | --- | --- |
| **Production (public builds)** | `01 Burden`: reviewed national 2024 MEPS HC-256 Long COVID artifact (21 reviewed estimates, 2 descriptive Typical Ranges) | Gross all-cause burden, not attributable cost; Work & Function is explicitly missing |
| Production | `02 Local context`: 34 reviewed **state-level** West Virginia HRSA + ACS indicators | No county-level data; never rescales national burden |
| Production | `03 Strategy Lab`: presets, eight assumptions, deterministic comparison, one-way sensitivity, capacity curve | Arithmetic on analyst assumptions; not forecasts, savings or ROI |
| Production | `Data requests` and `04 Planning Brief` with canonical JSON export and print/PDF | Only reviewed, released estimates are exportable |
| Production | *Flag a mismatch* on national measures, local indicators and Strategy Lab inputs | Session-only demand signal; never evidence, never in the Brief, exports of the Brief or the AI handoff |
| Production (no provider calls) | Deterministic *Planning Insights*; *Prompt Studio / Analyze with AI* (user-operated copy/paste handoff) | Public builds contain no AI inference and consume no tokens |
| Production | *Saved scenarios* in `03 Strategy Lab` (#32 Phase 1): explicit save, immutable versions, rename, duplicate, delete, restore, and a side-by-side comparison of two or three saved versions | Kept in this tab by default, on this device only after opt-in; never synced. Results are recalculated on restore and compare, except for a version saved under a different calculation contract, which is neither restored nor recalculated. Each compared version shows the basis it was saved against; a local indicator saved from a release other than the loaded one is shown by its saved id and release, never relabelled from the loaded release. Saving is refused while an edited input is invalid. The comparison is not carried into the Brief, and scope switching does not copy or merge libraries |
| Production | *Present* (boardroom mode, `/brief/present`): the current Planning Brief as full-screen slides, with keyboard and clicker navigation, a slide overview, keyboard help, the uncertainty lens and a deep link to the current slide | A second view of the same Brief object: adds no figure, claim or data path, and every figure slide carries its interval and interpretation sentence. Not serialized, exported or printed; the Brief's print/PDF and JSON stay the record. Full screen is optional |
| Production | Analytical lenses over reviewed data: *uncertainty lens*, *provenance lineage*, *evidence coverage matrix*, *payer lens*, *edition onboarding checklist*, and the `Ctrl/⌘ K` command palette | Display only: no number is recomputed except the labelled out-of-pocket share, which is a ratio of two reviewed point estimates with no interval |
| **Exploratory (not admitted)** | *Evidence synthesis workbench* (`/synthesis`): inverse-variance fixed and random-effects pooling with heterogeneity, prediction interval and a forest plot | Arithmetic over analyst-entered study results. Not a systematic review; nothing is saved or sent; output never reaches Strategy Lab, the Brief or any export |
| **Candidate preview (unreviewed)** | *County map* (`/map`): CDC PLACES county estimates for West Virginia with global and local Moran's I, bivariate Moran's I and Lee's L | Loaded only by the map from `artifacts/candidates/`; not Long COVID data; excluded from the Brief, AI handoff and exports until promoted through the [release workflow](analytical-release-workflow.md) |
| **Experiment (Preview and local builds only)** | *Strategy Lab concepts* (`/lab`): six questions about one plan, with an overview that joins them ([report](design-experiments/strategy-lab-20261230.md)) | Arithmetic on analyst assumptions and example values; tab-only; never in the Brief or its exports unless the analyst applies a plan or creates a data request. Left out of production builds unless `VITE_STRATEGY_LAB_CONCEPTS=on` |
| **Experiment (Preview and local builds only)** | *Route to a decision* (`/lab/route`): which question to ask first, how much turnout a plan can take, and what to check after it starts ([report](design-experiments/product-phase-3-20270101.md)) | Arithmetic on analyst assumptions. No probabilities. The limits are exact for that arithmetic; the order of the questions is a rule of thumb, and the page says so. One plan can be kept in the browser's storage, only when asked. Same build flag |
| **Experiment (Preview and local builds only)** | *Design candidates* (`/designs`): ten alternative designs of the whole application, and the design history ([report](design-experiments/product-phase-3-20270101.md)) | Appearance, homepage, and which view of Strategy Lab opens first. Data, calculations and exports are unchanged. Off until someone chooses one. Left out of production builds unless `VITE_DESIGN_CANDIDATES=on` |
| **Illustrative / experimental** | *Strategy AI Studio* illustrative exploration (`/advisor`, `/concept/future-ai`) | Unadmitted content; can be switched off with `VITE_FUTURE_AI_EXPERIENCE_DEMO=off` |
| **Preview-only** | `POST /api/ai-guidance` reviewed-guidance lane | Only in authenticated `VERCEL_ENV=preview` with explicit operator credentials; `404` in public production |
| Retired | `/api/ai-preview` | Permanently `404` |
| **Candidate-only (not runtime)** | Offline MEPS and local-context candidate generation; linked-condition candidate/feasibility | Produces preliminary aggregate artifacts for review; promotion is a separate, reviewed step ([release workflow](analytical-release-workflow.md)) |
| **Not implemented** | Reviewed (promoted) county-level context, CMS ingestion, payer and source-of-payment split, saved-scenario move/copy between scopes and Brief inclusion of comparisons, reviewed literature ledger and evidence-backed effect parameters, ME/CFS estimates, tagged accessible PDFs, live public AI inference, boardroom-mode per-figure provenance overlay, comparison slide and speaker notes ([specification](specs/boardroom-mode.md), sections 8 and 9) | Listed under "What is intentionally incomplete" in the [README](../README.md#what-is-intentionally-incomplete) |
| **Future proposals** | Future analytical modules, additional data integrations, AI-assisted exploration | Intentionally **not** started by the maintenance campaign; no speculative abstractions were added for them |

## AI data and security boundary

- Public builds: no provider calls, API keys or embedded inference.
- Prompt Studio prepares text locally; the user decides whether to paste it anywhere.
- The Preview-only endpoint sends a provider only identifiers, codes and a snapshot fingerprint (`ModelEgressV1`), validates the
  provider's answer against that snapshot, and never returns secrets. Its behavior is pinned by 387 characterization cases.
- AI output never sets scenario parameters, admits evidence, or changes export eligibility.

Details: [Gemini Preview setup](gemini-preview-setup.md), [Stage 2 operator acceptance](operations/stage2-gemini-reviewed-preview.md),
[ADR 0003](adr/0003-vercel-api-functions-stay-self-contained.md), and [SECURITY.md](../SECURITY.md).
