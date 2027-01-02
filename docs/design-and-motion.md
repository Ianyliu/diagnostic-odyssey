# Design and motion (Strategic Atlas · Edition 01)

Diagnostic Odyssey uses **Strategic Atlas**, a light-first, cool-neutral editorial design system paired with a **7-role visual semantic grammar ("Grammar of Honesty")**. Color, pattern, typography, and motion always reinforce explicit written labels so readers can distinguish reviewed national evidence, statewide local access context, analyst assumptions, and open information gaps across light, dark, and print views.

The rules behind the current look, and the functional changes it suggests, are in the [December 2026 design review](design-review-2026-12-29.md).

## Brand identity and assets

| Asset | Purpose | Source / generator |
| --- | --- | --- |
| [`apps/web/public/diagnostic-odyssey-mark.svg`](../apps/web/public/diagnostic-odyssey-mark.svg) | Primary mark: one route that is solid where it is known, dashed where it is assumed and open where it is not yet known, on a `#101B32` rounded square | Hand-authored SVG used in header chrome and favicon |
| [`apps/web/public/diagnostic-odyssey-icon.png`](../apps/web/public/diagnostic-odyssey-icon.png) | `192×192` raster app / Apple touch icon | Rendered from the mark by [`scripts/brand/render.mjs`](../scripts/brand/render.mjs) |
| [`apps/web/public/diagnostic-odyssey-horizontal.png`](../apps/web/public/diagnostic-odyssey-horizontal.png) | `760×144` horizontal lockup with the line *What’s known, what’s assumed, what’s missing.* | Rendered from [`scripts/brand/lockup.html`](../scripts/brand/lockup.html) |
| [`apps/web/public/og-image.png`](../apps/web/public/og-image.png) | `1200×630` non-numeric share image (*"Long COVID goes beyond the bill."*) | Rendered from [`scripts/brand/share-image.html`](../scripts/brand/share-image.html) and committed, so a build needs no browser |

**Palette boundary:** Warm earth tones, terracotta, brown, mustard/gold, sage, teal, and dark green are explicitly excluded from the brand identity. Bright green (`#1ED760` indicator dot, `#0B6E38` light text, `#4ADE80` dark text) is reserved narrowly for positive statuses.

## Color tokens and themes

Canonical tokens live in [`packages/ui/src/styles.css`](../packages/ui/src/styles.css). First-paint theme resolution runs synchronously via the parser-blocking [`apps/web/public/theme-init.js`](../apps/web/public/theme-init.js) (`diagnostic-odyssey.theme` in `localStorage` with `prefers-color-scheme` fallback) so light and dark themes paint without flash or `unsafe-inline` scripts under the strict CSP in [`apps/web/vercel.json`](../apps/web/vercel.json).

### Surface, ink, and brand tokens

| Role | CSS variable | Light (`:root`) | Dark (`[data-theme="dark"]`) | Print (`@media print`) |
| --- | --- | --- | --- | --- |
| Page canvas | `--do-canvas` | `#F5F7FC` | `#0B1119` | `#FFFFFF` |
| Card surface | `--do-surface` | `#FFFFFF` | `#131C27` | `#FFFFFF` |
| Elevated surface | `--do-surface-elevated` | `#EDF1FA` | `#1B2736` | `#FFFFFF` |
| Inset dark stage | `--do-ink-band` | `#101B32` | `#080D14` | `#FFFFFF` |
| Inset stage text / muted | `--do-ink-band-text` / `--do-ink-band-muted` | `#F5F7FF` / `#9EB0C3` | `#F2F5FF` / `#9EB0C3` | `#101B32` / `#4B596D` |
| Primary text / brand navy | `--do-text` / `--do-brand-navy` | `#101B32` | `#F2F5FF` | `#101B32` |
| Muted text | `--do-text-muted` | `#4B596D` | `#A8B8CC` | `#4A5562` |
| Structural / control border | `--do-border` / `--do-control-border` | `#D8E0EE` / `#76849B` | `#2A394C` / `#768BA6` | `#8995AA` / `#647182` |
| Primary action accent (cobalt) | `--do-accent` (`--do-accent-contrast`) | `#3157D5` (`#FFFFFF`) | `#91AAFF` (`#101B32`) | `#3157D5` (`#FFFFFF`) |
| Focus ring | `--do-focus` | `#3157D5` | `#91AAFF` | `#101B32` |
| Violet, for assumptions only | `--do-journey-accent` | `#7154D8` | `#B8A5FF` | `#5F3DB5` |

### 7-role visual semantic grammar

Color is always supplemental: every semantic role combines dedicated text/surface/border tokens with explicit wording and non-color patterns (see [`apps/web/src/styles.css`](../apps/web/src/styles.css)).

| Semantic role | Light tokens (text / bg / border) | Dark tokens (text / bg / border) | Non-color visual signifier |
| --- | --- | --- | --- |
| **1. Reviewed national evidence** | `#2457A6` / `#EDF4FF` / `#9CB9E8` | `#8BB8F0` / `#142338` / `#3B6294` | Solid border (`--do-reviewed-*`); solid cobalt track (`--do-chart-1`) |
| **2. Selected local context** | `#1B4670` / `#EBF3FA` / `#8CA8C7` | `#91C9E8` / `#132634` / `#3A6685` | Double-line inset border (`--do-selection-*`); echoed ribbon |
| **3. Editable pilot assumptions** | `#5F3DB5` / `#F3EFFF` / `#C4B3F2` | `#C9B6FF` / `#241C3D` / `#6450A3` | 45° diagonal hatching + dashed violet cues (`--do-assumption-*`, `--do-chart-2`) |
| **4. Information gaps & data requests** | `#3D4D63` / `#EEF2F7` / `#76879F` | `#C4D1E2` / `#1C2633` / `#72859E` | Dashed neutral slate border (`--do-gap-*`, `--do-chart-4`) |
| **5. Caution / fixture / scaffold** | `#8F2456` / `#FDF1F6` / `#E5A9C4` | `#F7A6C9` / `#2F1926` / `#8C4164` | Plum caution callout & status pill (`--do-warning-*`) |
| **6. Error / unmet capacity gap** | `#B42348` / `#FFF0F4` / `#EBA6B8` | `#FF99B3` / `#361722` / `#A33D58` | Rose border + diagonal gap hatching (`--do-error-*`, `--do-chart-3`) |
| **7. Strategy AI Studio** | `#3A319E` / `#EEF0FF` / `#A7A3EB` | `#A5B8FF` / `#182042` / `#4F56A8` | Dotted indigo/violet border (`--do-ai-*`) & explicit AI label |

Automated token contrast assertions in [`apps/web/test/wcag-contrast.test.ts`](../apps/web/test/wcag-contrast.test.ts) verify `≥4.5:1` contrast for all text/background pairs and `≥3.0:1` for interactive borders, focus rings, and chart strokes in both light and dark modes.

### Scale tokens

Non-colour scales live in the same file as the colour roles, so components never hard-code geometry:

| Scale | Tokens | Notes |
| --- | --- | --- |
| Shape | `--do-radius-xs` `6px` · `-control` `10px` · `-card` `16px` · `-panel` `22px` · `-stage` `28px` · `-pill` | Controls, cards, landing panels, inset midnight stages, pills |
| Spacing | `--do-space-1` … `--do-space-8` (`4, 8, 12, 16, 24, 32, 48, 64px`) | 4px base |
| Type | `--do-text-micro` `0.72rem` · `-caption` `0.78rem` · `-small` `0.86rem` · `-body` · `-lead`; `--do-display-s/m/l/xl` (fluid `clamp()`) · `--do-tracking-label` | Sans labels and body, serif display |
| Elevation | `--do-elevation-1/2/3` over `--do-shadow-color` (`#101B32` light · `#000000` dark); `--do-shadow-soft` aliases level 2 | Never derived from text ink, which would invert into a glow in dark mode; `none` in print |
| Motion | `--do-motion-fast` `150ms` · `-standard` `240ms` · `-enter` `680ms` · `--do-ease-out` | One scale; `motion.css` consumes it and defines none |
| Shell | `--do-shell-height` `56px` · `--do-content-width` `1240px` · `--do-gutter` `24px` · `--do-sticky-offset` | The sticky offset clears the sticky header (`76px` desktop, `84px` collapsed header, `16px` where short viewports unstick it) |
| Inset stage ink | `--do-ink-band-accent` `#C1B5FF` · `-emphasis` `#B8C9FF` · `-soft` `#C6D4E6` · `-border` | On-dark ink for the midnight stages in every theme; AA against both stage colours |

### Shared primitives

- **Buttons (`.button`, `.button.secondary`, `.text-button`):** hover and pressed states are declared with `:where()` so they sit at base specificity and a component's own button skin always wins. `aria-disabled="true"` is styled like `:disabled`.
- **Status pills (`.status-*`):** every colour role carries a matching glyph before its label: solid dot (reviewed), ring (local selection), 45° hatch (assumption), dashed ring (gap / unavailable), dotted ring (AI), diamond (caution), square (error).
- **Link bar (`.atlas-linkbar`):** the few "see also" links a page still needs, as one row of quiet text links at the foot of the page; an unavailable destination has a dashed underline. Views and tools of a stage are never listed here: they are in the stage bar.

### Analytical tools

- **Header tools:** two only. A labelled search field (`Ctrl/⌘ K` command palette over pages, reviewed measures, local indicators and assumptions) and the appearance control. Everything else that used to sit here has one home: the uncertainty lens is offered in the stage bar on the Burden ledgers, where it applies; Strategy AI is a view of the Planning Brief stage; the edition roadmap opens from *Scope* and from search.
- **One place per thing:** a route or tool is listed once, with the stage it serves. A page does not repeat the stage bar's links, the Brief links to Strategy AI Studio once, and a control that only repeats another is removed rather than restyled. Reading rules (`.atlas-guardrail-line`) are ruled notes in the page's ink, not filled boxes; ledger filters are tinted chips, lighter than real tabs; the collapsed/expanded switch is a small option at the end of the filter row.
- **Uncertainty lens:** sets `data-uncertainty-lens="on"` on the root. Headline figures then lead with the published interval and keep the point estimate as a caption; an estimate without an interval says so.
- **Charts without inline styles:** the forest plot, county map, scatter plot and payer bar are SVG whose geometry is set through attributes, so the strict `style-src-attr 'none'` policy holds. Each has a text or table alternative and a live readout that mirrors hover and focus.
- **Linked hover:** hovering a study row highlights it in the forest plot and marks the pooled estimate without it; hovering a county or a scatter dot highlights the other; a selected county dims everything but itself and its neighbours.
- **Boardroom slides (`/brief/present`):** a 16:9 stage sized with `min(100vw, 100dvh × 16/9)` and `container-type: size`; type, spacing and the figure scale in container-query units (`cqh`/`cqw`) with `clamp()` floors, so slides scale without script or inline styles. Body text is about 28 px at 1080p. Each slide states its role in words (`Known · Reviewed evidence`, `Assumed · Planning assumption`, `Unknown · Evidence gap`) in a status pill and repeats it as a left rule: solid reviewed, solid assumption, dashed gap. Figures are display type with the interval in mono directly beneath and the interpretation sentence at body weight; long lists continue on "(2 of 3)" slides instead of shrinking. The footer (edition, reviewed artifact, scenario, progress) is part of the slide so a screenshot is self-describing. Controls sit top right, fade after three seconds without pointer movement and stay while focused. Below 480 px wide the slide becomes one scrollable page in `rem` sizes. Slides fade in on `--do-motion-standard` only under `prefers-reduced-motion: no-preference`.
- **County classes:** a five-step ramp mixed from `--do-chart-1`; local clusters use `--do-chart-3` (high) and `--do-chart-1` (low), with paler mixes for outliers and the neutral surface for counties with no significant local pattern.

## Self-hosted typography

All fonts are self-hosted via `@fontsource` imports in [`apps/web/src/main.tsx`](../apps/web/src/main.tsx) so zero external font requests leave the browser:

- **Display serif (`--do-font-display`):** `Newsreader Variable` (`wght` + italic) for editorial titles and stop labels.
- **Body & UI sans (`--do-font-body`):** `Plus Jakarta Sans Variable` for body copy, tables, controls, and captions.
- **Monospace (`--do-font-mono`):** `IBM Plex Mono`, only for keyboard keys and text meant to be copied verbatim.
- **Numeric alignment:** Global `font-variant-numeric: tabular-nums` and `.numeric-unit` prevent number/unit fragmentation across responsive widths.

## Shell, navigation, and workspace patterns

- **Sticky 56px frosted header (`AppShell.tsx`, `workspace.css`):** Brand astrolabe link, four numbered primary stages (`01 Burden`, `02 Local context`, `03 Strategy Lab`, `04 Planning Brief`), vertical divider + companion `Data requests` (with a count when requests exist), the search field, and `ThemeControl` (`System` / `Light` / `Dark`). Unsticks at short viewport heights (`max-height: 560px`) and collapses at `1180px` and below with 44px minimum touch targets.
- **Stage bar ([`WorkspaceContextStrip.tsx`](../apps/web/src/components/WorkspaceContextStrip.tsx), views from `stageViewsForPath` in [`workspaceNavigation.ts`](../apps/web/src/data/workspaceNavigation.ts)):** A slim, non-sticky bar under the header on every route except the landing page. *Left:* the views of the current stage as text links, the current one underlined: Burden lists *All domains*, the three domain ledgers, *Evidence limits* and *Synthesis*; Local context lists *Statewide indicators* and *County map* (tagged *preview*); Strategy Lab lists its sections (*Assumptions*, *Outputs*, *Sensitivity*, *Compare*, *Saved scenarios*) as fragment links that open the right tab first; the Planning Brief lists *Brief* and *Strategy AI* when the studio is in the build. Data requests has no views. *Right:* the uncertainty-lens toggle on the Burden ledgers, and one *Scope* disclosure (*Session only · not saved*). Opened, it states the edition and population, the reviewed national measure count and year, the local geography with how many indicators are in the Brief, and the applied scenario by its reader-facing name (never an internal identifier); explains that the workspace lives in the current tab and that exports are records which cannot be re-imported; and links to the Planning Brief, to saving a scenario, and to the coverage roadmap. On narrow screens the views scroll sideways. It reports loaded state only; it is not a readiness score and is hidden in print.
- **Platform footer:** Brand statement, supporting navigation, the edition line, the product boundary (*Not medical advice, a forecast, or a savings estimate*), and the verified source revision.
- **Six-chapter *Atlas Unfolded* landing (`OverviewPage.tsx`):**
  1. *Chapter I:* Editorial question (*"What does chronic illness really cost us?"*), aligned left like every other page, above [`LandingCareHorizon`](../apps/web/src/components/LandingCareHorizon.tsx): four lanes for national evidence, local conditions, pilot assumptions and open questions. They never meet, each keeps its own line style, and they arrive in the Brief as separate lines. The live edition is one line of text under the actions and opens the roadmap.
  2. *Chapters II–III — Burden Scale & Sticky Evidence Strata:* Three headline national MEPS figures paired with a desktop sticky *Evidence Architecture* strata panel ([`LandingBurdenStrata`](../apps/web/src/components/LandingBurdenStrata.tsx)) that preserves cohort boundaries.
  3. *Chapter IV — Inset Midnight Navy Stage:* Rounded `#101B32` stage (*"From data to action."*) housing the sweeping `1024×380` Bezier cartographic pathway ([`LandingJourney`](../apps/web/src/components/LandingJourney.tsx)) with primary spine `01→04` and dashed optional `Data requests` spur.
  4. *Chapter V — Four Selective Product Beats:* Separated National MEPS vs. Statewide West Virginia lenses, live deterministic [`StrategyTeaserSandbox`](../apps/web/src/components/StrategyTeaserSandbox.tsx) (*Load into Strategy Lab*), and governed manual AI handoff demo ([`LandingAiDemo`](../apps/web/src/components/LandingAiDemo.tsx)). The fourth beat, [`LandingPlatformRoadmap`](../apps/web/src/components/LandingPlatformRoadmap.tsx) (*One method, many editions*), renders the coverage catalog: the live edition as a solid reviewed card listing its reviewed inventory, and each planned edition as a dashed card that says "No data loaded" and opens the Coverage & Roadmap drawer at its entry.
  5. *Chapter VI — Planning Brief Finale:* Inset Midnight Navy closing frame with paper-fan graphic and direct links to `/brief`, `/burden`, `/evidence`, and the **Edition 01** roadmap drawer.
- **Workspace ledgers & drawers:** `01 Burden` opens in `Overview`, with an interval bar in the row of every measure that shares a scale; `Focus` folds it to the headings (`PresentationMode`). `02 Local context` leads with six statewide figures, each with its own universe, and opens in `Focus`. Administrative time has one headline everywhere, paperwork and navigation (`PRIMARY_TIME_ID`), always with its median; time on bills and insurance (`SEPARATE_TIME_ID`) is shown under its own name and never added. Both pages use `LedgerGroup` disclosures, and a split provenance inspector paired with native `<dialog>` `DetailDrawer` focus restoration.
- **Strategy Lab split studio (`PilotPage.tsx`):** Three-column studio on wide viewports (presets/inputs, container-queried `PilotDecisionVisuals`, and rule-based Decision Inspector) plus five bottom tabs (`Sensitivity` with deterministic capacity threshold curve, `Compare Strategies`, `Saved scenarios`, `All Quantities`, and `Context & Requests`). The stage bar links to the sections and tabs, so a tab below the fold is reachable from the top of the page; *Show inspector* and *Pathway boundary* are quiet text buttons beside the heading.
- **Planning Brief memo (`BriefPage.tsx`):** Leads with the always-visible **Known · Assumed · Unknown** `BriefExecutiveSummary`, sticky command dock, opt-in print disclosures, and `@media print` light-mode rules.

## Motion contract

All motion is native CSS + lightweight browser observers (`IntersectionObserver` and `matchMedia`); zero animation libraries or inline `style={{}}` attributes are used.

- **Chapter I opening (`openingMotion.ts`, `useOpeningMotion.ts`, `motion.css`, `LandingCareHorizon.css`):** Plays once per tab session on a fresh, unqualified `/` visit (`OPENING_SESSION_KEY = "diagnostic-odyssey.opening-seen"`, `OPENING_DURATION_MS = 3800`; 2.6s *Care Horizon* ribbon and Brief-mark stagger). Immediately settles on `pointerdown`, `keydown`, `wheel`, `touchstart`, or hidden visibility, and bypasses automatically on deep links, query parameters, unavailable `sessionStorage`, or `prefers-reduced-motion: reduce`.
- **Chapter IV cartographic pathway (`LandingJourney.tsx`, `LandingJourney.css`):** Has an independent viewport-triggered lifecycle (`IntersectionObserver` at `threshold ≥ 0.25`, `JOURNEY_SESSION_KEY = "diagnostic-odyssey.journey-seen"`, `JOURNEY_DURATION_MS = 4000`, 2.65s stroke + staggered node choreography through `2700ms` + finite two-pulse destination halo). Wheel scroll inertia does **not** cancel the Chapter IV trace; deliberate `pointerdown`, `keydown`, and visibility changes settle it, and an accessible `Replay animation` button allows re-triggering when reduced motion is off.
- **Scroll-driven accents:** When supported by the browser, CSS `animation-timeline: scroll(root)` drives the top hairline progress bar and `animation-timeline: view()` drives subtle scroll emphasis along the Care Horizon and Journey trace. Lower-page beats use [`useScrollReveal.ts`](../apps/web/src/pages/useScrollReveal.ts) (`680ms`, `cubic-bezier(0.16, 1, 0.3, 1)`).
- **Routine feedback & reduced motion:** Hover, border, and surface transitions use `--do-motion-fast` (`150ms`) and `--do-motion-standard` (`240ms`). `@media (prefers-reduced-motion: reduce)` and `@media print` disable animations and transitions and keep all routes, ribbons, and text immediately visible.

See [`tests/browser/motion.mjs`](../tests/browser/motion.mjs), [`tests/browser/opening-circuit.mjs`](../tests/browser/opening-circuit.mjs), and [`tests/browser/landing-evidence.mjs`](../tests/browser/landing-evidence.mjs) for automated verification.

## Research applied

- [Nielsen Norman Group: visual hierarchy](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/) — editorial scale, inset dark focal bands, and semantic grouping clarify evidence vs. assumptions.
- [Nielsen Norman Group: progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) — Focus/Overview ledgers and provenance drawers defer secondary detail while keeping scientific limits exposed.
- [Nielsen Norman Group: animation duration](https://www.nngroup.com/articles/animation-duration/) — brief `150–240ms` UI transitions and deliberate, interruptible story choreography.
- [web.dev: high-performance CSS animations](https://web.dev/articles/animations-guide) — opacity, transform, and `stroke-dashoffset` compositing without layout thrashing.
- [WCAG: animation from interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html) — `prefers-reduced-motion` bypass, immediate interruption, and manual replay control.
- [WCAG: target size (minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) — `44px` minimum interactive targets across mobile controls, disclosures, and navigation links.

These references guide implementation; they are not a claim of complete WCAG conformance. Automated checks cover Chromium rendering, token contrast, keyboard focus order, and `axe-core` rules; real-device screen-reader usability and native print-dialog testing remain separate manual checks.
