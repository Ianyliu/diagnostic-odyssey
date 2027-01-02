# Product development, phase 2 (December 31, 2026)

**Followed by [phase 3](product-phase-3-20270101.md), which corrects two things here:** it restores the two designs this
report dismissed as "the wavy lines", and it shows that the guarantee behind the question order was not exact.

**Status: experiment. Not merged, not in production.** Everything is on `exp/product-phase2-20261231`. It covers the design
history, five new designs beside the current one, and one page that replaces the separate Strategy Lab concepts. Nothing
here is approved for release. What I need from you is under [Decisions](#decisions).

## The short version

- **What happened to the design.** The best first screens were made on **November 23 and 24** and never went live. A dark
  stage with a climbing route was replaced hours before release by the wavy lines. The same evening the homepage became two
  and a half times longer and the evidence on Burden went behind plus signs. My own redesign of December 29 tidied that page
  and made its first screen emptier.
- **The version you remember.** My best guesses are three: *Strategic Atlas, first version* (November 23), *Cupertino Clarity*
  (November 23), or *Provenance circuit* (live until November 24). All three can be used again in the archive.
- **What I would put forward.** *Midnight sentence*: the November atmosphere, with the product stated as one sentence whose
  numbers you can change. *Channel* is the alternative if you want a picture on the first screen.
- **What I would build on.** *The route to a decision*. It tells a planner which question to ask first, what answer would
  break the plan, and what to check once it starts. I know of no dashboard or scenario calculator that does this, though I
  have not surveyed them.

## See it

| | |
| --- | --- |
| Compare designs | [/designs on the Preview](https://diagnostic-odyssey-he8sd6sp7-northern-medical-center.vercel.app/designs). Choose one, then use the whole site in it. A bar at the bottom switches between them |
| The route to a decision | [/lab/route on the Preview](https://diagnostic-odyssey-he8sd6sp7-northern-medical-center.vercel.app/lab/route) |
| Old versions, still working | [The archive](https://diagnostic-odyssey-qlvg4c322-northern-medical-center.vercel.app): fourteen rebuilt versions, on their own branch `exp/design-history-archive-20261231` |

All three need your Vercel sign-in. A link can carry a design: add `?design=night` to any page. An ordinary visit to the
Preview, without choosing a design, shows the released one.

## 1. What happened to the design

I rebuilt twenty versions from their own commits and photographed them at the same size, on desktop and phone. With the four
December prototypes, that is twenty-four milestones. The full gallery, with a verdict on each, is on the comparison page. The
original deployments from before December 10 have been deleted, so rebuilding was the only way to see them.

| | |
| --- | --- |
| ![October 26](design-history-20261231/h07-first.webp) *Provenance circuit*, live October 20 to November 24 | ![November 16](design-history-20261231/h08-first.webp) *Dark editorial route*, November 16, after the Lovable prototype |
| ![November 23](design-history-20261231/h13-first.webp) *Cupertino Clarity*, November 23, never merged | ![November 23](design-history-20261231/h15-first.webp) *Strategic Atlas, first version*, November 23, preview only |
| ![November 24](design-history-20261231/h17-first.webp) *Strategic Atlas, released*, live from November 24 | ![December 30](design-history-20261231/h20-first.webp) *Known, assumed, unknown*, live today |

**The homepage, measured** (desktop, full page):

| Version | Date | Commit | Length | Words | First screen shows evidence or a plan |
| --- | --- | --- | --- | --- | --- |
| Provenance circuit | Oct 26 | `832f896` | 2,199 px | 490 | No |
| Cupertino Clarity | Nov 23 | `e4f9dd2` | 1,228 px | 135 | Both |
| Strategic Atlas, first | Nov 23 | `a839a6a` | 2,425 px | 332 | The plan, at the edge |
| Strategic Atlas, midday | Nov 24, 13:28 | `706e56d` | 2,678 px | 528 | The plan, at the edge |
| Strategic Atlas, released | Nov 24, 22:22 | `5b81f5f` | 6,884 px | 1,001 | No |
| Stage bar | Dec 11 | `654c92f` | 8,133 px | 1,333 | No |
| Today | Dec 30 | `c1ca8af` | 7,987 px | 1,321 | No |

**Regressions**

1. **November 24, evening.** The dark first screen went. The homepage went from 2,678 to 6,884 pixels. The Burden page went
   from 4,819 to 1,083 pixels, because its measures were folded into three closed rows.
2. **By midday the same day,** Local context had stopped leading with six numbers. Today it shows two, and the words "4
   reviewed indicators".
3. **December 29, my own work.** The headline lost its emphasis and its centred composition. The picture gained a fourth line
   and still says nothing.
4. **Since that release,** no live first screen has said who the product is for.

**Improvements worth keeping**

- One meaning for each colour and line: solid is known, dashed is assumed, dotted is missing (December 29).
- One place for every tool, in the bar under the header (December 10).
- Search, the uncertainty lens, and an interval beside every estimate.
- The cool palette, and Newsreader with Plus Jakarta Sans (November 23).

**Not found.** The original Lovable prototype lives in a private repository I cannot open. *Dark editorial route* is the
closest thing to it here.

## 2. Six designs of today's application

All of them run the same data, calculations, routes and exports. A design changes how every page looks, which homepage opens,
and two things on inner pages that November did better: Burden draws each interval in its row again, and Local context leads
with six numbers.

| | |
| --- | --- |
| ![Midnight sentence](design-history-20261231/night-first.webp) **Midnight sentence** (hybrid) | ![Channel](design-history-20261231/channel-first.webp) **Channel** (hybrid) |
| ![Plain sentence](design-history-20261231/sentence-first.webp) **Plain sentence** (new) | ![Midnight route](design-history-20261231/midnight-first.webp) **Midnight route** (restored) |
| ![Clarity](design-history-20261231/clarity-first.webp) **Clarity** (restored) | ![Current](design-history-20261231/h20-first.webp) **Current** (in production) |

On a phone, in the same order:

![Midnight sentence on a phone](design-history-20261231/night-phone.webp) ![Channel on a phone](design-history-20261231/channel-phone.webp) ![Plain sentence on a phone](design-history-20261231/sentence-phone.webp) ![Midnight route on a phone](design-history-20261231/midnight-phone.webp) ![Clarity on a phone](design-history-20261231/clarity-phone.webp) ![Current on a phone](design-history-20261231/h20-phone.webp)

**Rankings**

An independent reviewer, an AI agent that had built none of this, scored the pages from screenshots. In the first round they
put *Channel* fourth and proposed *Midnight sentence*, which did not exist. I built it, fixed what they had found, and asked
again. Scores run from 1 to 5, mine first and theirs second.

| | Midnight sentence | Channel | Plain sentence | Midnight route | Clarity | Current |
| --- | --- | --- | --- | --- | --- | --- |
| First impression | 5 / 4 | 5 / 4 | 4 / 4 | 5 / 4 | 4 / 4 | 2 / 2 |
| Distinct identity | 5 / 4 | 5 / 5 | 5 / 5 | 4 / 4 | 2 / 2 | 3 / 2 |
| Scientific credibility | 5 / 4 | 4 / 4 | 5 / 4 | 3 / 3 | 4 / 4 | 4 / 3 |
| Says what it is for | 5 / 4 | 4 / 4 | 5 / 4 | 3 / 4 | 4 / 5 | 2 / 2 |
| Hierarchy and ease of use | 4 / 4 | 3 / 2 | 4 / 4 | 3 / 3 | 5 / 5 | 3 / 2 |
| Data visuals | 2 / 2 | 5 / 4 | 2 / 2 | 2 / 2 | 3 / 3 | 2 / 2 |
| Consistent across pages | 4 / 3 | 4 / 3 | 4 / 4 | 4 / 3 | 4 / 4 | 4 / 4 |
| Phone and dark mode | 5 / 4 | 4 / 3 | 5 / 4 | 4 / 4 | 5 / 4 | 4 / 3 |
| Funders, partners, researchers, visitors | 5 / 4 | 4 / 3 | 4 / 3 | 4 / 4 | 4 / 4 | 2 / 2 |
| **My order** | **1** | **2** | **3** | **4** | **5** | **6** |
| **Reviewer's order** | **3** | **4** | **2** | **5** | **1** | **6** |

- **Where we agree.** The current first screen is the weakest. The sentence is the strongest idea. *Midnight route* is
  atmosphere around a picture of the menu.
- **Where we differ.** They put *Clarity* first, because it shows audience, plan, evidence and gaps on one screen. That is
  true, and it is the easiest to use. I put it fifth because it could belong to any software company, which they also said.
- **I changed my mind once.** Before the review I had *Channel* first. The reviewer was right that its first screen holds too
  much. The figure is better on the route page, where people come to work.
- **Discount both.** I made these, and I score them higher than the reviewer does. They were no longer independent about
  *Midnight sentence*, which was their idea.
- **After those scores** I fixed the last defects both reviewers named. Tests cover those fixes, but nobody reviewed them again.

## 3. The route to a decision

![The route to a decision](design-history-20261231/route-page.webp)

**The idea.** Before a pilot starts you can find out three things: how many people are eligible, how many places can be
staffed, and what each person costs. You cannot find out how many will come forward. So the page shows how much turnout the
plan can take, and how each answer changes that.

- **Pale band:** the plan could hold, depending on the answers still open. **Solid band:** it holds whatever they are.
- **The line** is your best guess for turnout. It has to fit through.
- **The order.** Questions whose answer could break the plan come first. Among those, the one that leaves the least undecided,
  even at its least helpful answer.
- **Holds** means the plan meets the terms you set. It never means the program helps people, and the page says so.

With the example plan, eligibility comes first: if the other guesses are right, more than about 15,000 eligible people would
break it. Before asking anything, turnouts from 6.9% to 52% could hold and none is certain. Once all three answers match the best
guesses, the plan holds from 12.5% to 31.2%.

**What it took from each concept**

| Concept | What happened to it |
| --- | --- |
| Limits | Became the figure. The map of places against turnout opens under *Or change the plan* |
| Find out first | Kept the question. Dropped the count of combinations, which read like odds |
| Overview | Replaced |
| Month by month, Commitment | Open in place, under *Once it starts* and *Put it in writing* |
| Challenge | Kept as a separate experiment. Its main lesson, which answer breaks the plan, is now the headline |
| What it can teach | Kept as a separate experiment. It leans on the most invented numbers |

**New here, and not in any concept**

- **Try an answer.** Drag it, and see what it would do before anyone is asked.
- **Write the question.** A short message for the person who can answer. It says what is assumed, and what each answer would
  mean, before the answer arrives. Nothing is sent from the site.
- **Keep the plan on this device.** Answers take days, and the workspace is cleared when its tab closes. It is off until
  asked for, and never opens by itself.

**Rankings of the Strategy Lab ideas**

A second independent reviewer, also an AI agent, checked the method.

| | The ranking you sent | Method reviewer | Mine |
| --- | --- | --- | --- |
| 1 | Find out first | Limits | **Route to a decision** (new) |
| 2 | Limits | **Route to a decision** (new) | Limits |
| 3 | Overview | Month by month | Find out first |
| 4 | Month by month | Commitment | Commitment |
| 5 | Commitment | Challenge | Month by month |
| 6 | Challenge | Find out first | Overview, now replaced |
| 7 | What it can teach | What it can teach | Challenge |
| 8 | | | What it can teach |

**My disagreement with the ranking you sent.** *Find out first* asks the right question and measures it the wrong way. It
counts wrong choices over 6,561 combinations. On that count, learning how many people are eligible hardly helps: 2,663 becomes
2,629. Yet more than about 15,000 eligible people would break the plan. The route starts there.

**What the method reviewer found.** The bands are exact: no error in more than a thousand turnouts across 270 plans. The words
were not. The first headline was false for the example plan, limits were rounded the unsafe way, and a kept plan could lose
its numbers. All of it is fixed, and each case is now a test.

## 4. Ideas beyond the brief

**Built:** the three features above, and *What is still missing*: four plain lines on the homepage that say what no loaded
record can answer. For a funder that list may be the most valuable thing on the site.

**Not built, in the order I would try them**

1. **A question someone else can answer.** Send the question as a link. The reply comes back as a range with its source, and
   the route redraws itself. This turns a planning tool into something a team uses. It needs a server, or a small file passed
   back and forth.
2. **A record of what you believed.** Each answer and check-in, kept in order: what was assumed, what was found, what was
   decided. After two or three pilots, an organization could see which of its guesses tend to be wrong.
3. **A better example.** The default plan serves 3,000 people with 3,000 places, so most charts show 100%. An example with a
   shortfall would teach more. It changes a default that tests and exports rely on.
4. **The same page for another condition.** Nothing in the route is specific to Long COVID.

## 5. What I recommend

| | |
| --- | --- |
| **Adopt** | *Midnight sentence* as the homepage and look. *The route to a decision* as Strategy Lab's opening view, with today's controls beneath it |
| **Combine** | *Channel*'s figure on the route page, not on the homepage. *What is still missing* on the homepage. The editable sentence wherever a plan appears: homepage, route, Brief |
| **Restore** | Intervals drawn in the Burden rows, six numbers on Local context, and the line that says who it is for. These are worth having whatever design you choose |
| **Defer** | *Challenge*, *What it can teach*, and a redesign of the Planning Brief |
| **Reject** | The wavy lines, the climbing route as a picture of the menu, counting combinations out of 100, and *Clarity* as a brand, though its brevity is a good standard |

**Why not simply restore November?** The dark stage was right and the route was not: it was a drawing of the navigation bar.
*Midnight sentence* keeps what you may miss, and puts the product where the drawing was.

**Look at two first:** *Midnight sentence* and *Clarity*. They are the furthest apart, one idea with atmosphere against a
plain working tool, so your reaction will tell us the most. If you like the dark one but miss the path, look at
*Midnight route* next.

## 6. Risks

- **Scientific.** The limits are exact for the plan's arithmetic, and only for that. They ignore anything the plan leaves out,
  such as people giving up while they wait. The ranges and terms start as invented examples and are labelled so. The bands
  could still be mistaken for confidence intervals; the caption says they are not. And a clean figure always looks more
  certain than its inputs.
- **Product.** Nobody outside this project has tried any of this. Both reviewers were AI agents, not planners. Before release
  I would watch three planners use the route page without help.
- **Accessibility.** The seven main pages pass automated WCAG A and AA checks in every candidate, light and dark, on phone and
  desktop.
  Sliders and numbers work from the keyboard. No screen reader user or disabled person has tested it.
- **Technical.** *Keep on this device* is the lab's first use of browser storage. What is read back is checked and refused if
  damaged. On a shared computer, the next person could open the plan; it holds planning numbers only.
- **Maintenance.** Five extra designs are a cost. Once you choose, the rest should be deleted, together with the comparison
  page and about 3.5 MB of pictures. The archive branch adds about 17 MB to a full clone.

## 7. Checks

All run on the final code, `07fcc09`, on the cluster. Later commits change only documentation.

| Check | Result |
| --- | --- |
| Types, lint, unit, tooling, characterization, bakeoff, artifacts, doc links, build, repeated build, Python, R | Pass. 745 unit tests, 26 of them new |
| Unit tests with the network off, and with coverage | Pass. 94.5% of lines covered |
| New browser suite | 37 of 37. Includes: an ordinary visit is the released site, and no design changes the exported Brief |
| WCAG A and AA, automated | Pass for seven main pages in all five candidates, light and dark, on phone and desktop |
| Existing browser suites | All pass except the one below |
| Planning Brief downloads compared with `main`, six stages | JSON identical byte for byte, and the same text in the PDFs |
| CI's four feature combinations, with every PDF page checked | Pass |
| Firefox, and the production security policy | Pass on the new pages and on every candidate |
| Production build | No page, picture or style from this work. Two unused names and an inactive switch remain, about 1.4 kB more than the Phase 1 build |
| The archive | All 14 versions open and navigate under the same security policy |
| `main` and the live site | Unchanged |

**Three existing tests were changed, all of them for the Phase 1 experiment.** One guardrail said nothing in the lab stores
anything. It now allows one file, used by one page, from one button. Two browser checks follow the renamed link from Strategy
Lab. No test of the released site was changed.

**Not run, or not clean**

- **GitHub's own checks** start when a pull request opens. I cannot open one from here.
- **The Previews** built successfully. I cannot open them, because they need your sign-in, so I tested the same code locally.
- **`acquisition-hints`:** 6 of 12 checks fail because its test page never appears. The same 6 fail on `main`.
- **Not run:** Safari, a screen reader, the candidate-evidence workflows, and anything that calls a live AI model.

## Decisions

1. **Which design?** I recommend *Midnight sentence*. If one of the archived versions turns out to be the one you remember,
   tell me which, and I will restore that one.
2. **Should the route become Strategy Lab's opening view?** I recommend yes, after planners have tried it.
3. **Whichever design you choose, may I bring back the Burden intervals and the six local numbers?** They are small and
   independent of the rest.
4. **Which hours figure should lead?** Burden and the new homepages show 27.5 hours, for bills and insurance. Today's homepage
   and the Brief show 24.5, for paperwork. Both are right, but in the same place they look like a mistake.

## Files

- **Route:** `apps/web/src/lab/model/route.ts`, `routeWords.ts`, `labKeep.ts`, `pages/RoutePage.tsx`,
  `components/ChannelFigure.tsx`
- **Designs:** `apps/web/src/design/` (`skins.css`, `homes/`, `history.ts`, `DesignsPage.tsx`)
- **Tests:** `apps/web/test/lab-route.test.ts`, `apps/web/test/design-candidates.test.ts`,
  `tests/browser/route-and-designs.mjs`
- **Switches:** `VITE_DESIGN_CANDIDATES` and `VITE_STRATEGY_LAB_CONCEPTS`. Both are off in production builds
- **Not touched:** reviewed evidence and its gates, contracts, the scenario engine, exports, API functions, security headers,
  GitHub and Vercel settings, `main`, and PR #200
