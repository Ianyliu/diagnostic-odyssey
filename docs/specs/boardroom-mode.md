# Boardroom mode — product, functional and technical specification

| | |
| --- | --- |
| Status | **Implemented (M0–M4)** on branch `feat/platform-design-language-and-debt-20261210`; not merged. The *Could* requirements R17–R20 are not built. See [section 11](#11-implementation-notes) |
| Decisions | The owner asked for it to be built (D1). D2–D6 follow the recommendations in [section 9](#9-open-decisions-for-the-owner) and can still be revisited |
| Written | 2026-12-10; implemented the same day |
| Depends on | `04 Planning Brief` (`apps/web/src/pages/BriefPage.tsx`), `@diagnostic-odyssey/brief-core` |
| Estimated effort | 4 to 5 working days for the first release (section 8) |

This document is a specification, not an authorization to merge or deploy.

## 1. Summary

Boardroom mode is a full-screen, keyboard-driven way to **present the Planning Brief to a room**. It shows the Brief one section at a time, in large type, with no application chrome, and it advances with the arrow keys or a presentation clicker.

It is a second *view* of the Brief, not a second *document*. Every word and number on a slide comes from the same `PlanningBrief` object the Brief page and the JSON export already use. Boardroom mode adds no claims, no figures and no data paths.

### The problem it solves

The workspace ends in a Planning Brief that is built to be read: a long memo with tables, disclosures and an appendix. The people who decide whether a pilot goes ahead usually meet it in a different setting, projected in a meeting, where:

- a scrolling memo is hard to follow from across a table, and the presenter loses the room while scrolling;
- the presenter's own shortcut, pasting numbers into a slide deck, is exactly where interpretation boundaries get dropped ("$X of spending" loses "all-cause, not attributable to Long COVID");
- a hand-built deck goes stale the moment an assumption changes, and nobody can tell which Brief it came from.

Boardroom mode removes the reason to build that deck. The figure and its boundary travel together, and the deck is always the current Brief.

### Who it is for

| Person | What they need from it |
| --- | --- |
| **Presenter**: the analyst or program lead who built the scenario | Walk a room through the Brief without preparing slides; answer "where does that number come from?" on the spot |
| **Decision audience**: health-system, payer or public-health leadership | See what is known, what is assumed and what is unknown, legibly, in about ten minutes |
| **Scientific reviewer** | Confidence that nothing on screen differs from the reviewed Brief |

### Admission test

`docs/decision-workspace-design-decisions.md` requires every new interaction to answer five questions.

1. **What decision does it change?** Whether to fund or run the pilot. It is the moment the Brief is actually put in front of the people deciding.
2. **What reviewed evidence or explicit assumption powers it?** Only the contents of the Planning Brief: reviewed estimates, selected local context, the applied scenario and its stated assumptions.
3. **What user action follows?** Approve, change an assumption (one key returns to Strategy Lab), or commission a data request.
4. **Where does the output go next?** Nowhere new. The leave-behind is the existing Brief print/PDF and JSON export.
5. **Would removing it make the workflow meaningfully harder?** Yes for the presenting step, which today happens outside the product in hand-made slides.

## 2. Goals and non-goals

### Goals

- G1. Present the current Planning Brief full screen with one action from the Brief page.
- G2. Keep every figure next to its interpretation boundary and its uncertainty, on the same slide.
- G3. Guarantee by construction and by test that the deck contains nothing the Brief does not.
- G4. Be fully operable by keyboard and by a standard clicker, and readable from the back of a room.
- G5. Cost nothing when unused: loaded on demand, no change to the Brief's JSON, print or schema.

### Non-goals

- N1. **Not a slide editor.** No reordering, no free text on slides, no themes, no uploaded images.
- N2. **No new export.** No `.pptx`, no slide PDF. The Brief's print/PDF is the leave-behind.
- N3. **No unreviewed content.** The evidence synthesis workbench, the county map preview, Strategy AI Studio output and Planning Insights prompts never appear.
- N4. **No ranking.** If a comparison slide is ever added, it stays descriptive; no "best scenario".
- N5. **No remote presenting.** No second-screen presenter window, no shared sessions, no network calls.
- N6. **No analytics.** The app has no telemetry and this does not add any.

## 3. Requirements

Priority uses Must / Should / Could. "Must" defines the first release.

| ID | Requirement | Priority |
| --- | --- | --- |
| R1 | A **Present** action on the Brief page opens boardroom mode on the first slide | Must |
| R2 | The deck is derived from the same `PlanningBrief` the Brief page renders, at the moment of opening, and re-derives if the session state changes | Must |
| R3 | Next / previous / first / last slide by keyboard and by on-screen controls | Must |
| R4 | `Esc` leaves boardroom mode and returns to the Brief with focus on the Present button | Must |
| R5 | Works without the Fullscreen API (fills the viewport); uses it when available and allowed | Must |
| R6 | Every numeric slide shows the figure, its interval or range where the Brief has one, and its boundary sentence | Must |
| R7 | Every slide carries a footer: reviewed artifact version, edition, slide position | Must |
| R8 | Sections the Brief does not have (no scenario applied, no local context selected, no data requests) are shown as an explicit "not selected" state, never silently dropped | Must |
| R9 | Light and dark themes; respects `prefers-reduced-motion` | Must |
| R10 | Screen-reader users get each slide announced with its position and title | Must |
| R11 | The current slide is in the URL fragment so a reload keeps the place | Should |
| R12 | A slide overview (`G`) to jump to any slide | Should |
| R13 | A keyboard help overlay (`?`) | Should |
| R14 | Honors the uncertainty lens: with the lens on, the interval leads and the point estimate follows | Should |
| R15 | A "Present the Planning Brief" command in the `Ctrl/⌘ K` palette | Should |
| R16 | Touch: swipe or tap the screen edges to move between slides | Should |
| R17 | Per-figure provenance: a key opens the lineage chain for the figure on screen | Could |
| R18 | A comparison slide for saved scenario versions | Could, blocked on decision D3 |
| R19 | Session-only speaker notes | Could, blocked on decision D4 |
| R20 | An elapsed-time indicator for the presenter | Could |

### User stories and acceptance criteria

**US1. Present without preparing slides.** As a presenter, I open the Brief, press Present, and have a full-screen deck of my current Brief.

- Given a loaded reviewed artifact, when I activate **Present**, then slide 1 is shown within one interaction and no application header, navigation or footer is visible.
- Given I applied a scenario in Strategy Lab, then the scenario slides show exactly the eight applied assumptions and the three outputs the Brief shows, formatted identically.
- Given I never applied a scenario, then the scenario slide says "No scenario applied" and links back to Strategy Lab.

**US2. Never lose the caveat.** As a scientific reviewer, I can verify that no figure is shown without its boundary.

- For every slide with a numeric figure, the slide also contains the boundary text the Brief attaches to that figure.
- A test fails if a numeric string appears in the deck model that does not appear in the Brief's rendered values (section 6, invariant I1).

**US3. Drive it from the lectern.** As a presenter, I can run the whole deck from a keyboard or clicker without touching a mouse.

- `→`, `Space`, `PageDown` and `Enter` go forward; `←`, `PageUp` and `Shift+Space` go back; `Home` and `End` jump to the ends.
- At the last slide, forward does nothing (no wrap-around); at the first, back does nothing.
- On-screen controls appear on pointer movement and hide after a few seconds; they are always reachable by `Tab`.

**US4. Answer "where is that from?"** As a presenter, I can show the source of what is on screen.

- First release: the footer names the reviewed artifact and the final slide lists the sources the Brief cites.
- Later (R17): `P` opens the existing provenance lineage for the figure on screen.

**US5. Change course mid-meeting.** As a presenter, when the room asks "what if capacity were lower?", I can leave, change the assumption, and come back.

- `Esc` returns to the Brief; the workspace state is untouched.
- Re-entering shows the re-derived deck. The slide position resets to the first slide whose content changed, or to slide 1 if that cannot be determined.

## 4. Functional specification

### 4.1 Entry and exit

- **Entry points:** a **Present** button in the Brief's action dock (`Brief export and AI actions` toolbar), next to *Print / save PDF*; the command palette (R15).
- **Route:** `/brief/present`. Opening the URL directly works when a reviewed artifact is loaded; otherwise it shows the same loading and error states as the Brief.
- **Fullscreen:** requested on the Present click (a user gesture, as the Fullscreen API requires). If the request is refused or unsupported, the deck still fills the viewport. `F` toggles fullscreen.
- **Exit:** `Esc`, or a visible **Exit** control. When the browser is in native fullscreen, the first `Esc` is consumed by the browser to leave fullscreen and the second leaves boardroom mode; the help overlay states this.

### 4.2 The deck

The slide order mirrors the Brief's reading order. Slides are fixed; presence rules are the only variation.

| # | Slide | Content, all from the Brief | Shown when |
| --- | --- | --- | --- |
| 1 | **Title** | Brief title, edition badge, reviewed artifact version, local-context artifact if any, generated time, the active scenario's label | Always |
| 2 | **Decision state** | The five decision-state rows: burden estimates, scenario arithmetic, evidence parameter, local context, data requests | Always |
| 3–6 | **Headline findings**, one per slide | The four executive headlines (population represented, all-cause spending, paperwork time, serious distress): value, interval, the `meaning` sentence | One slide per headline the Brief verifies; a headline the Brief withholds is omitted and counted on slide 2 |
| 7 | **Interpretation boundaries** | The Brief's `warnings` list | Always |
| 8 | **Planning assumptions** | The eight applied assumptions, pathway step and mechanism | Scenario applied; otherwise the "No scenario applied" state |
| 9 | **Scenario outputs** | Participants within capacity, person-month planning exposure difference, program-resource requirement, and the resource-basis sentence | Scenario applied |
| 10 | **Local context** | The Brief's local-context synopsis: included records, values, published uncertainty | Records included; otherwise "No local context selected" |
| 11 | **Intervention-effect evidence** | The evidence-parameter readiness statement (today: not available) | Always. This is the "Unknown" the audience most needs to see |
| 12 | **What to collect next** | Selected data requests, with the stale-request warning if present | Always; empty state if none selected |
| 13 | **Sources and provenance** | Artifact versions, generated time, cited sources, "this deck is a view of the Planning Brief" | Always |

Design rules for slide content:

- **One idea per slide.** Headline slides carry one figure. Lists longer than six items (assumptions, data requests, local records) paginate into continuation slides titled "(2 of 3)" rather than shrinking the type.
- **Role colour and glyph** follow the existing seven-role semantic grammar: reviewed, context, assumption, result, gap. A slide's role is stated in words as well as colour.
- **Known / Assumed / Unknown** is the organising language on slide 2 and in each slide's eyebrow, so the audience always knows which kind of statement they are looking at.
- **No truncation.** Text never ends in an ellipsis; it paginates.

### 4.3 Navigation and controls

| Key | Action |
| --- | --- |
| `→` `Space` `PageDown` `Enter` | Next slide |
| `←` `PageUp` `Shift+Space` | Previous slide |
| `Home` / `End` | First / last slide |
| `G` | Slide overview (grid of titles); arrow keys and `Enter` to jump |
| `F` | Toggle fullscreen |
| `U` | Toggle the uncertainty lens |
| `?` | Keyboard help |
| `Esc` | Close an overlay, else leave boardroom mode |

Clickers send `PageUp` / `PageDown`, which is why those are bound. Keys are ignored while a modifier (`Ctrl`, `⌘`, `Alt`) is held, so browser shortcuts keep working.

A thin progress indicator and "7 / 13" sit in the footer. Controls (previous, next, overview, fullscreen, exit) fade in on pointer movement and on keyboard focus.

### 4.4 States

| State | Behaviour |
| --- | --- |
| Artifact loading | The Brief's loading message, centred |
| Artifact failed to load | The Brief's error state and a link back; no slides |
| Brief cannot be built (invalid scenario) | The validation message `brief-core` raises, and a link to Strategy Lab; no partial deck |
| Workspace state changes while presenting (another tab cannot do this; only in-app navigation can) | Deck re-derives; position is clamped to the new length |
| Viewport too small (below about 480 px wide) | Slides become a vertical, scrollable sequence; keys still work |

### 4.5 Accessibility

- The deck is a `<main>` with one visible `<section aria-roledescription="slide" aria-label="Slide 7 of 13: Interpretation boundaries">`.
- A polite live region announces the slide title on change. Focus moves to the slide heading on change so screen-reader reading starts at the top.
- All controls are buttons with names; the overview is a list of buttons.
- Minimum body text 24 px at 1080p; contrast meets the existing WCAG token tests in both themes.
- `prefers-reduced-motion`: slide changes are instant.
- The Brief itself remains the linear, fully accessible reading of the same content; a "Read as document" link returns to it.

### 4.6 Print

Printing from boardroom mode is not supported in the first release. `Ctrl/⌘ P` inside boardroom mode prints the current slide only and is not styled. The help overlay points to *Print / save PDF* on the Brief, which stays the single leave-behind (decision D5).

## 5. Technical specification

### 5.1 Shape of the change

```text
BriefPage ─┐
           ├─ usePlanningBrief()  ──►  PlanningBrief  ──►  buildBoardroomDeck()  ──►  BoardroomDeck
BoardroomPage ┘        (shared hook, extracted)              (pure, tested)          (plain data)
                                                                                         │
                                                                              <BoardroomStage/> renders it
```

Three pieces, in dependency order:

1. **`usePlanningBrief()`** — extract the `useMemo` that builds the Brief in `BriefPage.tsx` (context derivation, local-context merge, `buildPlanningBrief`, stale-request warning) into `apps/web/src/data/usePlanningBrief.ts`. `BriefPage` and the new page both call it. This is behaviour-preserving and must be shown to be: the Brief's JSON export is byte-identical before and after ([ADR 0001](../adr/0001-behavior-preserving-changes-need-exact-equivalence-evidence.md)).
2. **`buildBoardroomDeck(input)`** — a pure function in `apps/web/src/data/boardroomDeck.ts` that turns the Brief and its already-computed presentation inputs into an array of slides. No React, no DOM, no formatting logic of its own.
3. **`BoardroomPage` + `BoardroomStage`** — a lazily loaded route that renders the deck and owns navigation, fullscreen and overlays.

### 5.2 The deck model

```ts
// apps/web/src/data/boardroomDeck.ts
export type SlideRole = "reviewed" | "context" | "assumption" | "result" | "gap" | "neutral";
export type EpistemicState = "known" | "assumed" | "unknown";

interface SlideBase {
  id: string;            // stable: "title", "headline-population", "assumptions-2"
  title: string;
  role: SlideRole;
  state: EpistemicState | null;
}

export type BoardroomSlide =
  | (SlideBase & { kind: "title"; lines: readonly string[] })
  | (SlideBase & { kind: "decision-state"; rows: readonly { label: string; status: string }[] })
  | (SlideBase & { kind: "figure"; value: string; interval: string | null;
                   boundary: string; sourceLabel: string; estimateId: string })
  | (SlideBase & { kind: "list"; items: readonly { label: string; detail: string | null }[];
                   page: number; pages: number })
  | (SlideBase & { kind: "pairs"; pairs: readonly { term: string; value: string }[];
                   note: string | null; page: number; pages: number })
  | (SlideBase & { kind: "empty"; message: string; action: { label: string; to: string } | null });

export interface BoardroomDeck {
  version: "boardroom.v1";      // presentation only; never serialized or exported
  artifactVersion: string;
  generatedAt: string;
  slides: readonly BoardroomSlide[];
}

export interface BoardroomDeckInput {
  brief: PlanningBrief;
  national: PlanningInsightsModelV1["national"];   // from buildVerifiedNationalBriefSection
  decisionState: readonly { label: string; status: string }[];
  scenarioLabel: string | null;                    // from describeScenario / the scenario library
  resourceBasis: string | null;                    // from describeResourceBasis
}

export function buildBoardroomDeck(input: BoardroomDeckInput): BoardroomDeck;
```

Rules that keep the model honest:

- **Strings in, strings out.** Every `value`, `interval` and `status` is produced by the formatter the Brief already uses (`formatEstimateValue`, `formatEstimateInterval`, `formatAppliedAssumption`, `formatPlanningNumber`, `formatLocalContextValue`). The deck builder calls them; it does not re-implement them.
- **Shared constants.** The four headline definitions (title and `meaning` sentence) currently live as a private `HEADLINES` constant inside `BriefExecutiveSummary.tsx`. They move to `apps/web/src/data/briefExecutiveHeadlines.ts`, which already holds `BRIEF_HEADLINE_IDS`, so the Brief and the deck read the same text.
- **Decision-state rows** are currently computed inline in `BriefPage.tsx`. They move to a small pure function used by both.
- **Pagination** is a pure helper (`paginate(items, 6)`) so the page count is testable without a browser.
- The `version` tag follows the existing `PlanningInsightsModelV1` convention ("presentation only; neither a wire contract nor scientific authority").

### 5.3 Routing and shell

`App.tsx` nests every page under `<Route element={<AppShell …/>}>`. Boardroom mode needs the providers but not the chrome, so it is a **sibling** of that layout route, inside `ArtifactProvider`, `ScenarioLibraryProvider` and `UncertaintyLensProvider`:

```tsx
<Routes>
  <Route path="brief/present" element={<Suspense fallback={toolFallback}><BoardroomPage /></Suspense>} />
  <Route element={<AppShell advisorAvailable={advisorAvailable} />}>
    …existing routes…
  </Route>
</Routes>
```

- Lazy chunk, like `/synthesis` and `/map`; target under 12 kB gzipped; the main bundle grows only by the Present button and the palette command.
- `workspaceNavigation.ts` gains a title for the route so the document title reads "Present · Planning Brief".
- The command palette and the stage bar (with its Scope disclosure) live in `AppShell` and are therefore absent in boardroom mode. That is intended: `Ctrl/⌘ K` does nothing there, and `G` is the jump mechanism.

### 5.4 State

| State | Where | Persistence |
| --- | --- | --- |
| Current slide | URL fragment (`#assumptions-2`), read on mount, written with `history.replaceState` | Survives reload within the session; not written to storage |
| Overlay open (help / overview) | Component state | None |
| Fullscreen | `document.fullscreenElement`, mirrored via the `fullscreenchange` event | None |
| Uncertainty lens | Existing `UncertaintyLensProvider` | As today |
| Everything the deck shows | Existing `ArtifactContext` | As today (session only) |

Slide ids, not indexes, go in the URL so a deck that gains or loses a conditional slide does not land on the wrong one. A link to `/brief/present#scenario-outputs` shared with someone else opens *their* session's Brief, which may have no scenario; the empty state covers it. This must be said in the help overlay, because a URL looks shareable.

### 5.5 Platform constraints

- **CSP.** `style-src-attr 'none'` forbids inline styles, so there is no JavaScript-driven scaling. Slides scale with CSS only: a fixed-aspect stage sized with `min(100vw, 100vh * 16 / 9)`, type sized with `clamp()` and container-query units. The progress indicator is an SVG `<rect width>` attribute or a native `<progress>`, as the payer lens and forest plot already do.
- **Fullscreen API.** The current `Permissions-Policy` header (`camera=(), microphone=(), geolocation=(), payment=()`) does not restrict `fullscreen`, whose default allowlist is `self`. No header change is needed. If the policy is ever tightened to deny by default, `fullscreen=(self)` must be added; a test should pin this.
- **Keyboard handling.** One `keydown` listener on the stage element (not `window`), removed on unmount; ignores events from inputs and events with modifiers. The same pattern as `CommandPalette.tsx`.
- **Motion.** Slide transitions use the existing `--do-motion-*` tokens and are disabled under `prefers-reduced-motion`.
- **Naming.** `PresentationMode` already exists in the codebase (`apps/web/src/components/PresentationMode.tsx`, the Focus/Overview ledger switch). All new identifiers use `Boardroom*` / `boardroom-*` to avoid confusion, and the UI label is **Present**.

### 5.6 Files

| File | Change |
| --- | --- |
| `apps/web/src/data/usePlanningBrief.ts` | New: the Brief-building hook extracted from `BriefPage.tsx` |
| `apps/web/src/data/briefExecutiveHeadlines.ts` | Gains the headline titles and `meaning` sentences |
| `apps/web/src/data/briefDecisionState.ts` | New: the five decision-state rows as a pure function |
| `apps/web/src/data/boardroomDeck.ts` | New: deck model and `buildBoardroomDeck` |
| `apps/web/src/pages/BoardroomPage.tsx`, `BoardroomPage.css` | New: lazy route, stage, controls, overlays |
| `apps/web/src/pages/BriefPage.tsx` | Uses the extracted hook and functions; adds the Present button |
| `apps/web/src/components/BriefExecutiveSummary.tsx` | Reads the shared headline definitions |
| `apps/web/src/App.tsx`, `data/workspaceNavigation.ts`, `data/commandPalette.ts` | Route, title, palette command |
| `apps/web/test/boardroom-deck.test.ts` | New: deck invariants (section 6) |
| `tests/browser/…` | New browser spec: keyboard run-through, focus return, axe scan |
| `docs/capability-status.md`, `docs/design-and-motion.md`, `docs/testing.md` | Status row, slide layout contract, test inventory |

Not touched: `packages/brief-core`, `packages/contracts`, `packages/scenario-engine`, the JSON export, the Brief's print stylesheet, any artifact. No characterization golden changes.

### 5.7 Test plan

| Layer | What it proves |
| --- | --- |
| Unit, `boardroom-deck.test.ts` | Invariants I1–I6; presence rules for each conditional slide; pagination; stable ids; deterministic output for the same input |
| Unit, existing Brief tests | The extraction of `usePlanningBrief` changed nothing: JSON export byte-identical on the fixture scenarios |
| Source-text tests | `BoardroomPage` and `boardroomDeck` import nothing from `metaAnalysis`, `spatialAssociation`, `countyCandidate`, the AI studio, or `planningInsights` prompts |
| Browser (CI) | Present → every slide by keyboard → `Esc` returns focus to the Present button; `PageDown`/`PageUp` work; no horizontal overflow at 1920×1080, 1366×768 and 390×844; axe clean in both themes |
| CSP | The existing header test passes with the route loaded; no inline style attributes in the rendered DOM |
| Manual | A real projector or large display check for legibility at the back of a room; one clicker model |

## 6. How it coordinates with the rest of the workspace

| Existing feature | Relationship | Rule |
| --- | --- | --- |
| **Planning Brief** (`/brief`) | Parent. Same data, different layout | One Brief object, built once by `usePlanningBrief`. Boardroom mode is entered from and exits to the Brief |
| **`brief-core` and JSON export** | Read only | No schema change. The deck is never serialized. The export stays the record of what was presented |
| **Brief print / PDF** | Complement | Print is the leave-behind; boardroom is the live view. Neither replaces the other |
| **Strategy Lab** (`/pilot`) | Upstream | The deck shows the applied scenario only, never a draft. "No scenario applied" links to it |
| **Saved scenarios** (#32) | Labelling now, comparison later | The title slide names the saved scenario and version, with "(edited)" when the applied inputs differ. A comparison slide waits for the same decision that blocks comparisons in the Brief (D3) |
| **Uncertainty lens** | Shared state | Boardroom mode reads the existing provider. Intervals are *always* visible on figure slides; the lens only changes which is larger |
| **Provenance lineage** | Later overlay | First release: artifact version in every footer and a sources slide. R17 reuses `ProvenanceGraph` unchanged |
| **Stage bar and Scope disclosure** | Replaced by the slide footer | The footer carries the same facts (edition, artifact, scenario) in one line |
| **Command palette** | Entry point only | Adds one command. Not available inside boardroom mode |
| **Local context** (`/local-context`) | Upstream | Only records already included in the Brief. Reviewed state-level records only |
| **Data requests** | Upstream | Only the selected requests the Brief lists, with the same stale-request warning |
| **Planning Insights** | Excluded, except the verified national section | The deck uses `buildVerifiedNationalBriefSection` (the same identity gate the Brief uses) and nothing else from Insights; investigation prompts are not slides |
| **Evidence synthesis workbench**, **county map preview** | Excluded | Exploratory and unreviewed content cannot reach the Brief, so it cannot reach the deck. Enforced by import tests |
| **Strategy AI Studio** | Excluded | No AI-generated or illustrative text on any slide |
| **Edition roadmap** | Label only | The edition badge appears on the title slide. Planned editions have no Brief and therefore no deck |

### Invariants

These are the guardrails, each backed by a test.

- **I1. No new numbers.** Every digit-bearing string in the deck model is also produced by the Brief's rendering of the same `PlanningBrief`.
- **I2. No figure without its boundary.** Every `figure` slide has a non-empty `boundary`, and it is the sentence the Brief attaches to that estimate.
- **I3. No figure without its uncertainty.** When the Brief shows an interval or range for an estimate, the slide's `interval` is non-null.
- **I4. No silent omission.** A missing scenario, missing local context or zero data requests produces an `empty` slide, not a shorter deck.
- **I5. No unreviewed sources.** The boardroom modules import nothing from the exploratory or candidate modules.
- **I6. Warnings are complete.** The boundaries slide lists every entry of `brief.warnings`, in order, across as many continuation slides as needed.

## 7. Risks

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| A large number on a big screen reads as more certain than it is | High | High | I2 and I3; "Known / Assumed / Unknown" eyebrow on every slide; all-cause spending slide states "not attributable" in the same type size as the label |
| Screenshots of single slides circulate without the boundaries slide | High | Medium | The boundary is on the figure slide itself, and the footer names the artifact version, so a screenshot is self-describing |
| The Brief and the deck drift apart over time | Medium | High | One hook, shared formatters and headline constants, and I1 as a failing test |
| Extracting `usePlanningBrief` changes Brief behaviour | Low | High | Byte-identical JSON export evidence before the feature work starts (milestone M0 is its own PR) |
| Fullscreen behaves differently across browsers and kiosk setups | Medium | Low | Fullscreen is optional; the viewport-filling fallback is the tested baseline |
| Headless Chromium in CI cannot enter fullscreen | High | Low | Browser tests cover the non-fullscreen path; fullscreen toggling is unit-tested against a stubbed API |
| Scope creep toward a slide editor | Medium | Medium | Non-goals N1 and N2 are part of the acceptance checklist |

## 8. Delivery plan

Each milestone is a separately reviewable pull request. Estimates are working days for one engineer and include tests.

| Milestone | Scope | Requirements | Estimate | Exit criterion |
| --- | --- | --- | --- | --- |
| **M0. Shared Brief source** | Extract `usePlanningBrief`, the headline constants and the decision-state function. No visible change | — | 0.5 | Brief JSON export byte-identical; all existing tests pass unchanged |
| **M1. Deck model** | `boardroomDeck.ts`, pagination, invariants I1–I6 | R2, R6, R8 | 1 | Unit tests green; no UI yet |
| **M2. Stage and navigation** | Route, slides, keyboard, controls, fullscreen, footer, themes, reduced motion, accessibility, Present button | R1, R3–R5, R7, R9, R10 | 1.5 | Browser spec green; axe clean; **first release** |
| **M3. Presenter aids** | URL fragment, overview, help overlay, lens toggle, palette command, touch | R11–R16 | 1 | Browser spec extended |
| **M4. Documentation and review** | Capability status, design contract, screenshots at three sizes in both themes, projector check | — | 0.5 | Owner sign-off |
| *Later* | Provenance overlay (R17); comparison slide (R18); speaker notes (R19); timer (R20) | | about 0.5 each | Each needs its open decision first |

First release (M0–M2) is about 3 days; M0–M4 is 4.5. This is higher than the "roughly a day" given when the idea was first described; that figure did not include the shared-source refactor, the invariant tests or the browser suite.

### Proposed issues

| Title | Milestone | Depends on |
| --- | --- | --- |
| Extract the Planning Brief builder into a shared hook (no behaviour change) | M0 | — |
| Boardroom deck model with "no new numbers" invariants | M1 | M0 |
| Boardroom stage: route, keyboard navigation, fullscreen, accessibility | M2 | M1 |
| Boardroom presenter aids: overview, help, deep link, lens, palette, touch | M3 | M2 |
| Boardroom documentation, capability status and visual review | M4 | M2 |

### How success is judged

The app records no usage data, so success is judged by review, not metrics.

- **Fidelity:** I1–I6 pass in CI, and a scientific reviewer signs off that a full run-through shows nothing the Brief does not.
- **Usability:** in a dry run, a presenter who has not seen the feature can open it, reach the last slide and exit using only the help overlay.
- **Legibility:** every slide is readable at 1366×768 on a projector from 6 m.
- **Adoption signal:** the owner's own presentations stop using hand-built slides for Brief content.

## 9. Open decisions for the owner

| ID | Decision | Recommendation | Why it needs you |
| --- | --- | --- | --- |
| D1 | **Build it at all?** | Yes, after the current branch merges | It is presentation polish, not new evidence. It competes for time with promoting county data (#29) and the payer split (#31), which add substance |
| D2 | **Public label** | "Present" on the button; "Boardroom mode" in documentation only | "Boardroom" may read as corporate for a public-health audience |
| D3 | **Comparison slide for saved scenarios** | Defer | The Brief does not include comparisons. Showing one in the deck would break "nothing the Brief does not contain", so the Brief schema decision from #32 comes first |
| D4 | **Speaker notes** | Defer; if added, session-only and never exported | Free text beside reviewed figures is a new kind of content. It needs a rule on where it may appear |
| D5 | **Slide handout (print one slide per page)** | Do not add | A second printable form of the Brief is a second thing to keep in agreement with it |
| D6 | **Should the headline slides be skippable or reorderable?** | No | Fixed order is what makes a deck comparable across meetings and keeps the boundaries slide in every run |

## 10. Out of scope, recorded so it is not rediscovered

- Slide export to `.pptx` or a slide PDF.
- A presenter window on a second screen (needs cross-window messaging and a second layout).
- Remote or shared presenting.
- Embedding the county map, forest plot or sensitivity charts as slides. Charts from reviewed, Brief-included data could be considered once the Brief itself carries them.
- Animated "reveal" builds within a slide.
- Any AI-written narration or summary.

## 11. Implementation notes

Built 2026-12-10 as one commit per milestone, in order: shared Brief source (M0), deck model (M1), stage (M2), presenter aids (M3), palette command (R15), browser QA, documentation (M4).

| Piece | Where |
| --- | --- |
| Shared Brief composition and hook | `apps/web/src/data/planningBriefComposition.ts`, `usePlanningBrief.ts` |
| Headline definitions, decision-state rows | `apps/web/src/data/briefExecutiveHeadlines.ts`, `briefDecisionState.ts` |
| Deck model | `apps/web/src/data/boardroomDeck.ts` |
| Keys, touch, fullscreen | `apps/web/src/data/boardroomKeys.ts`, `boardroomFullscreen.ts` |
| Stage | `apps/web/src/pages/BoardroomPage.tsx`, `BoardroomPage.css` (lazy chunk about 5 kB gzipped) |
| Unit tests | `apps/web/test/planning-brief-composition.test.ts`, `boardroom-deck.test.ts`, `boardroom-stage.test.ts` |
| Browser QA | `tests/browser/boardroom.mjs`, workflow `.github/workflows/boardroom-qa.yml` |

Where the build differs from the text above:

- **Slide count.** The 13 sections in 4.2 are fixed, but continuation slides add to the count: with the default workspace the deck has 15 slides, because the ten assumption rows (eight assumptions, target step and mechanism) and the source list each continue onto a second slide.
- **Assumption slides** list the pathway step and mechanism as rows and carry the assumption-boundary sentence as the note; the Brief's "outside this model" list stays in the Brief.
- **Local context** shows the Brief's own four-record synopsis (`selectBriefLocalContextPreview`) with the count of included records, not every record; the JSON companion and the Brief appendix hold them all.
- **Sources** lists the national `source_ref` values the Brief's findings cite, the local sources as agency and release vintage, and evidence sources. Source names and release years from the artifact manifest are not shown, because the Brief does not render them (invariant I1).
- **Narrow screens.** Below 480 px wide (or 360 px tall) the current slide becomes one scrollable page sized in `rem`; slides are not stacked into one long sequence.
- **Present** is a link, not a button, so it can be opened in a new tab. Only a plain left click requests fullscreen. The palette command navigates without requesting fullscreen; `F` enters it.
- **Focus.** On a slide change focus moves to the slide heading unless the presenter is using an on-screen control that is still enabled, so repeated clicks on *Next* keep working. The heading shows no focus ring, since it is not a control.
- **Overlays** are native modal dialogs. Key handling checks whether a dialog is open rather than React state, because the browser closes a dialog on `Esc` before state updates; without this, a key pressed straight after `Esc` was lost.
- **Saved scenarios.** The title slide and footer name the linked saved scenario as "Name · v3", with "(edited)" when the applied inputs differ from that version; otherwise the preset or custom label from `describeScenario`.
- **Unreachable empty states.** A fresh session already has the default scenario applied and the reviewed local records selected, so the "No scenario applied" and "No local context selected" slides appear only after the user clears them. They are covered by unit tests.

Verification on 2026-12-10, from a Slurm compute node: typecheck, lint, unit tests and build passed; `tests/browser/boardroom.mjs` passed against the production build with Playwright's bundled Chromium at all six size and theme combinations, with no axe violations. Not yet done: the GitHub workflow run on a pull request, the projector legibility check, and a check with a physical clicker.
