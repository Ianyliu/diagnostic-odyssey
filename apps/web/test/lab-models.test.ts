import assert from "node:assert/strict";
import test from "node:test";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";
import { createSeededRandom } from "../src/data/statDistributions.ts";
import { PILOT_STRATEGY_PRESETS, createPlanningScenarioDefaults } from "../src/data/planningScenarioDefaults.ts";
import { arrivalsByMonth, clearTheLine, placesByMonth, runCalendar } from "../src/lab/model/calendar.ts";
import { brokenAsPlanned, findAttack, repliesTo, type GameState } from "../src/lab/model/challenge.ts";
import { checkIn, corridor } from "../src/lab/model/commitment.ts";
import { orderQuestions, pickOption, pickSegments, type LabOption } from "../src/lab/model/firstQuestion.ts";
import { DEFAULT_LEARNING, detectable, informationCeiling } from "../src/lab/model/learning.ts";
import { axisFor, holdInterval, verdictWithin } from "../src/lab/model/limits.ts";
import {
  BAD_END, DEFAULT_PROMISE, PROMISE_PARTS, UNKNOWN_KEYS, defaultRange, evaluate, holdsPart, keepsPromise,
  labInputProblem, planFromScenario, withUnknown, worldFromScenario,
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
const clinic: LabOption = { id: "clinic", name: "Clinic", places: 600, fixedCost: 120_000, costPerPerson: 220, months: 12 };
const regional: LabOption = { ...plan, id: "regional" };

/** Seeded cases spread over plans, worlds and promises, including switched-off parts. */
function randomCases(count: number, seed: number) {
  const random = createSeededRandom(seed);
  const between = (low: number, high: number) => low + (high - low) * random();
  return Array.from({ length: count }, () => {
    const casePlan: LabPlan = { name: "case", places: Math.round(between(0, 5000)), fixedCost: Math.round(between(0, 500_000)), costPerPerson: Math.round(between(0, 600)), months: 12 };
    const caseWorld: World = { eligible: Math.round(between(1, 20_000)), uptake: between(0.01, 0.6), delivery: between(0.6, 1), unitCost: between(0.8, 1.2) };
    const maybe = (value: number) => (random() < 0.2 ? null : value);
    const promise: PlanPromise = {
      minPeople: maybe(Math.round(between(1, 3000))), maxTurnedAway: maybe(between(0, 0.6)),
      maxCostPerPerson: maybe(Math.round(between(200, 900))), maxBudget: maybe(Math.round(between(100_000, 2_000_000)))
    };
    return { plan: casePlan, world: caseWorld, promise };
  });
}

test("the lab's quantities are the canonical engine's, for the default and every preset", () => {
  for (const values of [base, ...PILOT_STRATEGY_PRESETS.map(preset => ({ ...base, ...preset.values }))]) {
    const expected = calculateScenario(values);
    const outcome = evaluate(planFromScenario(values), worldFromScenario(values));
    assert.deepEqual(
      [outcome.demand, outcome.served, outcome.turnedAway, outcome.cost],
      [expected.intended_reach, expected.reached_participants, expected.capacity_gap, expected.program_resource_requirement]
    );
  }
});

test("moving an unknown towards its bad end never repairs that part of the promise", () => {
  for (const item of randomCases(400, 1)) {
    for (const part of PROMISE_PARTS) for (const key of UNKNOWN_KEYS) {
      const end = BAD_END[part][key];
      const axis = axisFor(key, item.world, defaultRange(key, item.world));
      const holds = Array.from({ length: 25 }, (_, index) => axis.low + ((axis.high - axis.low) * index) / 24)
        .map(value => holdsPart(part, evaluate(item.plan, withUnknown(item.world, key, value)), item.promise));
      if (!end) assert.equal(new Set(holds).size, 1, `${part} ignores ${key}`);
      else {
        const towardsBad = end === "high" ? holds : [...holds].reverse();
        assert.deepEqual(towardsBad, [...towardsBad].sort((a, b) => Number(b) - Number(a)), `${part} ${key}`);
      }
    }
  }
});

test("breaking points agree with testing every point along the axis", () => {
  for (const item of randomCases(300, 2)) for (const key of UNKNOWN_KEYS) {
    const axis = axisFor(key, item.world, defaultRange(key, item.world));
    const hold = holdInterval(item.plan, item.world, item.promise, key, axis);
    for (let index = 0; index <= 60; index++) {
      const value = axis.low + ((axis.high - axis.low) * index) / 60;
      const inside = hold !== null && value >= hold.low && value <= hold.high;
      assert.equal(keepsPromise(item.plan, withUnknown(item.world, key, value), item.promise), inside, `${key} ${value}`);
    }
  }
});

test("the default plan has a breaking point on each side of its uptake", () => {
  const hold = holdInterval(plan, world, DEFAULT_PROMISE, "uptake", axisFor("uptake", world, ranges.uptake));
  assert.ok(hold);
  assert.deepEqual([hold.lowBreaks, hold.highBreaks], ["maxCostPerPerson", "maxTurnedAway"]);
  assert.ok(Math.abs(hold.low - 0.125) < 1e-4 && Math.abs(hold.high - 0.3125) < 1e-4, `${hold.low} ${hold.high}`);
});

test("the verdict over all ranges at once agrees with brute force", () => {
  const seen = new Set<string>();
  for (const item of randomCases(500, 3)) {
    const itemRanges = rangesFor(item.world);
    const verdict = verdictWithin(item.plan, item.world, itemRanges, item.promise);
    seen.add(verdict);
    let kept = 0, total = 0;
    const at = (key: UnknownKey, index: number) =>
      itemRanges[key].low + ((itemRanges[key].high - itemRanges[key].low) * index) / 6;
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

test("an option is picked only if it keeps the promise, and the analyst's rule decides between them", () => {
  const both: World = { eligible: 5_000, uptake: 0.13, delivery: 1, unitCost: 1 };
  const loose: PlanPromise = { minPeople: 1, maxTurnedAway: 0.5, maxCostPerPerson: null, maxBudget: null };
  assert.equal(pickOption([clinic, regional], both, loose, "cheapest"), "clinic");
  assert.equal(pickOption([clinic, regional], both, loose, "most-people"), "regional");
  assert.equal(pickOption([clinic, regional], both, { ...loose, minPeople: 9_999 }, "cheapest"), null);
  const segments = pickSegments([clinic, regional], world, ranges, DEFAULT_PROMISE, "cheapest", "uptake");
  assert.equal(segments[0]!.from, ranges.uptake.low);
  assert.equal(segments.at(-1)!.to, ranges.uptake.high);
  segments.slice(1).forEach((segment, index) => assert.equal(segment.from, segments[index]!.to));
  for (const segment of segments) {
    assert.equal(pickOption([clinic, regional], withUnknown(world, "uptake", (segment.from + segment.to) / 2), DEFAULT_PROMISE, "cheapest"), segment.pick);
  }
});

test("each answered question leaves the same number of wrong choices or fewer, and all four leave none", () => {
  const order = orderQuestions([clinic, regional], world, ranges, DEFAULT_PROMISE, "cheapest");
  assert.equal(order.tested, 9 ** 4);
  assert.deepEqual(new Set(order.steps.map(step => step.key)), new Set(UNKNOWN_KEYS));
  let previous = order.wrongNow;
  for (const step of order.steps) { assert.ok(step.wrong <= previous); previous = step.wrong; }
  assert.equal(previous, 0);
  assert.equal(order.steps[0]!.wrong, Math.min(...Object.values(order.alone)), "the first step is the best single question");
  // An unknown with no spread is already answered.
  const fixed = { ...ranges, uptake: { low: world.uptake, high: world.uptake } };
  const known = orderQuestions([clinic, regional], world, fixed, DEFAULT_PROMISE, "cheapest");
  assert.equal(known.tested, 9 ** 3);
  assert.equal(known.alone.uptake, known.wrongNow);
});

test("the calendar keeps every person and place, and never starts more people than the yearly totals allow", () => {
  for (const arrivals of ["even", "slow-start", "early-rush"] as const) for (const staffing of ["even", "build-up", "late-opening"] as const) {
    for (const [people, places, months] of [[3000, 3000, 12], [0, 500, 6], [4800, 3000, 12], [7, 100, 5], [100, 0, 3], [900, 600, 1]] as const) {
      const come = arrivalsByMonth(arrivals, people, months);
      assert.equal(come.reduce((a, b) => a + b, 0), people);
      const result = runCalendar(come, placesByMonth(staffing, places, months));
      assert.equal(result.started + result.stillWaiting, people);
      assert.equal(result.started + result.unused, result.totalPlaces);
      assert.ok(result.started <= Math.min(people, places));
      if (arrivals === "even" && staffing === "even") {
        assert.ok(Math.min(people, places) - result.started <= months, "evenly spread, the calendar matches the yearly total up to rounding");
      }
    }
  }
});

test("waits follow first come, first served", () => {
  const result = runCalendar([10, 0, 0, 5], [0, 4, 6, 5]);
  assert.deepEqual(result.months.map(month => month.waiting), [10, 6, 0, 0]);
  assert.equal(result.longestWait, 2);
  assert.deepEqual(result.longestLine, { month: 1, people: 10 });
  assert.equal(runCalendar([10], [4]).stillWaiting, 6);
});

test("a yearly total that fits can still leave people waiting, and clearing the line is minimal", () => {
  const come = arrivalsByMonth("even", 3000, 12);
  const places = placesByMonth("build-up", 3000, 12);
  assert.equal(evaluate(plan, world).turnedAway, 0);
  assert.ok(runCalendar(come, places).stillWaiting > 0);
  const cleared = clearTheLine(come, places, 5)!;
  assert.equal(runCalendar(come, cleared).stillWaiting, 0);
  assert.deepEqual(cleared.slice(0, 4), places.slice(0, 4));
  const oneLess = cleared.map((value, index) => (index >= 4 ? value - 1 : value));
  assert.ok(runCalendar(come, oneLess).stillWaiting > 0);
  assert.equal(clearTheLine([0, 5], [0, 0], 3), null);
});

test("the opponent finds the fewest things that must go wrong, and every reply offered stops that attack", () => {
  let attacks = 0, survived = 0;
  for (const item of randomCases(400, 4)) {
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
      const again = findAttack(reply.next);
      const same = again && again.part === attack.part && again.keys.join() === attack.keys.join();
      assert.ok(!same, `${reply.kind} must stop ${attack.part} by ${attack.keys.join("+")}`);
    }
  }
  assert.ok(attacks > 30 && survived > 0, `${attacks} attacks, ${survived} survived`);
});

test("answering every attack ends the game", () => {
  let state: GameState = { plan, world, ranges, promise: DEFAULT_PROMISE, accepted: [] };
  let rounds = 0;
  for (let attack = findAttack(state); attack; attack = findAttack(state)) {
    rounds += 1;
    assert.ok(rounds <= 40);
    const replies = repliesTo(state, attack);
    state = (replies.find(reply => reply.kind === "confirm-first") ?? replies.at(-1)!).next;
  }
  assert.ok(rounds >= 2);
});

test("the smallest visible difference matches the textbook case and shrinks with people, sites and follow-up", () => {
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
  // Clustering puts a ceiling on what more people at the same sites can add.
  assert.equal(informationCeiling(DEFAULT_LEARNING), 300);
  assert.ok(detectable(1e8, DEFAULT_LEARNING)!.effective <= 300 + 1e-6);
  assert.equal(detectable(3000, { ...DEFAULT_LEARNING, sitesPerGroup: 1 }), null, "one site per group cannot be read");
  assert.equal(detectable(10, DEFAULT_LEARNING), null);
});

test("the agreed corridor ends at the breaking points and brackets the plan", () => {
  const months = corridor(plan, world, ranges, DEFAULT_PROMISE, "even")!;
  assert.equal(months.length, 12);
  assert.deepEqual([months[11]!.low, months[11]!.plan, months[11]!.high], [1500, 3000, 3750]);
  for (const month of months) {
    assert.ok(month.low! <= month.plan && month.plan <= month.high!);
    assert.equal(checkIn(month, month.plan), "inside");
    assert.equal(checkIn(month, month.low! - 1), "below");
    assert.equal(checkIn(month, month.high! + 1), "above");
  }
  assert.equal(corridor(plan, world, ranges, { ...DEFAULT_PROMISE, minPeople: 9_999 }, "even"), null);
});

test("inputs the lab cannot draw are refused with a reason", () => {
  assert.equal(labInputProblem(plan, world), null);
  assert.match(labInputProblem({ ...plan, places: 1e12 }, world)!, /too large/);
  assert.match(labInputProblem({ ...plan, months: 0 }, world)!, /horizon/);
  assert.match(labInputProblem(plan, { ...world, uptake: NaN })!, /not a number/);
});
