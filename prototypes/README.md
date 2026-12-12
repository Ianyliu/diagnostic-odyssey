# Design prototypes

Experimental, local-only design candidates for Diagnostic Odyssey. Nothing here is part of the
application build: this directory is not an npm workspace, adds no dependency, and no file under
`apps/web/src`, `packages/` or `artifacts/` is changed by it.

## Layout

| Path | What it is |
| --- | --- |
| `kit/` | The science kit: a thin adapter over the qualified application code. No user interface. |
| `tools/` | Checks and build helpers for the prototypes. |
| `folio/`, `triptych/` | The two candidate experiences. Each exists only on its own branch. |

## The science kit

Both prototypes import from `@kit` and from nothing else in the repository
(`tools/check-boundaries.ts` enforces this). The kit calls the application's own code:

- evidence loaders and formatters in `apps/web/src/data/` (`reviewedArtifact.ts`,
  `reviewedLocalContext.ts`, `countyCandidate.ts`, `formatEstimateValue.ts`, `headlineFindings.ts`);
- the scenario engine (`@diagnostic-odyssey/scenario-engine`) with the application's defaults,
  presets, one-way sensitivity, capacity threshold curve and comparison modules;
- data request templates (`@diagnostic-odyssey/acquisition-hints`, `nationalFindingRequests.ts`);
- local-context selection (`localContextSelection.ts`) and the saved-scenario library
  (`scenarioLibrary.ts`);
- Planning Brief composition and JSON serialisation (`planningBriefComposition.ts`,
  `@diagnostic-odyssey/brief-core`).

It adds one thing of its own, the figure contract in `kit/figure.ts`: every number is delivered with
its evidence class, uncertainty, population, period and the short qualifications that must stay
next to it. There are six classes and they are never merged: reviewed national evidence, reviewed
local context, unreviewed candidate, analyst assumption, calculated planning output, and missing
information.

### What is mirrored, and how it is checked

The application decides which data requests are available and selected inside a React context
(`ArtifactContext.tsx`). The kit mirrors those few lines as pure functions in `kit/workspace.ts`.
`tools/oracle.ts` checks the mirror: the unmodified application is driven through a fixed sequence
of actions, its JSON export is saved after each step, and the kit must produce identical bytes for
the same sequence.

### Intentional simplifications

- Saved scenarios are kept in memory for the session. The application also offers browser storage.
- Local indicators have one "cite in brief" selection. The application's separate "use in
  Strategy Lab" attachment is not modelled.
- Acquisition guidance attachments are not modelled; the registry admits none in this edition.
- The presentation deck and the AI prompt handoff are not rebuilt. They read the same brief object
  and are unaffected.

## Commands

Run from the repository root with the project's Node version.

```
./node_modules/.bin/tsc -p prototypes/tsconfig.json --noEmit
./node_modules/.bin/eslint prototypes --max-warnings=0
node --experimental-strip-types prototypes/tools/check-boundaries.ts
node --experimental-strip-types prototypes/kit/expected.ts /tmp/kit-expected.json
node --experimental-strip-types prototypes/tools/oracle.ts <directory of baseline exports>
```
