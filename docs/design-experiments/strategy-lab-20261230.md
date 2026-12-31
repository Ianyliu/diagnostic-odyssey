# Strategy Lab concepts, December 2026

**Status: experiment. Not merged, not in production.** Six working concepts and one overview that joins them, on
`exp/strategy-lab-campaign-20261230`. Nothing here is approved for release; the decisions are in
[What needs your decision](#what-needs-your-decision).

## The short version

- **The idea.** Strategy Lab puts all its inputs side by side. Some are **choices** (places, budget). Others are
  **unknowns** (how many people come forward). Two of its presets, *Regional Navigation Program* and *High-Demand Stress
  Test*, have the same places and costs and differ only in the unknowns. The concepts keep the two apart and add a third
  kind of number, the **promise**: what has to hold for the plan to count as working.
- **What that buys.** Strategy Lab says the default plan serves 3,000 people for $1.2 million. The overview says how far that
  plan can bend. With an example promise, it holds from 12.5% to 31.3% turnout and breaks outside. The promise is invented;
  yours would give other limits.
- **Recommendation.** Take the **overview** as the next Strategy Lab. Fold *Month by month* and the replies from *Challenge*
  into it. Move the review points from *Commitment* into the Planning Brief. Explore *Find out first* further, because
  recording what you learned, and what it changed, is what would set this product apart.

## See it

| | |
| --- | --- |
| Preview | [diagnostic-odyssey-32y28vb49](https://diagnostic-odyssey-32y28vb49-northern-medical-center.vercel.app/lab), built from the final code. Sign in to Vercel first |
| Locally | `npm ci && npm run build`, then `(cd apps/web && ../../node_modules/.bin/vite preview)`, and open `/lab` |
| In the app | Strategy Lab, then *Before you commit*. The bar under the header lists all six, with today's Strategy Lab first |

Local and Preview builds include the concepts. A production build leaves them out completely unless
`VITE_STRATEGY_LAB_CONCEPTS=on` is set.

![The overview: the limits map, five more answers, and the plan beside them](strategy-lab-20261230/overview-desktop.jpg)

## What was built

All seven share one plan, which starts as the scenario applied in Strategy Lab, so the same case can be compared
everywhere. Each page opens with its answer, has one main figure, and works by mouse, touch or keyboard.

| | Question | What it adds that Strategy Lab does not have | Screens |
| --- | --- | --- | --- |
| **Today: Strategy Lab** `/pilot` | What does the plan add up to? | The baseline. Unchanged except for one link | [desktop](strategy-lab-20261230/0-strategy-lab-today-desktop.jpg) · [mobile](strategy-lab-20261230/0-strategy-lab-today-mobile.jpg) |
| **Overview** `/lab` | All six, at once | One figure, five more answers and the inputs together. Change a number and everything follows | [desktop](strategy-lab-20261230/overview-desktop.jpg) · [mobile](strategy-lab-20261230/overview-mobile.jpg) |
| **1. Limits** `/lab/limits` | When does this plan stop working? | A map of every combination of places and turnout that keeps the promise, with your uncertainty drawn across it | [desktop](strategy-lab-20261230/1-limits-desktop.jpg) · [mobile](strategy-lab-20261230/1-limits-mobile.jpg) |
| **2. Find out first** `/lab/first-question` | What should we find out first? | Ranks the unknowns by how much each settles the decision. Takes in an answer, with its source, and records what it changed | [desktop](strategy-lab-20261230/2-find-out-first-desktop.jpg) · [mobile](strategy-lab-20261230/2-find-out-first-mobile.jpg) |
| **3. Month by month** `/lab/calendar` | Will people have to wait? | Time. Strategy Lab compares yearly totals only | [desktop](strategy-lab-20261230/3-month-by-month-desktop.jpg) · [mobile](strategy-lab-20261230/3-month-by-month-mobile.jpg) |
| **4. Challenge** `/lab/challenge` | What would it take to break this? | An opponent, by search and not AI, that finds the fewest things that must go wrong, and asks what you do about it | [first round](strategy-lab-20261230/4-challenge-first-round-desktop.jpg) · [resting point](strategy-lab-20261230/4-challenge-resting-point-desktop.jpg) · [mobile](strategy-lab-20261230/4-challenge-first-round-mobile.jpg) |
| **5. What it can teach** `/lab/learning` | What could this pilot teach us? | Treats the pilot as a measuring instrument: how small a change could it detect? | [desktop](strategy-lab-20261230/5-what-it-can-teach-desktop.jpg) · [mobile](strategy-lab-20261230/5-what-it-can-teach-mobile.jpg) |
| **6. Commitment** `/lab/commitment` | What exactly are we agreeing to? | Review points agreed in advance, and a one-page record that keeps known, assumed and unknown apart | [desktop](strategy-lab-20261230/6-commitment-desktop.jpg) · [mobile](strategy-lab-20261230/6-commitment-mobile.jpg) |

### Two-minute walkthroughs

Start from a fresh tab each time.

1. **Overview.** Drag the black handle on the map from 3,000 places down to 2,000. The upper limit falls from 31.3% to 20.8%,
   and *Will people have to wait?* turns to yes.
2. **Limits.** Read the note under the map. At 35% turnout you need at least 3,360 places; at 10%, more than 1,800 costs too
   much per person. No number of places covers the whole range.
3. **Find out first.** Choose *I have an answer* under *How many people are eligible?* Enter 11,000 to 13,000, pick a source,
   and save. The page says eligibility can no longer break the plan by itself. The doubt over all four unknowns together does
   not fall, and the page says why.
4. **Month by month.** Choose *Built up over four months*. The yearly total still says everyone fits. The calendar says 375
   people are still waiting at the end, and the upper limit drops to 27.3%.
5. **Challenge.** Answer each challenge with *Find out before you start* or *Watch for it*. After four, no single thing breaks
   the plan any more, if what you still have to confirm turns out well. The page also says that nothing has changed until then.
6. **What it can teach.** Compare the rows. Twice as many people costs about $1,050,000 more and sharpens the pilot by less
   than a point. Twice as many sites sharpens it from 13 points to 9.
7. **Commitment.** Enter 300 people by month 3. It says 75 below the corridor, review the plan. Then download the draft.

## The same four cases, side by side

Example ranges and promise. *Regional Navigation Program* is the default plan, so it has no column of its own.

| | Default plan | Default, built up over four months | Focused Clinic Pilot | High-Demand Stress Test |
| --- | --- | --- | --- | --- |
| **Strategy Lab today** | 3,000 served, no gap, $1.2M | the same; it has no calendar | 600 served, no gap, $252,000 | 3,000 served, gap 3,300, $1.2M |
| **Limits** (turnout) | works from 12.5% to 31.3% | 12.5% to 27.3% | 12.5% to 18.8% | 8.3% to 20.8%; the plan expects 35% |
| **Find out first** | turnout or cost | turnout and eligibility together | turnout, eligibility and staffing together | turnout |
| **Month by month** | no wait | 375 still waiting at the end | no wait | 3,300 still waiting at the end |
| **Challenge** | one thing is enough | one thing is enough | one thing is enough | already broken as planned |
| **What it can teach** | 13 points | 14 points | 16 points | 13 points |
| **Commitment**, month 3 | review outside 375 to 937 | 375 to 820 | 125 to 187 | 375 to 937; the plan expects 1,575 |

The last column shows the difference best. Strategy Lab reports a gap of 3,300. The concepts add that the plan fails its
own promise before anything goes wrong, and at what turnout it would work.

## Rankings

Three rankings. The reviewers were two other AI agents that had not built any of this, and each reviewed it several times. The
scientific reviewer was never shown mine. The product reviewer gave this order before seeing mine, then saw mine in a draft of
this report and kept its own. Both confirmed their order after the last round of fixes, and neither found a reason not to show
you this as an experiment. The scientific reviewer checked the final code, `c782756`; the product reviewer checked everything
but its last three small fixes.

| | Mine | Product and design reviewer | Scientific reviewer (defensibility only) |
| --- | --- | --- | --- |
| 1 | Overview | Overview | Limits |
| 2 | Limits | Limits | Challenge |
| 3 | Find out first | Commitment | Month by month |
| 4 | Commitment | Find out first | Commitment |
| 5 | What it can teach | Month by month | What it can teach |
| 6 | Month by month | Challenge | Find out first |
| 7 | Challenge | What it can teach | |
| 8 | Strategy Lab today | Strategy Lab today | |

Scores from 1 to 5, mine first and the product reviewer's second. *Simple* means simple to learn and maintain. The order is a
judgment, not a sum: usefulness and differentiation count most, and nothing scientifically unsound can rank high.

| | Different | Useful | Looks | Sound | Fits the workflow | Simple | Best argument against this place |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Overview | 5 / 5 | 5 / 4 | 4 / 4 | 4 / 4 | 4 / 3 | 3 / 3 | The five rows below the map are partly a menu |
| Limits | 5 / 5 | 5 / 4 | 4 / 4 | 5 / 4 | 4 / 4 | 3 / 3 | The shape needs a moment to learn, and the table below it says the same faster |
| Find out first | 5 / 5 | 4 / 4 | 3 / 3 | 3 / 3 | 4 / 4 | 2 / 2 | Its order depends on how wide you draw your ranges |
| Commitment | 4 / 4 | 5 / 5 | 3 / 3 | 4 / 4 | 3 / 3 | 3 / 3 | It is a second Planning Brief |
| What it can teach | 5 / 4 | 4 / 3 | 4 / 4 | 4 / 3 | 2 / 2 | 2 / 2 | It needs a statistician, and most planners will not open it |
| Month by month | 3 / 3 | 4 / 4 | 4 / 4 | 4 / 4 | 3 / 3 | 4 / 4 | It is really an input, not a destination |
| Challenge | 4 / 4 | 3 / 3 | 3 / 3 | 4 / 4 | 3 / 3 | 3 / 3 | It is Limits again, asked as questions |
| Strategy Lab today | 1 / 1 | 2 / 2 | 2 / 2 | 4 / 4 | 5 / 5 | 3 / 3 | It is the only one wired to the Brief, and it is proven |

**Where I disagree with the product reviewer.** I score my own work a little higher than they do, which you should discount. They
put *What it can teach* last of the new pages. I put it above *Month by month* and
*Challenge*, because it is the only concept that catches the most expensive mistake: running a pilot that could never have
shown anything.

**What failed along the way.** The first version contradicted itself: the calendar said 374 people never start while the
commitment said 3,000 are served. It made extra places free, called turnout unimportant on a shipped preset, and misread
statistical power. The two reviewers found these; my tests had not. Later versions still had a wrong cost, a figure that
changed when options were compared, and calendar edits that could not be undone. All are fixed, and each now has a test.

## Recommendation

| | What | Why |
| --- | --- | --- |
| **Combine** | Overview, Limits, Month by month and the replies from Challenge, as one page that replaces the Strategy Lab form | They share one calculation. As separate tabs they look like more than they are |
| **Move** | Review points, conditions and accepted risks, from Commitment into the Planning Brief | A second document will drift from the first |
| **Keep separate** | What it can teach, as an optional check linked from the Brief | Different question, different reader |
| **Discard** | The separate tabs, the rounds in Challenge, and the comparison of options | The comparison also strains an accepted rule; see below |
| **Explore further** | Find out first, joined to Data requests | The largest opportunity here |

**The major opportunity outside the product today** is closing the loop. A range would name its source. A data request would
go out, its answer would narrow the range on the map, and the Brief would record what changed the decision. After launch,
the monthly counts would land on the same figure. This experiment does the middle step, inside one browser tab. The rest
needs saved state and new kinds of data request.

## The six earlier concepts

From `design/strategy-lab-six-concepts-20261113`.

| Earlier concept | What happened to it |
| --- | --- |
| Brief: "What would we need to know?" | Became *Find out first*, with an answer that is calculated and not written in advance |
| Terrain | Dropped. Its map showed no data |
| Investigations | The evidence, assumption and gap split lives on in *Commitment* |
| Moves | Became the replies in *Challenge*, which change real numbers |
| War Room | Its slot arithmetic became *Month by month*. The game board was dropped because positions on it meant nothing |
| Decision Record | Became *Commitment*, with limits that follow from the plan |

Not built, only considered: saving the lab between sessions, new kinds of data request, a cost for comparison sites, people
giving up while waiting, and repeat visits.

## Scientific and security boundaries

- **Quantities for a given plan come from the existing scenario engine.** Timing can only lower the number served, never raise
  it.
- **New calculations** are the limits, the search for the fewest failures, the count of combinations, the monthly queue, the
  smallest detectable difference, and how running cost changes when you consider a larger or smaller plan. Each page says how
  to read its own and what it leaves out.
- **Counts are not probabilities.** Where the lab counts combinations, it says so beside the number.
- **Reviewed evidence is quoted in one place,** the *What we know* line in Commitment, with its interval, source and reading
  rule. No calculation uses it, and an unreleased estimate is never shown.
- **Examples are labelled, number by number,** until you change or keep them, on the page and in downloads.
- **Nothing leaves the browser.** No network calls, no storage and no AI. Everything is cleared on reload.
- **The Planning Brief changes only on a click:** *Use this plan in Strategy Lab* or *Create a data request*. A browser test
  compares the Brief before and after lab edits.

### Known limits

- The smallest detectable difference assumes sites of equal size and has not been checked by a statistician. The 13 points
  rests on an example value for how alike people at one site are. At a less favorable value it is 20.
- It also needs six comparison sites, whose people and cost are not in the plan.
- Early counts vary by chance, so a small pilot can leave the corridor in month 3 for no real reason. The page says so but does
  not measure it.
- Changing the length of the pilot does not change turnout or cost, only how much a slow opening loses.
- The queue assumes nobody gives up and nobody needs a second place.
- *Find out first* counts every combination equally, and a near miss counts as much as a disaster. A good answer can therefore
  leave its measure of doubt unchanged, which is awkward for the feature I most want to build on.
- The recognition window is not used. It sets person-months in Strategy Lab, not whether the plan can run.
- When the best guess sits almost on a limit, a limit kept from *Challenge* can round to just past it, such as 21.7% against a
  best guess of 21.8%. The reviewer saw this in 2 of 1,340 random games.
- The default ranges, promise, timing, cost split and measurement plan are invented examples.

## Checks

All run on the final code, `c782756`, on the cluster. The baseline, `c1ca8af`, passed the same gates before any change.

| Check | Result |
| --- | --- |
| `npm run check`, every step of it: types, lint, unit, tooling, characterization, bakeoff, artifacts, doc links, build | Pass. 719 unit tests, up from 662; no existing test changed |
| `npm run check:full` extras: Python, R, repeated build | Pass |
| Unit tests with the network off, and with coverage | Pass. 94.5% of lines covered |
| New browser suite for the concepts | 21 of 21. Four widths, both themes, WCAG A and AA, keyboard and pointer, downloads, and the Brief unchanged |
| Sixteen existing browser suites, including accessibility, the Planning Brief, exports, motion, boardroom and AI handoff | Pass |
| Planning Brief downloads compared with `main` at all six stages | JSON identical byte for byte, and the same text in the PDFs |
| CI's four feature combinations, with every PDF page checked | Pass |
| Firefox | The repository's smoke suite passes. All seven concept pages work at two widths and in both themes, by keyboard and by dragging |
| The new pages under the production security policy, through the repository's proxy | No violations. The repository's own security suite passes too |
| Production-mode build | Contains no file or text from the concepts |
| Live production site | Unchanged. Still `main` at `c1ca8af` |

**Not run, or not clean:**

- **GitHub CI has not run.** It starts when a pull request opens. I ran the build, test and browser steps of its workflows on the
  cluster instead. No workflow runs the new browser suite yet.
- **`acquisition-hints` browser suite:** 6 of 12 checks fail because its test page never appears. The same 6 fail on `main`, and
  its workflow is set to run only for pull request 98.
- **The Preview itself:** it built successfully, but it needs a Vercel sign-in, so I tested the same code locally instead.
- Not run: Safari, the candidate-evidence workflows, and anything that calls a live AI model.
- Accessibility was checked by tool and by keyboard, not with a screen reader or by disabled users.

## What needs your decision

1. **Direction.** Whether to go ahead with the overview as the next Strategy Lab.
2. **An accepted rule.** The [product decisions](../decision-workspace-design-decisions.md) say not to rank scenarios or
   declare a best one. *Find out first* names an option only after you choose the rule for picking, but it still names one. I
   recommend dropping the comparison. Keeping it needs your approval.
3. **Saved state.** The loop with Data requests is only useful if the lab survives a reload.
4. **New data requests** for eligibility and cost per person. They would add records to the Brief.
5. **Expert review** of the smallest detectable difference and of the wording around it, before any release.

## Revisions and files

| | |
| --- | --- |
| Baseline | `main` at `c1ca8af` |
| Final code | `c782756`. Later commits on the branch change only documentation |
| Branch | `exp/strategy-lab-campaign-20261230` |
| Pull request | None. This environment cannot open one; [open a draft here](https://github.com/Ianyliu/diagnostic-odyssey/compare/main...exp/strategy-lab-campaign-20261230) |

- **New:** `apps/web/src/lab/` (calculations in `lab/model/`), `apps/web/src/data/labConcepts.ts`,
  `apps/web/test/lab-models.test.ts`, `apps/web/test/lab-workspace.test.ts`, `tests/browser/strategy-lab-concepts.mjs`, and
  this report with its screenshots.
- **Changed, a few lines each:** `App.tsx` (one route), `workspaceNavigation.ts`, `commandPalette.ts`, `PilotPage.tsx` (one
  link), `vite.config.ts` (the build switch), and four documentation pages.
- **Not touched:** `main`, production, the scenario engine and all other packages, reviewed artifacts, pipelines, existing
  tests and their expected results, CI workflows, API functions, security headers, GitHub or Vercel settings, other branches,
  and the disconnected `strategy-lab` Vercel project. Nothing from pull request #121 is used.
