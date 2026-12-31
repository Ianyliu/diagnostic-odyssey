import assert from "node:assert/strict";
import test from "node:test";
import { createPlanningScenarioDefaults, PILOT_STRATEGY_PRESETS } from "../src/data/planningScenarioDefaults.ts";
import { activeStageView, pageTitleForPath, stageViewsForPath, workspaceStageForPath } from "../src/data/workspaceNavigation.ts";
import { readKept, writeKept } from "../src/lab/labKeep.ts";
import { editPlan, recordAnswer } from "../src/lab/labEdits.ts";
import { initialLabState, labInputs, labStore, type LabInputs } from "../src/lab/labStore.ts";
import { planTiming } from "../src/lab/model/calendar.ts";
import { holdInterval } from "../src/lab/model/limits.ts";
import { DEFAULT_PROMISE, UNKNOWN_KEYS, defaultRange, keepsPromise, splitRunningCost, type LabPlan, type PlanPromise, type Range, type Ranges, type World } from "../src/lab/model/plan.ts";
import { ASK_KEYS, askingOrder, channelFor, decisionRoute, standing, type Channel } from "../src/lab/model/route.ts";
import { answerRule, limitText, questionText, routeAnswer, routeFor, routeOrder, stopEffect } from "../src/lab/routeWords.ts";

interface Case { readonly plan: LabPlan; readonly world: World; readonly ranges: Ranges; readonly promise: PlanPromise }

function caseFrom(values: { capacity: number; fixed_cost: number; per_participant_cost: number; horizon_months: number; eligible_population: number; reach: number }, core = 0.5, promise = DEFAULT_PROMISE): Case {
  const plan: LabPlan = {
    name: "Test", places: values.capacity, fixedCost: values.fixed_cost, costPerPerson: values.per_participant_cost, months: values.horizon_months,
    ...splitRunningCost(values.fixed_cost, values.capacity, core), timing: null
  };
  const world: World = { eligible: values.eligible_population, uptake: values.reach, delivery: 1, unitCost: 1 };
  return { plan, world, promise, ranges: Object.fromEntries(UNKNOWN_KEYS.map(key => [key, defaultRange(key, world)])) as Record<(typeof UNKNOWN_KEYS)[number], Range> };
}

/** Repeatable, so a failure can be looked at again. */
function numbers(seed: number) {
  let state = seed;
  return (low: number, high: number) => { state = (state * 1103515245 + 12345) % 2147483648; return low + (state / 2147483648) * (high - low); };
}

function randomCase(seed: number): Case {
  const pick = numbers(seed);
  const made = caseFrom({
    capacity: Math.round(pick(200, 6000)), fixed_cost: Math.round(pick(0, 900_000)), per_participant_cost: Math.round(pick(50, 700)),
    horizon_months: Math.round(pick(6, 24)), eligible_population: Math.round(pick(2000, 40_000)), reach: pick(0.05, 0.6)
  }, pick(0, 1), {
    minPeople: pick(0, 1) < 0.2 ? null : Math.round(pick(50, 1500)), maxLeft: pick(0, 1) < 0.2 ? null : pick(0, 0.5),
    maxCostPerPerson: pick(0, 1) < 0.2 ? null : Math.round(pick(200, 1500)), maxBudget: pick(0, 1) < 0.2 ? null : Math.round(pick(200_000, 4_000_000))
  });
  return pick(0, 1) < 0.3 ? { ...made, plan: { ...made.plan, timing: planTiming("early-rush", "build-up", null, made.plan.months) } } : made;
}

const presets = PILOT_STRATEGY_PRESETS.map(preset => caseFrom(preset.values));
const random = Array.from({ length: 60 }, (_, index) => randomCase(index + 1));
const routeOf = ({ plan, world, ranges, promise }: Case) => decisionRoute(plan, world, ranges, promise);

const within = (inner: Range | null, outer: Range | null) =>
  inner === null || (outer !== null && inner.low >= outer.low - 2e-3 && inner.high <= outer.high + 2e-3);

test("answers can only narrow what could work and widen what surely works", () => {
  for (const item of [...presets, ...random]) {
    const route = routeOf(item);
    let last: Channel = route.start;
    for (const stop of route.stops) {
      assert.ok(within(stop.channel.possible, last.possible), "what could work never grows");
      assert.ok(within(last.sure, stop.channel.sure), "what surely works never shrinks");
      assert.ok(within(stop.channel.sure, stop.channel.possible), "sure is always inside possible");
      last = stop.channel;
    }
  }
});

test("once every answer is in, both bands are the plan's own limits", () => {
  for (const item of [...presets, ...random]) {
    const route = routeOf(item);
    const hold = holdInterval(item.plan, item.world, item.promise, "uptake");
    const end = route.stops.at(-1)!.channel;
    if (!hold) { assert.equal(end.sure, null); continue; }
    for (const band of [end.sure, end.possible]) {
      assert.ok(band && Math.abs(band.low - hold.low) < 2e-3 && Math.abs(band.high - hold.high) < 2e-3);
    }
  }
});

test("the figure's claims hold up against every combination tried", () => {
  let sure = 0, out = 0, possible = 0;
  for (const [index, item] of [...presets, ...random].entries()) {
    const { plan, world, ranges, promise } = item;
    const channel = channelFor(plan, world, ranges, promise);
    const pick = numbers(index + 100);
    for (let turn = 0; turn < 12; turn++) {
      const uptake = pick(0, 0.8);
      // Right at an edge, whole people decide; the claim is about either side of it.
      const edges = [channel.sure?.low, channel.sure?.high, channel.possible?.low, channel.possible?.high];
      if (edges.some(edge => edge !== undefined && Math.abs(edge - uptake) < 4e-3)) continue;
      const claim = standing(channel, uptake);
      const steps = [0, 0.25, 0.5, 0.75, 1];
      const at = (range: Range, share: number) => range.low + (range.high - range.low) * share;
      const outcomes = steps.flatMap(a => steps.flatMap(b => steps.map(c => keepsPromise(plan, {
        uptake, eligible: at(ranges.eligible, a), delivery: at(ranges.delivery, b), unitCost: at(ranges.unitCost, c)
      }, promise))));
      if (claim === "sure") { sure += 1; assert.ok(outcomes.every(Boolean), "a sure turnout works for every answer"); }
      if (claim === "out") { out += 1; assert.ok(!outcomes.some(Boolean), "a turnout outside works for no answer"); }
      if (claim === "possible") { possible += 1; assert.ok(!outcomes.every(Boolean), "a possible turnout fails for some answer"); }
    }
  }
  assert.ok(sure > 20 && out > 100 && possible > 20, `each claim was tested (${sure}, ${out}, ${possible})`);
});

test("the first question is the one that leaves the least undecided at its worst", () => {
  const span = (band: Range | null, turnout: Range) => (band ? Math.max(0, Math.min(band.high, turnout.high) - Math.max(band.low, turnout.low)) : 0);
  for (const { plan, world, ranges, promise } of [...presets, ...random.slice(0, 25)]) {
    const worst = (key: (typeof ASK_KEYS)[number]) => Math.max(...[ranges[key].low, world[key], ranges[key].high].map(value => {
      const channel = channelFor(plan, { ...world, [key]: value }, { ...ranges, [key]: { low: value, high: value } }, promise);
      return span(channel.possible, ranges.uptake) - span(channel.sure, ranges.uptake);
    }));
    const [first] = askingOrder(plan, world, ranges, promise, ASK_KEYS);
    assert.ok(worst(first!) <= Math.min(...ASK_KEYS.map(worst)) + 1e-3);
  }
});

test("an answer already in hand comes first, starting from the range it replaced", () => {
  const item = presets[1]!;
  const ranges = { ...item.ranges, unitCost: { low: 0.95, high: 1.05 } };
  const route = decisionRoute(item.plan, item.world, ranges, item.promise, [{ key: "unitCost", before: item.ranges.unitCost }]);
  assert.deepEqual(route.stops.map(stop => [stop.key, stop.answered]), [["unitCost", true], ["eligible", false], ["delivery", false]]);
  assert.deepEqual(route.start, channelFor(item.plan, item.world, item.ranges, item.promise));
});

test("a question that cannot change anything is not worth asking", () => {
  const item = presets[1]!;
  // With no promise about money, what each person costs changes nothing.
  const promise = { ...item.promise, maxCostPerPerson: null, maxBudget: null };
  const route = decisionRoute(item.plan, item.world, item.ranges, promise);
  assert.equal(route.stops.find(stop => stop.key === "unitCost")!.matters, false);
  assert.equal(route.stops.at(-1)!.key, "unitCost", "and it comes last");
});

const scenario = createPlanningScenarioDefaults();
const fresh = (): LabInputs => labInputs(initialLabState(), scenario);

test("the page says what to ask first, in words that match the figure", () => {
  const inputs = fresh(), state = initialLabState();
  const order = routeOrder(inputs, state);
  const route = routeFor(inputs, state, order);
  assert.equal(order[0], "eligible");
  assert.match(routeAnswer(inputs, route), /^Find out how many people are eligible first\./);
  assert.equal(answerRule(inputs, "eligible", route.stops[0]!.works).text, "15,000 or fewer: carry on. More: change the plan, because it means too many left without a place.");
  assert.match(stopEffect(inputs, route, 2), /12\.5% to 31\.3% turnout\.$/);
  const short = routeFor(inputs, state, order, { delivery: 0.7 });
  assert.match(stopEffect(inputs, short, order.indexOf("delivery")), /Your best guess, 25%, no longer fits\.$/);
});

test("a limit on people is rounded to the safe side", () => {
  assert.equal(limitText("eligible", 15_002, "high", 300), "15,000");
  assert.equal(limitText("eligible", 15_099, "high", 300), "15,000");
  assert.equal(limitText("eligible", 5_998, "low", 300), "6,000");
  assert.equal(limitText("eligible", 5_991, "low", 300), "6,000");
  assert.equal(limitText("eligible", 640, "low", 300), "640");
  assert.equal(limitText("unitCost", 4 / 3, "high", 300), "$400");
});

test("a plan that breaks at its own best guesses is told to change first", () => {
  labStore.reset();
  const live = () => ({ ...labInputs(labStore.get(), scenario), state: labStore.get(), scenario });
  editPlan(live(), { world: { uptake: 0.6 } });
  const lab = live();
  assert.match(routeAnswer(lab, routeFor(lab, lab.state, routeOrder(lab, lab.state))), /^Change the plan first\. .*too many left without a place\.$/);
  labStore.reset();
});

test("a question ready to send says what is assumed, what the answer would change, and asks for no patient data", () => {
  const text = questionText(fresh(), "unitCost");
  assert.match(text, /finance lead/);
  assert.match(text, /assume \$300, and think it could be anywhere from \$240 to \$390\. That range is only an example\./);
  assert.match(text, /Any answer in your range works/);
  assert.match(text, /do not send names or any information about individual patients/);
  assert.doesNotMatch(text, /likely|probab|forecast|saving/i);
});

test("a kept plan opens as it was, and anything tampered with does not open", () => {
  labStore.reset();
  const live = () => ({ ...labInputs(labStore.get(), scenario), state: labStore.get(), scenario });
  editPlan(live(), { plan: { places: 2500 } });
  recordAnswer(live(), "unitCost", { low: 0.9, best: 1, high: 1.1 }, "records", "2026-12-31");
  const text = writeKept(labStore.get(), "2026-12-31");
  const kept = readKept(text);
  assert.ok(kept);
  assert.equal(kept.on, "2026-12-31");
  assert.equal(kept.state.edit?.plan.places, 2500);
  assert.deepEqual(kept.state.answers, labStore.get().answers);
  assert.ok(!("game" in kept.state) && !("decision" in kept.state), "a decision is never carried over");

  interface Loose { state: { edit: { plan: object; world: object } } }
  const change = (edit: (value: Loose) => void) => { const copy = JSON.parse(text) as Loose; edit(copy); return JSON.stringify(copy); };
  const refused = [
    null, "", "{", "[]", "null", "x".repeat(20_001),
    change(value => { Object.assign(value, { version: 2 }); }),
    change(value => { Object.assign(value, { on: "yesterday" }); }),
    change(value => { Object.assign(value.state.edit.plan, { places: -1 }); }),
    change(value => { Object.assign(value.state.edit.plan, { places: "2500" }); }),
    change(value => { Object.assign(value.state.edit.world, { uptake: 4 }); }),
    change(value => { Object.assign(value.state, { ranges: { uptake: { low: 0.4, high: 0.1 } } }); }),
    change(value => { Object.assign(value.state, { ranges: { profit: { low: 0, high: 1 } } }); }),
    change(value => { Object.assign(value.state, { promise: { minPeople: 1 } }); }),
    change(value => { Object.assign(value.state, { arrivals: "whenever" }); }),
    change(value => { Object.assign(value.state, { answers: [{ key: "unitCost", basis: "peer-reviewed" }] }); }),
    change(value => { Object.assign(value.state, { kept: ["everything"] }); })
  ];
  for (const item of refused) assert.equal(readKept(item), null, `refused: ${String(item).slice(0, 80)}`);
  labStore.reset();
});

test("the integrated page belongs to Strategy Lab and has its own place in the bar", () => {
  assert.equal(workspaceStageForPath("/lab/route"), "/pilot");
  const views = stageViewsForPath("/lab/route")!;
  assert.deepEqual(views.views.map(view => view.to), ["/pilot", "/lab/route", "/lab"]);
  assert.equal(activeStageView("/lab/route", views), "/lab/route");
  assert.match(pageTitleForPath("/lab/route"), /^Route to a decision/);
});
