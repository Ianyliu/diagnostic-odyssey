# Working Plan: an independent concept prototype for Diagnostic Odyssey

> **Every health plan is part evidence, part assumption and part unknown. Most hide which is which. This one shows it.**

Working Plan is a design concept, not a replacement for the production application. It rebuilds the
presentation layer around one idea. Diagnostic Odyssey's scientific boundaries become the product's
visual grammar instead of its disclaimers:

| Material | Meaning | How it behaves |
| --- | --- | --- |
| **Black print** (serif) | Reviewed evidence | Opens its source. It cannot be dragged, typed into or changed. |
| **Black print in a double-ruled frame** (mono) | West Virginia state context | Context about where a pilot would run. Never Long COVID data, never mixed with national figures. |
| **Your colour, underlined** | An assumption you set | Drag to scrub, use the arrow keys, or open the editor. The production validator decides what applies. |
| **Your colour, boxed "="** | A result worked out from your assumptions | Shows its working on hover or focus. Produced by the scenario engine. |
| **Dashed blank** | Not known | Explains why it is blank. Some blanks can become local data requests. |

The information architecture is the same idea, in four tabs: **Known** (evidence), **Assumed** (Strategy Lab),
**Unknown** (data requests and standing blanks) and **Brief** (the Planning Brief).

## What is real here

The prototype adds no scientific logic of its own. It imports, without copying:

- **Reviewed artifacts.** The reviewed national MEPS artifact and the West Virginia local-context
  artifact, loaded and validated by the application's own loaders (`apps/web/src/data/reviewedArtifact.ts`,
  `reviewedLocalContext.ts`). Every figure is formatted by the application's own formatters.
- **Calculation packages.** `@diagnostic-odyssey/scenario-engine`, `contracts`, `acquisition-hints` and `brief-core`.
- **Pure workspace-data modules from `apps/web/src/data`:**
  - the Strategy Lab presets and draft validation
  - the sensitivity values
  - the capacity threshold
  - the sensitivity and national-finding request templates
  - the local-context selection rules
  - the saved-scenario library
  - the single Planning Brief composer, `composePlanningBrief`

The one file that reaches into production code is `src/model/app.ts`. The Vite build fails if any bundled
module comes from outside an explicit allow-list.

The Brief's JSON is `serializeBriefJson(composePlanningBrief(…))` for the same sources the production
workspace would pass. The local qualification drives the real application and this prototype through the
same actions and compares the two JSON companions.

## Prototype simplifications (not proposals for production)

- **Saved versions** use the production library in its default tab-only scope. Rename, duplicate, compare
  and keep-on-this-device are not rebuilt.
- **An experimental link** carries only the eight numeric planning inputs of a synthetic sketch. No names,
  requests or selections go into a URL.
- **Parked capabilities** are listed with their intended homes on the Unknown page under "Not built in this
  prototype". They include the unreviewed county map, Candidate A, Synthesis, Strategy AI Studio, Present and
  acquisition hints.

## Run it

Node 22 and an `npm ci` at the repository root (the prototype adds no dependencies):

```bash
cd prototypes/working-plan
npm run dev            # http://127.0.0.1:5280
npm run build          # dist/: external JS, CSS and fonts, compatible with the production CSP
npm run build:offline  # also writes dist-offline/working-plan.html, one self-contained file that opens from disk
npm run typecheck
npm test               # number fidelity, engine parity, Brief composition, copy guard, containment
```

## Vercel Preview (candidate branch only)

On the preview candidate branch, `apps/web/vercel.json` gains three keys and nothing else:

- `buildCommand` runs `scripts/build-for-vercel.mjs`. It builds this prototype with the repository's own
  Vite and refuses Production builds.
- `outputDirectory` points at that build.
- A redirect sends `/api/*` back to the prototype, so no serverless function is reachable from the Preview.

The security headers are unchanged. The prototype makes no network requests, sends no telemetry and calls
no AI service.

Fonts are self-hosted under the SIL Open Font License 1.1 (see `licenses/`): Source Serif 4, Atkinson
Hyperlegible Next and Atkinson Hyperlegible Mono.
