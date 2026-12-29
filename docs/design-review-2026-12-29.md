# Design review, December 29, 2026

One pass over the whole site: brand, layout, type, colour and wording. **Nothing about how the product works changed.**
Every control, route, figure and export behaves as before. Changes that would alter behaviour are listed
[below](#functional-changes-to-consider) for the owner to decide.

## The idea

The product's strongest claim is that it never mixes what is known, what is assumed and what is missing. The design now
says that with one device, the line:

| State | Line | Where it appears |
| --- | --- | --- |
| Known | Solid | Logo, opening figure, share image, reviewed evidence |
| Assumed | Dashed or hatched, violet | Logo, opening figure, share image, pilot inputs |
| Unknown | Dotted or open | Logo, opening figure, data requests |

## Rules

1. **Say it once.** A label above a heading stays only if it adds something. Labels that repeated the navigation or the
   heading are gone.
2. **Violet means an assumption.** It no longer colours section labels, focus rings or decoration.
3. **Answer first.** A page opens with its figures. Where the data came from, and when, follows the records.
4. **Plain words lead; the exact definition is one click away.** The Burden page opens with what the page is about. The
   survey definition of the cohort is the first entry in *Methods & Limits*.
5. **Flat surfaces.** No gradient washes, grid overlays or card inside a card. A box means one object.
6. **Shape has meaning.** Buttons and fields are rounded rectangles. A pill is a status.
7. **"You are here" looks the same everywhere:** ink and an underline, in the header and in the stage bar.
8. **Two typefaces.** Newsreader for titles and figures, Plus Jakarta Sans for everything else. Monospace is only for
   keyboard keys and text meant to be copied.

## Problems fixed along the way

- Words ran together at small sizes on standard-density screens. A font-rendering setting caused it.
- The opening figure said inputs are "never blended" while its lines crossed, and its dashed line rendered solid.
- On the landing page, the interval charts and preview bars did not fill their row, so the scale labels did not line up
  with the scale.
- "18,000 pm" is now "18,000 person-months".
- Landing content sat 20 px to the right of the header.

## Functional changes to consider

None of these is done. Each would make the product simpler to use, but each changes behaviour, so each needs a decision.

| # | Change | Why |
| --- | --- | --- |
| 1 | Open the first group of records on Burden and Local context | Both pages show only closed rows, so the evidence is hidden behind a plus sign |
| 2 | Remove the domain filter on Burden | It repeats *Medical*, *Administrative time* and *Human & distress* in the bar above it |
| 3 | Replace *Focus / Overview* with one *Expand all* button | The two words do not say what they do |
| 4 | Remove *Show Strategy AI Studio* and its link from the Brief | *Strategy AI* is already beside *Brief* in the bar. A checkbox that shows a link is a control for a control |
| 5 | Give Strategy Lab one set of tabs | The bar at the top and the tabs further down list the same sections |
| 6 | Remove the line under each slider that repeats its value | The value is shown in the field, by the slider and again in words. Screen readers need the words, so they would stay for them |
| 7 | Do not preselect all 34 local indicators for the Brief | A Brief that includes everything has not been edited. Start with a short reviewed set |
| 8 | Shorten the landing page to four sections | It has seven. The strategy preview and the AI handoff demo repeat pages one click away |
| 9 | Remove the "Layer 03 of 03 active" badge on the landing page | It describes the animation, not the evidence |

Suggested order: 1, 4 and 6 are small and safe. 2, 3 and 5 are best done together. 7 changes what an export contains, so it
needs the most care.

## Not changed

- **Scientific wording** on measures, intervals, limitations and guardrails, except where listed above.
- **Page titles**, because browser tests and links rely on them.
- **Boardroom mode** layout. It follows its own [specification](specs/boardroom-mode.md) and picks up only the shared type
  and colour rules.
