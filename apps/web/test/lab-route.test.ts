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
import { ASK_KEYS, CLOSE_ENOUGH, TIE, askedFirst, askingOrder, channelFor, couldBreak, decisionRoute, rankQuestions, settledBy, standing, worstAnswer, type AskKey, type Channel } from "../src/lab/model/route.ts";
import { answerRule, bandText, limitStands, limitText, orderSummary, questionText, routeAnswer, routeFor, routeOrder, settledText, standings, stopEffect } from "../src/lab/routeWords.ts";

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

/** Turnout inside the planner's range that one exact answer leaves undecided, worked out apart from the model. */
function leftAt({ plan, world, ranges, promise }: Case, key: AskKey, value: number): number {
  const channel = channelFor(plan, { ...world, [key]: value }, { ...ranges, [key]: { low: value, high: value } }, promise);
  const span = (band: Range | null) => (band ? Math.max(0, Math.min(band.high, ranges.uptake.high) - Math.max(band.low, ranges.uptake.low)) : 0);
  return Math.max(0, span(channel.possible) - span(channel.sure));
}

test("no answer anywhere in a range leaves more undecided than the stated worst case", () => {
  let inside = 0;
  for (const [index, item] of [...presets, ...random].entries()) {
    const pick = numbers(index + 500);
    for (const key of ASK_KEYS) {
      const { low, high } = item.ranges[key];
      const worst = worstAnswer(item.plan, item.world, item.ranges, item.promise, key);
      assert.ok(Math.abs(leftAt(item, key, worst.at) - worst.left) < 1e-9, "the worst answer named really leaves that much");
      assert.ok(worst.atMost >= worst.left && worst.atMost - worst.left <= CLOSE_ENOUGH + 1e-9, "the guarantee is tight");
      // People, places and cents come whole, so those are the answers anyone could give.
      const whole = key === "eligible" ? 1 : key === "delivery" ? 1 / item.plan.places : 0.01 / item.plan.costPerPerson;
      const tries = [low, high, ...Array.from({ length: 50 }, (_, at) => Math.round((low + ((high - low) * (at + pick(0, 1))) / 50) / whole) * whole).filter(value => value >= low && value <= high)];
      for (const value of tries) assert.ok(leftAt(item, key, value) <= worst.atMost + 1e-9, `${key} ${value}`);
      if (worst.left > Math.max(leftAt(item, key, low), leftAt(item, key, high)) + 1e-2) inside += 1;
    }
  }
  assert.ok(inside > 10, `the worst answer often lies inside the range (${inside})`);
});

test("a worst answer hidden between evenly spaced tries is found", () => {
  // Found on 1 January 2027. One more dollar for each person pushes this plan over its budget, and the
  // undecided stretch jumps. Nine even tries step over it and report 28 points too few.
  const plan: LabPlan = { name: "Hidden", places: 3314, fixedCost: 17_048, costPerPerson: 479, months: 14, ...splitRunningCost(17_048, 3314, 0.5), timing: planTiming("early-rush", "build-up", null, 14) };
  const world: World = { eligible: 4118, uptake: 0.5982661450281739, delivery: 1, unitCost: 1 };
  const ranges = Object.fromEntries(UNKNOWN_KEYS.map(key => [key, defaultRange(key, world)])) as Record<(typeof UNKNOWN_KEYS)[number], Range>;
  const item: Case = { plan, world, ranges, promise: { minPeople: 1072, maxLeft: null, maxCostPerPerson: 590, maxBudget: 1_949_770 } };
  const { low, high } = ranges.unitCost;
  const nine = Math.max(...[1, ...Array.from({ length: 9 }, (_, at) => low + ((high - low) * at) / 8)].map(value => leftAt(item, "unitCost", value)));
  const worst = worstAnswer(plan, world, ranges, item.promise, "unitCost");
  assert.ok(worst.left - nine > 0.25, `${worst.left} against ${nine}`);
  assert.ok(worst.at > low + 0.05 && worst.at < high - 0.05, "and it is well inside the range");
});

test("the first question settles the plan by itself over the widest stretch, and a tie goes to the one closest to breaking", () => {
  let settling = 0, ties = 0;
  for (const { plan, world, ranges, promise } of [...presets, ...random]) {
    const rows = rankQuestions(plan, world, ranges, promise, ASK_KEYS), [first] = rows;
    assert.deepEqual([...rows.map(row => row.key)].sort(), [...ASK_KEYS].sort(), "every open question is ranked once");
    assert.equal(askingOrder(plan, world, ranges, promise, ASK_KEYS)[0], first!.key);
    const most = Math.max(...rows.map(row => row.settles)), even = rows.filter(row => row.settles >= most - TIE);
    assert.ok(even.includes(first!));
    assert.equal(first!.room, Math.min(...even.map(row => row.room)));
    if (first!.settles > TIE) settling += 1;
    if (even.length > 1) ties += 1;
    for (const row of rows) {
      assert.ok(row.settles >= 0 && row.settles <= 1 + 1e-9);
      assert.equal(row.breaks, couldBreak(holdInterval(plan, world, promise, row.key), ranges[row.key]));
      if (row.breaks) assert.ok(row.room < 1, "a question that could break the plan has less than all its room");
    }
  }
  assert.ok(settling > 20 && ties > 5, `both rules were tested where they make a difference (${settling}, ${ties})`);
});

test("asking in this order settles plans with fewer questions than any fixed order", () => {
  // The bench of 1 January 2027 in small. Answers are drawn evenly to compare orders, not to predict any.
  const settled = (item: Case, ranges: Ranges) => standing(channelFor(item.plan, item.world, ranges, item.promise), item.world.uptake) !== "possible";
  const sound = random.filter(item => keepsPromise(item.plan, item.world, item.promise) && !settled(item, item.ranges));
  const asked = (item: Case, truth: Record<AskKey, number>, next: (item: Case, ranges: Ranges, open: readonly AskKey[]) => AskKey): number => {
    let ranges = item.ranges, there = item, open: readonly AskKey[] = ASK_KEYS, count = 0;
    while (open.length > 0 && !settled(there, ranges)) {
      const key = next(there, ranges, open);
      ranges = { ...ranges, [key]: { low: truth[key], high: truth[key] } };
      there = { ...there, world: { ...there.world, [key]: truth[key] } };
      open = open.filter(other => other !== key);
      count += 1;
    }
    return count;
  };
  const fixed: readonly (readonly AskKey[])[] = [["eligible", "delivery", "unitCost"], ["eligible", "unitCost", "delivery"], ["delivery", "eligible", "unitCost"], ["delivery", "unitCost", "eligible"], ["unitCost", "eligible", "delivery"], ["unitCost", "delivery", "eligible"]];
  let ours = 0;
  const theirs = fixed.map(() => 0);
  for (const [index, item] of sound.entries()) {
    const pick = numbers(index + 3000);
    for (let turn = 0; turn < 10; turn++) {
      const truth = Object.fromEntries(ASK_KEYS.map(key => [key, pick(item.ranges[key].low, item.ranges[key].high)])) as Record<AskKey, number>;
      ours += asked(item, truth, (there, ranges, open) => rankQuestions(there.plan, there.world, ranges, there.promise, open, item.ranges.uptake)[0]!.key);
      fixed.forEach((order, at) => { theirs[at]! += asked(item, truth, (_, __, open) => order.find(key => open.includes(key))!); });
    }
  }
  assert.ok(sound.length > 8, `${sound.length} plans had something to settle`);
  assert.ok(ours < Math.min(...theirs), `${ours} questions against ${theirs.join(", ")}`);
});

test("the order does not depend on how the questions are listed", () => {
  for (const { plan, world, ranges, promise } of [...presets, ...random.slice(0, 20)]) {
    const first = rankQuestions(plan, world, ranges, promise, ASK_KEYS)[0]!, turned = rankQuestions(plan, world, ranges, promise, [...ASK_KEYS].reverse())[0]!;
    assert.ok(first.key === turned.key || (first.room === turned.room && Math.abs(first.settles - turned.settles) <= TIE), "unless nothing at all separates them");
  }
});

test("what one answer settles by itself is settled for every answer to the others", () => {
  let holding = 0, breaking = 0, open = 0;
  for (const [index, { plan, world, ranges, promise }] of [...presets, ...random].entries()) {
    const pick = numbers(index + 900);
    for (const key of ASK_KEYS) {
      const { holds, could } = settledBy(plan, world, ranges, promise, key), { low, high } = ranges[key], others = ASK_KEYS.filter(other => other !== key);
      for (let turn = 0; turn < 6; turn++) {
        const value = pick(low, high), span = high - low;
        // Right at a limit whole people and places decide; the claim is about either side of it.
        if ([holds?.low, holds?.high, could?.low, could?.high].some(edge => edge !== undefined && Math.abs(edge - value) < 4e-3 * span)) continue;
        const steps = [0, 0.2, 0.4, 0.6, 0.8, 1], at = (range: Range, share: number) => range.low + (range.high - range.low) * share;
        const kept = steps.flatMap(a => steps.map(b => keepsPromise(plan, { ...world, [key]: value, [others[0]!]: at(ranges[others[0]!], a), [others[1]!]: at(ranges[others[1]!], b) }, promise)));
        if (holds && value > holds.low && value < holds.high) { holding += 1; assert.ok(kept.every(Boolean), `${key} ${value} should always hold`); }
        else if (!could || value < could.low || value > could.high) { breaking += 1; assert.ok(!kept.some(Boolean), `${key} ${value} should always break`); }
        else { open += 1; assert.ok(!kept.every(Boolean), `${key} ${value} depends on the others`); }
      }
    }
  }
  assert.ok(holding > 30 && breaking > 30 && open > 100, `each claim was tested (${holding}, ${breaking}, ${open})`);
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

test("the page says why this order, and how steady it is", () => {
  const inputs = fresh(), state = initialLabState();
  const rows = standings(inputs, state);
  assert.deepEqual(rows.map(row => [row.key, row.breaks]), [["eligible", true], ["delivery", true], ["unitCost", false]]);
  // Even the best first question can leave almost the whole turnout range open, and the page has to say so.
  const worst = worstAnswer(inputs.plan, inputs.world, inputs.ranges, inputs.promise, "eligible");
  assert.ok(worst.atMost > 0.24 && worst.atMost < 0.25);
  assert.equal(orderSummary(inputs, state), "People eligible has the most answers that settle the plan by themselves, whatever the others turn out to be.");
  assert.equal(limitStands(inputs, "eligible", holdInterval(inputs.plan, inputs.world, inputs.promise, "eligible")), true);
  assert.equal(limitStands(inputs, "delivery", holdInterval(inputs.plan, inputs.world, inputs.promise, "delivery")), false);
  const steady = askedFirst(inputs.plan, inputs.world, inputs.ranges, inputs.promise, [], "eligible");
  assert.ok(steady.tried >= 10 && steady.other.every(key => key !== "eligible"));
  for (const key of ASK_KEYS) {
    const text = settledText(inputs, key);
    assert.doesNotMatch(text ?? "", /\bworks?\b|likely|probab/i);
  }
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
