# Product development, phase 3 (January 1, 2027)

**Status: experiment. Not merged, not in production.** Two branches: `exp/product-phase3-20270101` holds everything, and
`feat/evidence-in-view-20270101` holds only the improvements you approved. What I need from you is under
[Decisions](#decisions).

## The short version

- **You were right about the two designs I dismissed.** *Strategic Atlas* (November 24) and *Stage bar* (December 11) have the
  best composition the live site has had. My redesign of December 29 took out what made it work. Both are restored.
- **What I would put forward** is one homepage in two moods. It draws every record the product holds as a line and lets the
  lines arrive at a finished page. *Night voyage* is the dark version and *Confluence* the light one.
- **The approved improvements** are on a branch of their own. You can release them without choosing a design.
- **Strategy Lab's order was sound, but its guarantee was not.** I fixed the guarantee and replaced the rule with a better one.

## See it

| | |
| --- | --- |
| Compare all eleven designs | [/designs](https://diagnostic-odyssey-2msk5ckav-northern-medical-center.vercel.app/designs) |
| The two I recommend | [Night voyage](https://diagnostic-odyssey-2msk5ckav-northern-medical-center.vercel.app/?design=voyage), [Confluence](https://diagnostic-odyssey-2msk5ckav-northern-medical-center.vercel.app/?design=confluence) |
| The restorations | [Strategic Atlas](https://diagnostic-odyssey-2msk5ckav-northern-medical-center.vercel.app/?design=atlas), [Stage bar](https://diagnostic-odyssey-2msk5ckav-northern-medical-center.vercel.app/?design=stage) |
| The new idea | [Marked page](https://diagnostic-odyssey-2msk5ckav-northern-medical-center.vercel.app/?design=page) |
| Strategy Lab | [The route](https://diagnostic-odyssey-2msk5ckav-northern-medical-center.vercel.app/lab/route) |
| Only the approved improvements | [Burden](https://diagnostic-odyssey-8510e7glm-northern-medical-center.vercel.app/burden), [Local context](https://diagnostic-odyssey-8510e7glm-northern-medical-center.vercel.app/local-context) |
| Old versions, still working | [The archive](https://diagnostic-odyssey-qlvg4c322-northern-medical-center.vercel.app) |

All need your Vercel sign-in. Choosing a design stays on your browser until you press *Stop comparing*.

## 1. What I missed last time

I rated both designs by their picture and called it "the wavy lines". The picture was only part of it.

| | |
| --- | --- |
| ![Original, November 24](design-history-20261231/h17-first.webp) Strategic Atlas, rebuilt from `5b81f5f` | ![Restored](product-phase-3-20270101/atlas-first.webp) Restored over today's application |
| ![Original, December 11](design-history-20261231/h19-first.webp) Stage bar, rebuilt from `654c92f` | ![Restored](product-phase-3-20270101/stage-first.webp) Restored over today's application |

**What changed on December 29**

| | November 24 to December 29 | Since |
| --- | --- | --- |
| Headline | Centred, *really cost us?* in blue italic | Left, one weight, one colour |
| Curves | Three, crossing twice, arriving apart | Four in parallel, never meeting |
| Depth | Soft light behind the headline, a band behind the curves | Flat |
| Lines | The assumption looked as solid as evidence | Solid, dashed and dotted mean known, assumed and missing |

Only the last row was an improvement. The November code meant the assumption to be dashed; a mistake in the drawing made it
solid. The restorations keep the curves point for point and draw that line dashed.

**Two earlier designs, used as references**

- **Atelier Atlas** (November 23). Its route crosses the whole dark screen with room around it, under a six-word headline.
  *Night voyage* takes that. It leaves the terracotta and gold you ruled out, and the promise to "lower the hidden cost of
  care".
- **Strategic Atlas, first version** (November 23). On that day you asked for "the animated burden-to-brief journey in the
  first viewport, not below a scroll". It had that, and the release a day later did not. Both new homepages do.

## 2. The new designs

| | |
| --- | --- |
| ![Night voyage](product-phase-3-20270101/voyage-first.webp) **Night voyage** (hybrid, dark) | ![Confluence](product-phase-3-20270101/confluence-first.webp) **Confluence** (hybrid, light) |
| ![Marked page](product-phase-3-20270101/page-first.webp) **Marked page** (new) | ![Covering the guesses](product-phase-3-20270101/page-known.webp) *Marked page* with the guesses covered |

- **Every line is a record.** 21 national estimates, 34 West Virginia indicators, 8 pilot assumptions and 4 open questions.
  Point at a line, or use the buttons, and it reads itself out with its interval. A withheld estimate loses its line.
- **Night voyage** makes the climbing route real. Loose records lie around it and join at the stage that gathers them, so it
  grows as it goes.
- **Confluence** makes the November curves real. National and local evidence cross, are read together, and part again.
- **Marked page** opens on what a visitor would leave with: one page, every claim underlined by how well it is known. *Only
  what is known* covers the rest. I know of no quicker way to show what the product is for.
- **The two hybrids end at that page.** Their lines arrive at it, just below the first screen.
- **A pilot is one chapter of five.** The others are what is known, what is known here, what is missing, and AI and other
  conditions. The homepage is about a third shorter than today's.
- **The same lines mark every page.** The navigation and page titles carry the solid, dashed or dotted line of their stage.

On a phone: ![Night voyage](product-phase-3-20270101/voyage-phone.webp) ![Confluence](product-phase-3-20270101/confluence-phone.webp) ![Marked page](product-phase-3-20270101/page-phone.webp) ![Strategic Atlas](product-phase-3-20270101/atlas-phone.webp) ![Stage bar](product-phase-3-20270101/stage-phone.webp)

In dark mode: ![Confluence, dark](product-phase-3-20270101/confluence-dark.webp) ![Strategic Atlas, dark](product-phase-3-20270101/atlas-dark.webp)

### Rankings

I wrote mine down first. Then an AI reviewer ranked screenshots marked only with letters, without knowing names, dates or
authors. The review you sent covers the six designs that existed then.

| | Mine | Blind reading | The review you sent |
| --- | --- | --- | --- |
| Night voyage | 2 | **1** | |
| Marked page | 3 | 2 | |
| Confluence | **1** | 3 | |
| Stage bar | 4 | 7 | |
| Strategic Atlas | 5 | 8 | |
| Midnight route | 6 | 4 | **1** |
| Channel | 7 | 6 | 3 |
| Clarity | 8 | 9 | 2 |
| Midnight sentence | 9 | 10 | 4 |
| Plain sentence | 10 | 11 | 5 |
| Current | 11 | 5 | 6 |

- **Where both new lists agree.** *Night voyage*, *Marked page* and *Confluence* take the first three places.
- **I now put Night voyage first.** The blind reading is right that its picture explains itself and *Confluence*'s has to be
  explained. I still prefer *Confluence* in light mode, which is why I recommend both.
- **I changed my mind about the sentence.** Last time I put *Midnight sentence* first. The review you sent is right: a
  homepage that opens on a pilot's numbers sells a calculator.
- **Where I disagree with that review.** *Midnight route* looks like a platform, but its route is a drawing of the menu.
  *Night voyage* keeps its atmosphere and gives the route something to say.
- **Where I disagree with the blind reading.** It put today's homepage above both restorations, because today's lines are
  labelled more plainly. It did not know that you liked the older ones. Your eye counts for more here than either of ours.

### What the blind reading changed

It found real faults, and I fixed these before the version you will see:

- **The headline.** "What does chronic illness really cost us?" promises a cost caused by illness. The data cannot give one.
  *Confluence* now asks "What do we really know about chronic illness?", which its picture answers. The restorations keep
  the November words, and so does the live site.
- **"A decision you can defend"** became "a decision you can explain". No evidence here shows that care navigation helps.
- **Thick bands.** A note now says that thickness counts records and does not rank evidence.
- **24.5 hours.** The median, 3 hours, is now said with the mean and not beneath it.
- **6.8 million** is called an estimate. The memo is labelled an example, and every guess in it is marked.
- **On a phone,** no line crosses a band it is meant to stay apart from.

It also found wording on the live site that I did not change: "Edition 01 proves the method" claims too much, and "exposure
difference, 18,000 person-months" can be read as an effect.

### For the audiences you named

| | What the new homepages do | What is still missing |
| --- | --- | --- |
| **Government** | Say who it is for. Show the page an official would hold. Claim no effect, saving or local case count | A named agency's own question worked through |
| **Research partners** | Open every record with its interval and limits. Treat gaps as part of the product | A way to offer an estimate for review |
| **Commercial use** | Show a platform with one live edition and four planned | Proof that one organization decided something with it |
| **AI-assisted analysis** | Say what is handed over and that you send it yourself | A handoff that returns with its claims still marked |
| **Other conditions** | The pictures redraw from whatever records are loaded. A few labels still name West Virginia and the MEPS survey | A second reviewed edition |

"Research partners" on the homepage is new wording. The October site named health departments and Medicaid programs only.

## 3. The approved improvements

![Burden](product-phase-3-20270101/confluence-burden.webp) ![Local context](product-phase-3-20270101/confluence-local-context.webp)

On `feat/evidence-in-view-20270101`, three commits on top of `main`, for every design and without a switch:

- **Burden** opens with its measures in view. Sixteen of the 21 draw their interval. The other five share no scale with
  anything, so they give it in words; the three time questions are among them.
- **Local context** leads with six figures. Each Census figure names its own population and its 90% margin.
- **Administrative time** has one headline: 24.5 annualized hours on paperwork and navigation. It is called a mean and shows
  its median, because the mean is above what three quarters of people reported.
- **27.5 hours on bills and insurance** stays under its own name, with a note that the two cannot be added.

No reviewed value changed. The downloaded Brief is the same as `main`'s.

## 4. Strategy Lab

![The route with its plan as scenario controls](product-phase-3-20270101/lab-route-controls.webp)

**New on the route**

- **Scenario controls in place.** The plan can be a sentence or six sliders with presets and totals. Both edit one plan.
- **In every candidate, Strategy Lab opens on the route.** Today's controls are its second view, with every section listed.
- **Each limit says what it leans on.** "More than about 15,000 eligible people would break the plan" stands whatever the other
  answers are. "Less than 80% staffed" moves with them. Before, the page worded them alike.
- **Why this order** opens the numbers, says which are exact, and tests how easily the first question changes.

### What is exact, and what is not

| | Status |
| --- | --- |
| Whether a plan holds at a given set of answers | **Exact** arithmetic, in whole people and places |
| The two bands, and every limit | **Exact** for that arithmetic. Each term only gets easier or harder as an answer rises, so a limit can be found and not searched for |
| "No answer leaves more than this undecided" | **Was not exact.** It came from nine evenly spaced answers and the best guess. Now it is, to within 0.05 points |
| Which question to ask first | **A rule of thumb**, before and now |

**Missed worst cases.** I compared the nine samples with an exact search on 403 plans: the three presets and 400 made-up
ones.

- In 19% of questions the worst answer lies inside the range, more than a point worse than at either end.
- Nine samples missed it by more than a point in 3% of questions, and by 28 points in the worst case. There, one more dollar per
  person pushes the plan over budget, and the sampling stepped over that point.
- It never led to a first question that was worse by even one point. The order was sound; the promise beside it was not.

The new search cannot step over anything. Knowing only that an answer lies between two values leaves at least as much
undecided as any single answer between them, so a stretch can be ruled out as a whole. It goes down to one person, place or
cent, and takes about 10 milliseconds on average, half a second at worst.

**The old promise was often empty.** "Leaves the least undecided" guaranteed almost nothing in 23% of plans, and nothing at
all in 14%. In the example plan the best first question can still leave 24.3 of 25 points open. The page now says so.

**A better rule.** I compared rules by how many questions each needed before the verdict was settled, on 152 plans, with five
ways of drawing the answers.

| Answers drawn | Old rule | **New rule** | Best first question, in hindsight | Always eligibility, staffing, cost |
| --- | --- | --- | --- | --- |
| Evenly | 1.54 | **1.49** | 1.47 | 1.85 |
| Near the best guess | 1.60 | **1.56** | 1.54 | 1.93 |
| Near the ends | 1.50 | **1.47** | 1.46 | 1.81 |
| Towards the low end | 1.44 | **1.38** | 1.35 | 1.74 |
| Towards the high end | 1.59 | **1.55** | 1.52 | 1.92 |

- **The new rule** asks first what would settle the plan by itself over the widest stretch of its range. A tie goes to the
  question closest to breaking the plan.
- **The gain is small,** about 3%, but it shows up in every test. Any sensible order beats a fixed one by far more.
- **It is about as steady.** When the ends of every range move by up to a tenth, the first question changes in 3.2% of cases,
  against 3.8% before. At a twentieth it is 2.0% against 1.3%. *Why this order* runs such a test on the plan at hand.
- **It agrees** with the old rule on the first question in about four of five plans, and with "least open on average" in 93%.

**What the rule still cannot do.** It looks one question ahead. It counts every part of a range alike, which is a choice and
not evidence. It takes an answer to match your best guess when it ranks the next, although in two thirds of plans the second question
depends on the first answer. And it does not know which answers are cheap to get.

**What I would try next:** let a planner say how hard each answer is to get, and rank what it settles against that. And
re-rank as soon as an answer is being tried, not only once it is recorded.

## 5. What I recommend

| | |
| --- | --- |
| **Adopt** | The approved improvements, now, from their own branch. Then *Night voyage* and *Confluence* as one homepage, chosen by the visitor's dark or light setting. They share a structure and end at the same page. They still need one headline between them, and I would use *Night voyage*'s |
| **Combine** | *Marked page* belongs inside that homepage, where it already is. The lines for known, assumed and missing belong on every page |
| **Restore** | If you want the November homepage back exactly, take *Stage bar* over *Strategic Atlas*. It is the same picture, and it names the product instead of one condition |
| **Defer** | *Channel*'s figure on a first screen. It is at its best in Strategy Lab, and both homepages show it further down |
| **Reject** | Opening on a pilot's numbers, a route that only draws the menu, and "what does chronic illness really cost us?" as the long-term headline |

**Look at two first:** *Stage bar* and *Night voyage*. If *Stage bar* is the one you remember, *Confluence* is how I would
take it further.

## 6. Risks

- **Scientific.** A handsome picture of 67 records can suggest more knowledge than there is. Most of the local lines are
  counts of shortage designations. The note helps; it does not remove the risk.
- **Product.** No planner or official has tried any of this. All reviewers so far were AI agents.
- **Design.** *Night voyage* is a dark first screen in an application that is otherwise light. Its header stays dark on every
  page; the pages below follow the visitor's theme.
- **Method.** The made-up plans behind the numbers above were mine. Real plans may be easier or harder.
- **Maintenance.** There are now ten candidates. Once you choose, the rest should go, with the comparison page and about 6.5 MB
  of pictures.

## 7. What changed

| | |
| --- | --- |
| **Approved branch** | `BurdenPage`, `BurdenMeasureList`, `LocalContextPage`, `headlineFindings.ts`, their styles and tests |
| **Strategy Lab** | `lab/model/route.ts` (exact worst case, new rule), `routeWords.ts`, `ScenarioControls.tsx`, `WhyThisOrder.tsx`, `RoutePage.tsx` |
| **Designs** | `design/records.ts` and `strands.ts` (the records and their lines), five homepages in `design/homes/`, `platform.css`, `skins.css` |
| **Shared files** | `OverviewPage` can take another first screen. `AppShell` and the bar below it can open Strategy Lab on the route. Neither does anything for an ordinary visit |
| **Not touched** | Reviewed evidence and its gates, the scenario engine, exports, API functions, security headers, GitHub and Vercel settings, `main` |

**Existing tests that changed**

- `guided-workspace`: one check said Burden opens without bars. That is what you asked to reverse. It now checks all 21 rows,
  all 16 bars, and that *Focus* still folds them.
- `security-headers`: it opened a group by clicking it. Now it clicks only if the group is closed.
- `route-and-designs` and `lab-route`, both from the experiment, follow the new rule and the open Burden page.

## 8. Checks

Run on `ea8b2b4`, on the cluster. Later commits change documentation, and one sentence in the design gallery.

| Check | Result |
| --- | --- |
| Types, lint, unit, tooling, characterization, artifacts, doc links, build, repeated build, Python, R | Pass. 761 unit tests, 16 more than in phase 2 |
| Unit tests with the network off, and with coverage | Pass. 94.6% of lines covered |
| The experiment's browser suite | 67 of 67 |
| WCAG A and AA, automated | Pass for seven main pages in all ten candidates, light and dark, on phone and desktop |
| Existing browser suites | All pass except the one below |
| Planning Brief downloads compared with `main`, six stages | JSON identical byte for byte, and the same text in the PDFs |
| CI's four feature combinations, with every PDF page checked | Pass |
| Firefox, and the production security policy | Pass on the new pages and every candidate |
| Production build | No page, picture or style from this work. Two names and an inactive switch remain. The main script is about 1 kB larger than in phase 2, approved improvements included |
| The approved branch by itself | All gates, eleven browser suites and the security suite pass on `3a2a808` |
| `main` and the live site | Unchanged |

**Not run, or not clean**

- **GitHub's own checks** start when a pull request opens.
- **The Previews** built, but need your sign-in, so I tested the same code locally.
- **`acquisition-hints`:** 6 of 12 checks fail because its test page never appears. The same 6 fail on `main`.
- **Not run:** Safari, a screen reader, the candidate-evidence workflows, and anything that calls a live AI model.

## Decisions

1. **Which first screen?** I recommend *Night voyage* in dark mode and *Confluence* in light mode, under one headline. If you
   want only one, take *Night voyage*. If you would rather have November back as it was, take *Stage bar*.
2. **May the approved improvements go to a pull request on their own?** They wait for nothing else. You would need to open it;
   I cannot from here.
3. **May the homepage say "research partners"?** It is an ambition today.
4. **Should the live headline change?** "What does chronic illness really cost us?" promises more than the data can show, in
   every version that uses it.
