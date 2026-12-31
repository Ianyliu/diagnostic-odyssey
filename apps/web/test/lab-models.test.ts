import assert from "node:assert/strict";
import test from "node:test";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";
import { createSeededRandom } from "../src/data/statDistributions.ts";
import { PILOT_STRATEGY_PRESETS, createPlanningScenarioDefaults } from "../src/data/planningScenarioDefaults.ts";
import { arrivalShares, clearTheLine, openingShares, planTiming, runCalendar, startedInTime } from "../src/lab/model/calendar.ts";
import { brokenAsPlanned, findAttack, repliesTo, type GameState } from "../src/lab/model/challenge.ts";
import { checkIn, corridor } from "../src/lab/model/commitment.ts";
import { measureDoubt, pickOption, pickSegments, type LabOption } from "../src/lab/model/firstQuestion.ts";
import { DEFAULT_LEARNING, detectable } from "../src/lab/model/learning.ts";
import { DOMAINS, axisFor, holdInterval, placesCovering, strictInterval, verdictWithin } from "../src/lab/model/limits.ts";
import {
  BAD_END, DEFAULT_PROMISE, PROMISE_PARTS, UNKNOWN_KEYS, defaultRange, evaluate, holdsPart, keepsPromise,
  coreShare, labInputProblem, planFromScenario, splitRunningCost, withPlaces, withUnknown, worldFromScenario,
  type LabPlan, type PlanPromise, type Ranges, type UnknownKey, type World
} from "../src/lab/model/plan.ts";

const base = createPlanningScenarioDefaults();
const plan = planFromScenario(base);
const world = worldFromScenario(base);
const rangesFor = (value: World): Ranges => ({
  uptake: defaultRange("uptake", value), eligible: defaultRange("eligible", value),
  delivery: defaultRange("delivery", value), unitCost: defaultRange("unitCost", value)
});
const ranges = rangesFor(world);
const clinic: LabOption = { ...plan, id: "clinic", name: "Clinic", places: 600, fixedCost: 120_000, costPerPerson: 220 };
const regional: LabOption = { ...plan, id: "regional" };
const ramp = planTiming("even", "build-up", null, 12)!;

/** Seeded cases over plans, worlds, promises with parts switched off, and every timing. */
function randomCases(count: number, seed: number, timed = true) {
  const random = createSeededRandom(seed);
  const between = (low: number, high: number) => low + (high - low) * random();
  const one = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
  return Array.from({ length: count }, () => {
    const months = one([1, 3, 6, 12, 18]);
    const places = Math.round(between(0, 5000)), fixedCost = Math.round(between(0, 500_000));
    const casePlan: LabPlan = {
      name: "case", places, fixedCost, ...splitRunningCost(fixedCost, places, one([0, 0.3, 0.5, 1])), costPerPerson: Math.round(between(0, 600)), months,
      timing: timed ? planTiming(one(["even", "slow-start", "early-rush"]), one(["even", "build-up", "late-opening"]), null, months) : null
    };
    const caseWorld: World = { eligible: Math.round(between(1, 20_000)), uptake: between(0.01, 0.6), delivery: between(0.6, 1), unitCost: between(0.8, 1.2) };
    const maybe = (value: number) => (random() < 0.2 ? null : value);
    const promise: PlanPromise = {
      minPeople: maybe(Math.round(between(1, 3000))), maxLeft: maybe(between(0, 0.6)),
      maxCostPerPerson: maybe(Math.round(between(200, 900))), maxBudget: maybe(Math.round(between(100_000, 2_000_000)))
    };
    return { plan: casePlan, world: caseWorld, promise };
  });
}

test("without timing the lab's quantities are the canonical engine's, for the default and every preset", () => {
  for (const values of [base, ...PILOT_STRATEGY_PRESETS.map(preset => ({ ...base, ...preset.values }))]) {
    const expected = calculateScenario(values);
    const outcome = evaluate(planFromScenario(values), worldFromScenario(values));
    assert.deepEqual(
      [outcome.demand, outcome.served, outcome.left, outcome.cost],
      [expected.intended_reach, expected.reached_participants, expected.capacity_gap, expected.program_resource_requirement]
    );
  }
});

test("timing can lose places but never serves more people than the engine allows", () => {
  for (const item of randomCases(400, 11)) {
    const timed = evaluate(item.plan, item.world), yearly = evaluate({ ...item.plan, timing: null }, item.world);
    assert.ok(timed.served <= yearly.served + 1e-9);
    assert.equal(timed.demand, yearly.demand);
    assert.ok(Math.abs(timed.served + timed.left - timed.demand) < 1e-6);
  }
  const everyMonth = { arrive: arrivalShares("even", 12), open: openingShares("even", 12) };
  assert.ok(Math.abs(startedInTime(4200, 3000, everyMonth) - 3000) < 1e-6);
  assert.equal(planTiming("even", "even", null, 12), null, "even arrivals and even places need no calendar");
});

test("moving an unknown towards its bad end never repairs that part of the promise", () => {
  for (const item of randomCases(500, 1)) for (const part of PROMISE_PARTS) for (const key of UNKNOWN_KEYS) {
    const end = BAD_END[part][key];
    const top = key === "eligible" ? 60_000 : DOMAINS[key].high;
    const holds = Array.from({ length: 25 }, (_, index) => (top * index) / 24)
      .map(value => holdsPart(part, evaluate(item.plan, withUnknown(item.world, key, value)), item.promise));
    if (!end) assert.equal(new Set(holds).size, 1, `${part} ignores ${key}`);
    else {
      const towardsBad = end === "high" ? holds : [...holds].reverse();
      assert.deepEqual(towardsBad, [...towardsBad].sort((a, b) => Number(b) - Number(a)), `${part} ${key}`);
    }
  }
});

test("breaking points agree with testing points all along the domain", () => {
  for (const item of randomCases(300, 2)) for (const key of UNKNOWN_KEYS) {
    const hold = holdInterval(item.plan, item.world, item.promise, key);
    const top = key === "eligible" ? 60_000 : DOMAINS[key].high;
    for (let index = 0; index <= 60; index++) {
      const value = (top * index) / 60;
      assert.equal(keepsPromise(item.plan, withUnknown(item.world, key, value), item.promise), hold !== null && value >= hold.low && value <= hold.high, `${key} ${value}`);
    }
  }
});

test("limits do not depend on the best guess or on how the map is cropped", () => {
  const expected = holdInterval(plan, world, DEFAULT_PROMISE, "uptake")!;
  assert.deepEqual([expected.lowBreaks, expected.highBreaks], ["maxCostPerPerson", "maxLeft"]);
  assert.ok(Math.abs(expected.low - 0.125) < 1e-4 && Math.abs(expected.high - 0.3125) < 1e-4, `${expected.low} ${expected.high}`);
  // A best guess far below the working stretch once made the lab say the plan never works.
  for (const uptake of [0.01, 0.05, 0.08, 0.9]) {
    const there = { ...world, uptake };
    const hold = holdInterval(plan, there, DEFAULT_PROMISE, "uptake");
    assert.deepEqual(hold, expected);
    const axis = axisFor("uptake", there, defaultRange("uptake", there), hold);
    assert.ok(axis.high >= uptake && axis.high <= 1);
  }
});

test("the verdict over all ranges at once agrees with brute force, with and without timing", () => {
  const seen = new Set<string>();
  for (const item of randomCases(500, 3)) {
    const itemRanges = rangesFor(item.world);
    const verdict = verdictWithin(item.plan, item.world, itemRanges, item.promise);
    seen.add(verdict);
    let kept = 0, total = 0;
    const at = (key: UnknownKey, index: number) => itemRanges[key].low + ((itemRanges[key].high - itemRanges[key].low) * index) / 6;
    for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) for (let c = 0; c < 7; c++) for (const d of [0, 6]) {
      total += 1;
      if (keepsPromise(item.plan, { uptake: at("uptake", a), eligible: at("eligible", b), delivery: at("delivery", c), unitCost: at("unitCost", d) }, item.promise)) kept += 1;
    }
    if (kept === total) assert.equal(verdict, "always");
    else if (kept > 0) assert.equal(verdict, "sometimes");
    else assert.notEqual(verdict, "always");
  }
  assert.deepEqual([...seen].sort(), ["always", "never", "sometimes"]);
});

test("the advice about places agrees with trying every number of places", () => {
  const kinds = new Set<string>();
  for (const item of randomCases(400, 5)) {
    if (item.plan.places < 50) continue;
    const key = UNKNOWN_KEYS[Math.round(item.world.eligible) % 4]!;
    const range = defaultRange(key, item.world);
    const cover = placesCovering(item.plan, item.world, item.promise, key, range);
    kinds.add(cover.kind);
    const works = (places: number) => (["low", "high"] as const).every(end =>
      keepsPromise(withPlaces(item.plan, places), withUnknown(item.world, key, range[end]), item.promise));
    const low = cover.kind === "covers" ? cover.low : 0, high = cover.kind === "covers" ? cover.high ?? Infinity : 0;
    for (let index = 1; index <= 150; index++) {
      const places = 200 * index;
      // Staffing is rounded to whole places, so skip numbers right at an edge.
      if (cover.kind === "covers" && (Math.abs(places - low) < 5 || Math.abs(places - high) < 5)) continue;
      assert.equal(works(places), cover.kind === "covers" && places >= low && places <= high, `${cover.kind} ${key} ${places} ${JSON.stringify(cover)}`);
    }
  }
  assert.deepEqual([...kinds].sort(), ["conflict", "covers", "hopeless"]);
  // The low end caps the places and the high end needs them.
  const pinch = placesCovering(plan, world, DEFAULT_PROMISE, "uptake", { low: 0.1, high: 0.35 });
  assert.deepEqual(pinch, { kind: "conflict", needs: { end: "high", breaks: "maxLeft", places: 3360 }, allows: { end: "low", breaks: "maxCostPerPerson", places: 1800 } });
});

test("a small program that works is found even when people arrive slowly", () => {
  const small: LabPlan = { ...plan, places: 100, fixedCost: 10_000, core: 0, rate: 100, timing: planTiming("slow-start", "even", null, 12) };
  const there: World = { eligible: 100, uptake: 1, delivery: 1, unitCost: 1 };
  const promise: PlanPromise = { minPeople: null, maxLeft: null, maxCostPerPerson: 420, maxBudget: null };
  const cover = placesCovering(small, there, promise, "uptake", { low: 1, high: 1 });
  assert.equal(cover.kind, "covers");
  assert.ok(cover.kind === "covers" && cover.high! >= 70 && cover.high! <= 80, JSON.stringify(cover));
});

test("a promise met exactly is kept, although timed totals are fractional", () => {
  const timed: LabPlan = { ...plan, places: 700, timing: planTiming("early-rush", "even", null, 12) };
  assert.equal(keepsPromise(timed, { ...world, eligible: 2000, uptake: 0.25 }, { minPeople: 500, maxLeft: null, maxCostPerPerson: null, maxBudget: null }), true);
});

test("part of running cost stays the same at any size and the rest comes with each place", () => {
  assert.deepEqual([plan.core, plan.rate, coreShare(plan)], [150_000, 50, 0.5]);
  assert.equal(withPlaces(plan, 6000).fixedCost, 450_000);
  assert.equal(withPlaces(plan, 0).fixedCost, 150_000);
  assert.equal(withPlaces(withPlaces(plan, 0), 3000).fixedCost, plan.fixedCost, "passing through zero loses nothing");
  assert.equal(withPlaces({ ...plan, ...splitRunningCost(plan.fixedCost, plan.places, 1) }, 6000).fixedCost, plan.fixedCost);
  assert.equal(withPlaces({ ...plan, ...splitRunningCost(plan.fixedCost, plan.places, 0) }, 6000).fixedCost, plan.fixedCost * 2);
  assert.deepEqual(splitRunningCost(300_000, 0, 0.5), { core: 300_000, rate: 0 }, "with no places there is no cost per place to make up");
});

test("when no size works at one end, the advice says so instead of inventing a trade-off", () => {
  const flat: LabPlan = { ...plan, ...splitRunningCost(plan.fixedCost, plan.places, 0) };
  const cover = placesCovering(flat, world, { minPeople: null, maxLeft: null, maxCostPerPerson: 399.99, maxBudget: null }, "uptake", { low: 0.25, high: 0.25 });
  assert.equal(cover.kind, "hopeless");
});

test("leaving nobody without a place is possible, at any size of program", () => {
  const timed: LabPlan = { ...plan, months: 18, timing: planTiming("early-rush", "even", null, 18) };
  const there: World = { eligible: 18_000, uptake: 0.35, delivery: 1, unitCost: 1 };
  const cover = placesCovering(timed, there, { minPeople: null, maxLeft: 0, maxCostPerPerson: null, maxBudget: null }, "uptake", { low: 0.35, high: 0.35 });
  assert.equal(cover.kind, "covers");
  if (cover.kind === "covers") assert.ok(keepsPromise(withPlaces(timed, cover.low + 1), there, { minPeople: null, maxLeft: 0, maxCostPerPerson: null, maxBudget: null }));
});

test("too small a program can cost too much per person, and so can too large a one", () => {
  const cover = placesCovering(plan, world, { minPeople: null, maxLeft: null, maxCostPerPerson: 420, maxBudget: null }, "uptake", { low: 0.25, high: 0.25 });
  assert.ok(cover.kind === "covers" && cover.low > 1000 && cover.high !== null && cover.high > 3000 && cover.high < 4500, JSON.stringify(cover));
});

test("with one option the choice is to go ahead or not; with more, only the analyst's rule decides", () => {
  assert.equal(pickOption([regional, clinic], world, DEFAULT_PROMISE, null), "regional");
  assert.equal(pickOption([regional, clinic], { ...world, uptake: 0.02 }, DEFAULT_PROMISE, null), null);
  const both: World = { eligible: 5_000, uptake: 0.13, delivery: 1, unitCost: 1 };
  const loose: PlanPromise = { minPeople: 1, maxLeft: 0.5, maxCostPerPerson: null, maxBudget: null };
  assert.equal(pickOption([clinic, regional], both, loose, "cheapest"), "clinic");
  assert.equal(pickOption([clinic, regional], both, loose, "most-people"), "regional");
  const segments = pickSegments([clinic, regional], world, ranges, DEFAULT_PROMISE, "cheapest", "uptake");
  assert.equal(segments[0]!.from, ranges.uptake.low);
  assert.equal(segments.at(-1)!.to, ranges.uptake.high);
  segments.slice(1).forEach((segment, index) => assert.equal(segment.from, segments[index]!.to));
  for (const segment of segments) {
    assert.equal(pickOption([clinic, regional], withUnknown(world, "uptake", (segment.from + segment.to) / 2), DEFAULT_PROMISE, "cheapest"), segment.pick);
  }
});

test("more answers never leave more wrong choices, and the best sets really are the best", () => {
  for (const [options, rule] of [[[regional], null], [[regional, clinic], "cheapest"], [[clinic], null]] as const) {
    const doubt = measureDoubt(options, world, ranges, DEFAULT_PROMISE, rule);
    assert.equal(doubt.tested, 9 ** 4);
    let previous = doubt.wrongNow;
    for (const set of doubt.best) { assert.ok(set.wrong <= previous); previous = set.wrong; }
    assert.equal(previous, 0, "knowing everything settles it");
    assert.equal(doubt.best[0]!.wrong, Math.min(...Object.values(doubt.alone)));
  }
  // An unknown with no spread is already answered.
  const known = measureDoubt([regional], world, { ...ranges, uptake: { low: world.uptake, high: world.uptake } }, DEFAULT_PROMISE, null);
  assert.equal(known.tested, 9 ** 3);
  assert.equal(known.alone.uptake, known.wrongNow);
  assert.ok(known.idle.includes("uptake"));
});

test("how much of the range breaks the plan is about the plan, whatever it is compared with", () => {
  const alone = measureDoubt([regional], world, ranges, DEFAULT_PROMISE, null);
  assert.equal(alone.broken, alone.tested - [...Array(1)].reduce(() => alone.leading === null ? alone.wrongNow : alone.tested - alone.wrongNow, 0));
  for (const rule of ["cheapest", "most-people"] as const) assert.equal(measureDoubt([regional, clinic], world, ranges, DEFAULT_PROMISE, rule).broken, alone.broken);
});

test("an unknown is called idle only if leaving it out causes no wrong choice at all", () => {
  for (const values of [base, ...PILOT_STRATEGY_PRESETS.map(preset => ({ ...base, ...preset.values }))]) {
    const there = worldFromScenario(values), own = { ...planFromScenario(values), id: "yours" }, spread = rangesFor(there);
    const doubt = measureDoubt([own], there, spread, DEFAULT_PROMISE, null, 7);
    for (const key of UNKNOWN_KEYS) {
      // Independently: does the choice ever change along this unknown while the other three stand still?
      let matters = false;
      const steps = Array.from({ length: 7 }, (_, index) => index / 6);
      const at = (name: UnknownKey, step: number) => spread[name].low + (spread[name].high - spread[name].low) * step;
      const others = UNKNOWN_KEYS.filter(name => name !== key);
      for (const a of steps) for (const b of steps) for (const c of steps) {
        const fixed = { ...there, [others[0]!]: at(others[0]!, a), [others[1]!]: at(others[1]!, b), [others[2]!]: at(others[2]!, c) };
        if (new Set(steps.map(step => pickOption([own], { ...fixed, [key]: at(key, step) }, DEFAULT_PROMISE, null))).size > 1) matters = true;
      }
      assert.equal(doubt.idle.includes(key), !matters, `${values.capacity} ${key}`);
    }
    // The Focused Clinic preset once told people to ignore turnout, the unknown that mattered most.
    assert.ok(!doubt.idle.includes("uptake"));
  }
});

test("the calendar accounts for every person and every place, first come first served", () => {
  for (const arrivals of ["even", "slow-start", "early-rush"] as const) for (const staffing of ["even", "build-up", "late-opening"] as const) {
    for (const [people, places, months] of [[3000, 3000, 12], [0, 500, 6], [4800, 3000, 12], [7, 100, 5], [100, 0, 3], [900, 600, 1]] as const) {
      const come = arrivalShares(arrivals, months).map(share => share * people), open = openingShares(staffing, months).map(share => share * places);
      const result = runCalendar(come, open);
      assert.ok(Math.abs(result.totalArrivals - people) < 1e-6);
      assert.ok(Math.abs(result.started + result.months.at(-1)!.waiting - people) < 1e-6);
      assert.ok(Math.abs(result.started + result.unused - result.totalPlaces) < 1e-6);
      assert.ok(Math.abs(result.started - startedInTime(people, places, { arrive: arrivalShares(arrivals, months), open: openingShares(staffing, months) })) < 1e-6);
      // Even arrivals into enough even places: nobody waits, not even through rounding.
      if (arrivals === "even" && staffing === "even" && people <= places) assert.equal(result.longestLine.people, 0);
    }
  }
  const small = runCalendar([10, 0, 0, 5], [0, 4, 6, 5]);
  assert.deepEqual(small.months.map(month => month.waiting), [10, 6, 0, 0]);
  assert.equal(small.longestWait, 2);
  assert.deepEqual(small.longestLine, { month: 1, people: 10 });
  assert.equal(runCalendar([10], [4]).stillWaiting, 6);
});

test("a yearly total that fits can still leave people waiting, and clearing the line is minimal", () => {
  const come = arrivalShares("even", 12).map(share => share * 3000), open = openingShares("build-up", 12).map(share => share * 3000);
  assert.equal(evaluate(plan, world).left, 0);
  assert.equal(Math.round(runCalendar(come, open).stillWaiting), 375);
  assert.equal(Math.round(evaluate({ ...plan, timing: ramp }, world).left), 375, "the plan and the calendar say the same");
  const cleared = clearTheLine(come, open, 5)!;
  assert.equal(runCalendar(come, cleared).stillWaiting, 0);
  assert.deepEqual(cleared.slice(0, 4), open.slice(0, 4));
  assert.ok(runCalendar(come, cleared.map((value, index) => (index >= 4 ? value - 1 : value))).stillWaiting > 0);
  assert.equal(clearTheLine([0, 5], [0, 0], 3), null);
});

test("the challenge finds the fewest things that must go wrong, and offers only replies that work", () => {
  let attacks = 0, survived = 0;
  const kinds = new Set<string>();
  for (const item of randomCases(600, 4)) {
    const state: GameState = { ...item, ranges: rangesFor(item.world), accepted: [] };
    if (brokenAsPlanned(state).length > 0) continue;
    const attack = findAttack(state);
    assert.equal(attack === null, verdictWithin(state.plan, state.world, state.ranges, state.promise) === "always");
    if (!attack) { survived += 1; continue; }
    attacks += 1;
    assert.ok(!holdsPart(attack.part, evaluate(state.plan, attack.worst), state.promise));
    assert.ok(!holdsPart(attack.part, evaluate(state.plan, attack.breaking), state.promise));
    if (attack.keys.length > 1) {
      for (const key of UNKNOWN_KEYS) for (const end of ["low", "high"] as const) {
        assert.ok(keepsPromise(state.plan, withUnknown(state.world, key, state.ranges[key][end]), state.promise), "a single change would have been found first");
      }
    }
    for (const reply of repliesTo(state, attack)) {
      kinds.add(reply.kind);
      if (reply.kind === "cut-running-cost") assert.ok(Math.abs(withPlaces(reply.next.plan, reply.next.plan.places).fixedCost - reply.next.plan.fixedCost) < 1e-6, "the cut also applies to places added later");
      const again = findAttack(reply.next);
      assert.ok(!(again && again.part === attack.part && again.keys.join() === attack.keys.join()), `${reply.kind} must stop ${attack.part} by ${attack.keys.join("+")}`);
      assert.deepEqual(brokenAsPlanned(reply.next), [], `${reply.kind} must leave the plan working at the best guess`);
      // Turnout cannot be confirmed before a pilot starts. Everything else can.
      if (reply.kind === "confirm-first") assert.notEqual(attack.keys[0], "uptake");
      if (reply.kind === "watch") assert.equal(attack.keys[0], "uptake");
    }
  }
  assert.ok(attacks > 40 && survived > 0, `${attacks} attacks, ${survived} survived`);
  for (const kind of ["add-places", "cut-places", "relax-promise", "confirm-first", "watch", "accept"]) assert.ok(kinds.has(kind), kind);
});

test("answering every attack ends the game", () => {
  for (const timing of [null, ramp]) {
    let state: GameState = { plan: { ...plan, timing }, world, ranges, promise: DEFAULT_PROMISE, accepted: [] };
    let rounds = 0;
    for (let attack = findAttack(state); attack; attack = findAttack(state)) {
      rounds += 1;
      assert.ok(rounds <= 40);
      const replies = repliesTo(state, attack);
      state = (replies.find(reply => reply.kind === "confirm-first" || reply.kind === "watch") ?? replies.at(-1)!).next;
    }
    assert.ok(rounds >= 2);
  }
});

test("the smallest detectable difference matches the textbook case and shrinks with people, sites and follow-up", () => {
  // Independent people, many sites: the usual normal approximation, (1.960 + 0.842) x SE.
  const plain = detectable(1000, { baseline: 0.4, sitesPerGroup: 500, similarity: 0, followUp: 1 })!;
  const other = 0.4 + plain.rise!;
  const expected = 2.8016 * Math.sqrt((0.24 + other * (1 - other)) / 1000);
  assert.ok(Math.abs(plain.rise! - expected) < 2e-4, `${plain.rise} ${expected}`);

  const at = (people: number, change = {}) => detectable(people, { ...DEFAULT_LEARNING, ...change })!.rise!;
  assert.ok(at(3000) < at(600));
  assert.ok(at(3000, { sitesPerGroup: 12 }) < at(3000));
  assert.ok(at(3000, { followUp: 0.95 }) < at(3000));
  assert.ok(at(3000, { similarity: 0.05 }) > at(3000));
  // Clustering puts a ceiling, sites / similarity, on what more people at the same sites can add.
  assert.ok(detectable(1e8, DEFAULT_LEARNING)!.effective <= 300 + 1e-6);
  assert.equal(detectable(3000, { ...DEFAULT_LEARNING, sitesPerGroup: 1 }), null, "one site per group cannot be read");
  assert.equal(detectable(10, DEFAULT_LEARNING), null);
});

test("the corridor ends at the limits, follows the calendar, and never excludes a plan that works", () => {
  const yearly = corridor(plan, world, ranges, DEFAULT_PROMISE, "even")!;
  assert.deepEqual([yearly.months[11]!.low, yearly.months[11]!.plan, yearly.months[11]!.high], [1500, 3000, 3750]);
  // A build-up loses places, so the upper limit has to come down with it.
  const timed = corridor({ ...plan, timing: ramp }, world, ranges, DEFAULT_PROMISE, "even")!;
  assert.ok(timed.months[11]!.high! < 3300, String(timed.months[11]!.high));
  assert.equal(checkIn(timed.months[2]!, 900), "above", "900 by month three once read as fine while a quarter would be left out");

  for (const item of randomCases(300, 7)) {
    const pattern = "even" as const, months = item.plan.months;
    const timedPlan = { ...item.plan, timing: planTiming(pattern, "build-up", null, months) };
    const lines = corridor(timedPlan, item.world, rangesFor(item.world), item.promise, pattern);
    const works = keepsPromise(timedPlan, item.world, item.promise);
    if (!lines) { assert.equal(works, false); continue; }
    if (works) for (const month of lines.months) assert.equal(checkIn(month, month.plan), "inside");
    if (!lines.safe) continue;
    lines.safe.forEach((safe, index) => {
      const outer = lines.months[index]!;
      assert.ok((safe.low ?? 0) >= (outer.low ?? 0) - 1 && (safe.high ?? Infinity) <= (outer.high ?? Infinity) + 1);
    });
  }
});

test("the safe corridor holds with staffing and cost at either end of their ranges", () => {
  let checked = 0;
  for (const item of randomCases(300, 8)) {
    const itemRanges = rangesFor(item.world);
    const strict = strictInterval(item.plan, item.world, itemRanges, item.promise, "uptake", ["delivery", "unitCost"]);
    if (!strict) continue;
    checked += 1;
    for (const share of [0.02, 0.5, 0.98]) for (const delivery of ["low", "high"] as const) for (const unitCost of ["low", "high"] as const) {
      const there = { ...item.world, uptake: strict.low + (strict.high - strict.low) * share, delivery: itemRanges.delivery[delivery], unitCost: itemRanges.unitCost[unitCost] };
      assert.ok(keepsPromise(item.plan, there, item.promise));
    }
  }
  assert.ok(checked > 30);
});

test("inputs the lab cannot draw are refused with a reason", () => {
  assert.equal(labInputProblem(plan, world), null);
  assert.match(labInputProblem({ ...plan, places: 1e12 }, world)!, /too large/);
  assert.match(labInputProblem({ ...plan, months: 0 }, world)!, /horizon/);
  assert.match(labInputProblem(plan, { ...world, uptake: NaN })!, /not a number/);
});
