import assert from "node:assert/strict";
import test from "node:test";
import { createPlanningScenarioDefaults, PILOT_STRATEGY_PRESETS } from "../src/data/planningScenarioDefaults.ts";
import { activeStageView, pageTitleForPath, stageViewsForPath, workspaceStageForPath } from "../src/data/workspaceNavigation.ts";
import { readKept, writeKept } from "../src/lab/labKeep.ts";
import { editPlan, pinned, recordAnswer } from "../src/lab/labEdits.ts";
import { initialLabState, labInputs, labStore, type LabInputs } from "../src/lab/labStore.ts";
import { planTiming } from "../src/lab/model/calendar.ts";
import { holdInterval } from "../src/lab/model/limits.ts";
import { DEFAULT_PROMISE, UNKNOWN_KEYS, defaultRange, keepsPromise, splitRunningCost, type LabPlan, type PlanPromise, type Range, type Ranges, type World } from "../src/lab/model/plan.ts";
import { ASK_KEYS, askingOrder, channelFor, couldBreak, decisionRoute, standing, type AskKey, type Channel } from "../src/lab/model/route.ts";
import { answerRule, bandText, limitText, questionText, routeAnswer, routeFor, routeOrder, stopEffect } from "../src/lab/routeWords.ts";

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

test("the first question is one that could break the plan, and of those the one that leaves the least undecided", () => {
  const span = (band: Range | null, turnout: Range) => (band ? Math.max(0, Math.min(band.high, turnout.high) - Math.max(band.low, turnout.low)) : 0);
  let mattered = 0;
  for (const { plan, world, ranges, promise } of [...presets, ...random]) {
    const tries = (key: AskKey) => [world[key], ...Array.from({ length: 9 }, (_, index) => ranges[key].low + ((ranges[key].high - ranges[key].low) * index) / 8)];
    const worst = (key: AskKey) => Math.max(...tries(key).map(value => {
      const channel = channelFor(plan, { ...world, [key]: value }, { ...ranges, [key]: { low: value, high: value } }, promise);
      return span(channel.possible, ranges.uptake) - span(channel.sure, ranges.uptake);
    }));
    const breaking = ASK_KEYS.filter(key => couldBreak(holdInterval(plan, world, promise, key), ranges[key]));
    const [first] = askingOrder(plan, world, ranges, promise, ASK_KEYS);
    const rivals = breaking.length > 0 ? breaking : ASK_KEYS;
    if (breaking.length > 0 && breaking.length < 3) mattered += 1;
    assert.ok(rivals.includes(first!));
    assert.ok(worst(first!) <= Math.min(...rivals.map(worst)) + 1e-3);
  }
  assert.ok(mattered > 5, "the rule was tested where it makes a difference");
});

test("what could break the plan by itself is found by trying it", () => {
  for (const { plan, world, ranges, promise } of [...presets, ...random]) {
    if (!keepsPromise(plan, world, promise)) continue;
    for (const key of ASK_KEYS) {
      const holds = holdInterval(plan, world, promise, key);
      const ends = [ranges[key].low, ranges[key].high];
      // Right at a limit, whole people decide.
      if (holds && ends.some(end => [holds.low, holds.high].some(limit => Math.abs(end - limit) < 2e-3 * Math.max(1, limit)))) continue;
      assert.equal(couldBreak(holds, ranges[key]), ends.some(end => !keepsPromise(plan, { ...world, [key]: end }, promise)));
    }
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
  assert.deepEqual(order, ["eligible", "delivery", "unitCost"], "cost cannot break this plan by itself, so it comes last");
  assert.equal(routeAnswer(inputs, route), "Find out how many people are eligible first. If your other guesses are right, more than about 15,000 would break the plan.");
  assert.equal(answerRule(inputs, "eligible", route.stops[0]!.works).text, "If your other guesses are right, the plan can take up to 15,000. More means too many left without a place.");
  assert.match(stopEffect(inputs, route, 2), /12\.5% to 31\.2% turnout\.$/);
  const short = routeFor(inputs, state, order, { delivery: 0.7 });
  assert.match(stopEffect(inputs, short, order.indexOf("delivery")), /Your best guess, 25%, no longer fits\.$/);
});

test("a turnout shown as a limit really keeps the promise", () => {
  const share = (text: string) => Number.parseFloat(text) / 100;
  let shown = 0;
  for (const { plan, world, promise } of [...presets, ...random]) {
    const hold = holdInterval(plan, world, promise, "uptake");
    if (!hold || hold.high - hold.low < 2e-3 || world.eligible < 5000) continue;
    const [low, high] = bandText(hold).split(" to ").map(share) as [number, number];
    for (const uptake of [low, high]) { shown += 1; assert.ok(keepsPromise(plan, { ...world, uptake }, promise), `${bandText(hold)} at ${uptake}`); }
  }
  assert.ok(shown > 40);
  // The review's case: 31.25% is the limit, so 31.3% must never be offered.
  const { plan, world, promise } = presets[1]!;
  assert.equal(bandText(holdInterval(plan, world, promise, "uptake")!), "12.5% to 31.2%");
  assert.equal(keepsPromise(plan, { ...world, uptake: 0.313 }, promise), false);
});

test("rounding never turns a narrow band inside out", () => {
  const plan: LabPlan = { name: "Small", places: 60, fixedCost: 20_000, costPerPerson: 300, months: 12, ...splitRunningCost(20_000, 60, 0.5), timing: null };
  const world: World = { eligible: 100_000, uptake: 0.0005, delivery: 1, unitCost: 1 };
  const hold = holdInterval(plan, world, { minPeople: 40, maxLeft: 0.2, maxCostPerPerson: null, maxBudget: null }, "uptake")!;
  const [low, high] = bandText(hold).split(" to ").map(Number.parseFloat) as [number, number];
  assert.ok(low < high && low / 100 >= hold.low - 1e-9 && high / 100 <= hold.high + 1e-9, bandText(hold));
  const pick = numbers(9);
  for (let turn = 0; turn < 300; turn++) {
    const from = pick(0, 0.4), to = from + pick(1e-5, 0.02);
    const ends = bandText({ low: from, high: to }).split(" to ").map(Number.parseFloat);
    assert.ok(ends[0]! / 100 >= from - 1e-9 && ends.at(-1)! / 100 <= to + 1e-9 && ends[0]! <= ends.at(-1)!, `${from} ${to} ${ends}`);
  }
});

test("when every answer is in but the best guess is outside what is certain, the page says so", () => {
  labStore.reset();
  const live = () => ({ ...labInputs(labStore.get(), scenario), state: labStore.get(), scenario });
  recordAnswer(live(), "eligible", { low: 10_000, best: 12_000, high: 14_000 }, "estimate", "2026-12-31");
  recordAnswer(live(), "delivery", { low: 0.85, best: 1, high: 1 }, "estimate", "2026-12-31");
  recordAnswer(live(), "unitCost", { low: 0.9, best: 1, high: 1.1 }, "estimate", "2026-12-31");
  const lab = live();
  assert.match(routeAnswer(lab, routeFor(lab, lab.state, routeOrder(lab, lab.state))), /holds while 17\.\d% to 22\.\d% of eligible people come forward\. Your best guess, 25%, is outside that\.$/);
  labStore.reset();
});

test("a very narrow band is found, not stepped over", () => {
  const plan: LabPlan = { name: "Narrow", places: 84, fixedCost: 20_000, costPerPerson: 300, months: 12, ...splitRunningCost(20_000, 84, 0.5), timing: null };
  const world: World = { eligible: 100_000, uptake: 0.25, delivery: 1, unitCost: 1 };
  const ranges: Ranges = { uptake: { low: 0.1, high: 0.4 }, eligible: { low: 100_000, high: 100_000 }, delivery: { low: 0.7, high: 1 }, unitCost: { low: 0.8, high: 1.3 } };
  const { possible } = channelFor(plan, world, ranges, { minPeople: 66, maxLeft: 0.2, maxCostPerPerson: 520, maxBudget: null });
  assert.ok(possible && possible.low > 0.0006 && possible.high < 0.0012, JSON.stringify(possible));
});

test("once everything is answered, the page quotes what is certain, not what is possible", () => {
  labStore.reset();
  const live = () => ({ ...labInputs(labStore.get(), scenario), state: labStore.get(), scenario });
  recordAnswer(live(), "eligible", { low: 11_000, best: 12_000, high: 13_000 }, "records", "2026-12-31");
  recordAnswer(live(), "delivery", { low: 0.9, best: 1, high: 1 }, "estimate", "2026-12-31");
  recordAnswer(live(), "unitCost", { low: 0.95, best: 1, high: 1.05 }, "records", "2026-12-31");
  const lab = live();
  const text = routeAnswer(lab, routeFor(lab, lab.state, routeOrder(lab, lab.state)));
  const [, low, high] = text.match(/holds while ([\d.]+)% to ([\d.]+)% of eligible people/)!.map(Number) as [number, number, number];
  assert.ok(low > 12.5 && high < 31, text);
  for (const uptake of [low / 100, high / 100]) for (const eligible of [11_000, 13_000]) for (const delivery of [0.9, 1]) for (const unitCost of [0.95, 1.05]) {
    assert.ok(keepsPromise(lab.plan, { uptake, eligible, delivery, unitCost }, lab.promise), `${uptake} ${eligible} ${delivery} ${unitCost}`);
  }
  labStore.reset();
});

test("the advice never claims more than it checked", () => {
  // Nothing breaks this plan alone, so the headline must compare questions fairly, ties included.
  const loose = { ...presets[1]!, promise: { minPeople: null, maxLeft: null, maxCostPerPerson: 420, maxBudget: null } };
  const inputs = { ...fresh(), plan: loose.plan, world: loose.world, ranges: loose.ranges, promise: loose.promise };
  const text = routeAnswer(inputs, routeFor(inputs, initialLabState(), routeOrder(inputs, initialLabState())));
  assert.doesNotMatch(text, /settles more|whatever the answer/i);
  labStore.reset();
  const live = () => ({ ...labInputs(labStore.get(), scenario), state: labStore.get(), scenario });
  recordAnswer(live(), "eligible", { low: 11_000, best: 12_000, high: 13_000 }, "records", "2026-12-31");
  recordAnswer(live(), "delivery", { low: 0.9, best: 1, high: 1 }, "estimate", "2026-12-31");
  const lab = live();
  assert.equal(routeAnswer(lab, routeFor(lab, lab.state, routeOrder(lab, lab.state))), "Find out what each person will cost first. It is the last thing you can settle before starting.");
  labStore.reset();
});

test("a limit on an answer is rounded to the safe side", () => {
  assert.equal(limitText("delivery", 0.8003, "low", 300), "80.1%");
  assert.equal(limitText("delivery", 1.2349, "high", 300), "123.4%");
  assert.equal(limitText("unitCost", 1.3339, "high", 300), "$400");
  assert.equal(limitText("unitCost", 0.5001, "low", 300), "$151");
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
  assert.match(text, /If our other guesses are right, no answer in our range breaks the plan\./);
  assert.match(text, /Some or all of those terms are only examples\./);
  assert.doesNotMatch(text, /agreed/, "nobody has agreed to anything yet");
  assert.match(text, /do not send names or any information about individual patients/);
  assert.doesNotMatch(text, /likely|probab|forecast|saving|works/i);
});

test("a plan nobody edited is still kept with its own numbers", () => {
  labStore.reset();
  // A smaller program applied in Strategy Lab. In a new tab Strategy Lab starts from its defaults again.
  const applied = { ...scenario, capacity: 600, eligible_population: 4000 };
  const lab = { ...labInputs(labStore.get(), applied), state: labStore.get(), scenario: applied };
  assert.equal(lab.state.edit, null);
  const kept = readKept(writeKept(pinned(lab), "2026-12-31"))!;
  const reopened = labInputs({ ...initialLabState(), ...kept.state }, scenario);
  assert.equal(reopened.plan.places, 600);
  assert.equal(reopened.world.eligible, 4000);
  assert.equal(reopened.moved, true, "and the page says that Strategy Lab now has something else");
  assert.equal(readKept(writeKept(labStore.get(), "2026-12-31")), null, "a plan without numbers is not opened");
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
    change(value => { Object.assign(value.state, { ranges: { unitCost: { low: 0.9, high: 1.1 }, uptake: { low: 0.1, high: 900 } } }); }),
    change(value => { Object.assign(value.state, { ranges: {} }); }),
    change(value => { Object.assign(value.state, { edit: null }); }),
    change(value => { Object.assign(value.state, { drawn: [0.1, "much"] }); }),
    change(value => { Object.assign(value, { on: "2026-99-99" }); }),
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
  assert.deepEqual(views.views.map(view => view.to), ["/pilot", "/lab/route"]);
  assert.equal(activeStageView("/lab/route", views), "/lab/route");
  assert.match(pageTitleForPath("/lab/route"), /^Route to a decision/);
});
