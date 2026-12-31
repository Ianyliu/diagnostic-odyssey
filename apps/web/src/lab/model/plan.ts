import type { Scenario } from "@diagnostic-odyssey/contracts";
import {
  intendedReach,
  programResourceRequirement,
  reachedParticipants
} from "@diagnostic-odyssey/scenario-engine";
import { startedInTime, type Timing } from "./calendar.ts";

/**
 * Strategy Lab concepts: the shared vocabulary.
 *
 * The production form holds its inputs side by side, although some are choices a planner makes and
 * others are facts about the world a planner does not know yet. Everything in the lab starts from that
 * split. Quantities always come from the canonical scenario engine; nothing here estimates an effect,
 * a saving or a probability.
 */

/** What the planner chooses. */
export interface LabPlan {
  readonly name: string;
  readonly places: number;
  readonly fixedCost: number;
  readonly costPerPerson: number;
  readonly months: number;
  /** The part of running cost that is the same at any size, and the part that comes with each place. */
  readonly core: number;
  readonly rate: number;
  /** When places open and people arrive. Null compares yearly totals, exactly as Strategy Lab does. */
  readonly timing: Timing | null;
}

/** What the planner does not know. `delivery` and `unitCost` are relative to the plan (1 = as planned). */
export interface World {
  readonly eligible: number;
  readonly uptake: number;
  readonly delivery: number;
  readonly unitCost: number;
}

export type UnknownKey = keyof World;
export const UNKNOWN_KEYS: readonly UnknownKey[] = ["uptake", "eligible", "delivery", "unitCost"];

export interface Range { readonly low: number; readonly high: number }
export type Ranges = Readonly<Record<UnknownKey, Range>>;

/** What the plan has to deliver. A null part is switched off. */
export interface PlanPromise {
  readonly minPeople: number | null;
  /** Share of the people who come forward and are never served: turned away, or still waiting at the end. */
  readonly maxLeft: number | null;
  readonly maxCostPerPerson: number | null;
  readonly maxBudget: number | null;
}

export type PromisePart = keyof PlanPromise;
export const PROMISE_PARTS: readonly PromisePart[] = ["minPeople", "maxLeft", "maxCostPerPerson", "maxBudget"];

export interface Outcome {
  /** People who come forward. */
  readonly demand: number;
  /** Places actually staffed. */
  readonly staffed: number;
  /** Whole people when comparing yearly totals; may be fractional once timing is involved. */
  readonly served: number;
  readonly left: number;
  readonly cost: number;
}

/** Examples only, and labelled as examples wherever they appear until the analyst changes or confirms them. */
export const DEFAULT_PROMISE: PlanPromise = Object.freeze({
  minPeople: 500,
  maxLeft: 0.2,
  maxCostPerPerson: 500,
  maxBudget: 1_500_000
});

const DEFAULT_SPREAD: Readonly<Record<UnknownKey, readonly [number, number]>> = {
  uptake: [0.4, 1.4],
  eligible: [0.6, 1.4],
  delivery: [0.7, 1],
  unitCost: [0.8, 1.3]
};

/** Beyond this the concepts say so instead of drawing something misleading. */
const MAX_COUNT = 1e8;
const MAX_MONEY = 1e12;

/** An example, like the ranges: nothing in the application says how running cost splits. */
export const DEFAULT_CORE_SHARE = 0.5;

/** Split a running cost for a given number of places. With no places there is nothing to spread it over. */
export function splitRunningCost(fixedCost: number, places: number, coreShare: number): { readonly core: number; readonly rate: number } {
  return places > 0 ? { core: fixedCost * coreShare, rate: (fixedCost * (1 - coreShare)) / places } : { core: fixedCost, rate: 0 };
}

export const coreShare = ({ core, fixedCost }: Pick<LabPlan, "core" | "fixedCost">): number => (fixedCost > 0 ? core / fixedCost : DEFAULT_CORE_SHARE);

export function planFromScenario(scenario: Scenario, name = "Your plan"): LabPlan {
  return {
    name,
    places: scenario.capacity,
    fixedCost: scenario.fixed_cost,
    costPerPerson: scenario.per_participant_cost,
    months: scenario.horizon_months,
    ...splitRunningCost(scenario.fixed_cost, scenario.capacity, DEFAULT_CORE_SHARE),
    timing: null
  };
}

export function worldFromScenario(scenario: Scenario): World {
  return { eligible: scenario.eligible_population, uptake: scenario.reach, delivery: 1, unitCost: 1 };
}

/** The engine input for one plan in one possible world. Recognition windows are not used by the lab. */
export function toScenario(plan: LabPlan, world: World): Scenario {
  return {
    scenario_id: "strategy-lab-concept",
    eligible_population: world.eligible,
    reach: world.uptake,
    capacity: plan.places * world.delivery,
    baseline_window_months: 0,
    alternative_window_months: 0,
    horizon_months: plan.months,
    fixed_cost: plan.fixedCost,
    per_participant_cost: plan.costPerPerson * world.unitCost,
    target_pathway_step: "recognition-to-referral",
    mechanism: "navigation-support",
    assumption_refs: ["strategy-lab-concept"],
    artifact_version: "strategy-lab-concept"
  };
}

/** The same plan with a different number of places, and the running cost that goes with it. */
export function withPlaces(plan: LabPlan, places: number): LabPlan {
  return { ...plan, places, fixedCost: plan.core + plan.rate * places };
}

export function evaluate(plan: LabPlan, world: World): Outcome {
  const scenario = toScenario(plan, world);
  const demand = intendedReach(scenario);
  const staffed = Math.max(0, Math.round(scenario.capacity));
  const fits = reachedParticipants(scenario);
  // Timing can only lose places the yearly total counts; it never serves more than the engine allows.
  const served = plan.timing ? Math.min(fits, startedInTime(demand, staffed, plan.timing)) : fits;
  return { demand, staffed, served, left: demand - served, cost: programResourceRequirement(scenario, served).total };
}

/** Room for rounding in the last places, whatever the size of the numbers. */
const slack = (size: number) => 1e-6 + 1e-9 * Math.abs(size);

export function holdsPart(part: PromisePart, outcome: Outcome, promise: PlanPromise): boolean {
  const limit = promise[part];
  if (limit === null) return true;
  switch (part) {
    // Timed totals are fractional, so allow for rounding in the last place.
    case "minPeople": return outcome.served >= limit - slack(limit);
    case "maxLeft": return outcome.left <= limit * outcome.demand + slack(outcome.demand);
    // Money spent with nobody served has no cost per person, so it cannot meet a limit on it.
    case "maxCostPerPerson": return outcome.served > 0 && outcome.cost <= limit * outcome.served + slack(outcome.cost);
    case "maxBudget": return outcome.cost <= limit + slack(limit);
  }
}

export function brokenParts(outcome: Outcome, promise: PlanPromise): PromisePart[] {
  return PROMISE_PARTS.filter(part => !holdsPart(part, outcome, promise));
}

export function keepsPromise(plan: LabPlan, world: World, promise: PlanPromise): boolean {
  return brokenParts(evaluate(plan, world), promise).length === 0;
}

/**
 * Which end of each unknown is bad for each part of the promise. Every part is monotone in every
 * unknown, which is what makes the breaking points and worst cases below exact rather than sampled.
 */
export const BAD_END: Readonly<Record<PromisePart, Partial<Readonly<Record<UnknownKey, "low" | "high">>>>> = {
  minPeople: { eligible: "low", uptake: "low", delivery: "low" },
  maxLeft: { eligible: "high", uptake: "high", delivery: "low" },
  maxCostPerPerson: { eligible: "low", uptake: "low", delivery: "low", unitCost: "high" },
  maxBudget: { eligible: "high", uptake: "high", delivery: "high", unitCost: "high" }
};

export function defaultRange(key: UnknownKey, world: World): Range {
  const [low, high] = DEFAULT_SPREAD[key];
  const value = world[key];
  if (key === "eligible") return { low: Math.round(value * low), high: Math.round(value * high) };
  if (key === "uptake") return { low: value * low, high: Math.min(1, value * high) };
  return { low: Math.min(low, value), high: Math.max(high, value) };
}

/** A range always contains the planning value, so the plan itself is never outside what is considered possible. */
export function rangeAround(range: Range, value: number): Range {
  return { low: Math.min(range.low, value), high: Math.max(range.high, value) };
}

export function withUnknown(world: World, key: UnknownKey, value: number): World {
  return { ...world, [key]: value };
}

/** Why the lab cannot work with these inputs, or null when it can. */
export function labInputProblem(plan: LabPlan, world: World): string | null {
  const counts = [plan.places, world.eligible];
  const money = [plan.fixedCost, plan.costPerPerson, plan.costPerPerson * world.eligible];
  if ([...counts, ...money, plan.months, world.uptake].some(value => !Number.isFinite(value) || value < 0)) {
    return "One of the inputs is missing or is not a number.";
  }
  if (counts.some(value => value > MAX_COUNT) || money.some(value => value > MAX_MONEY)) {
    return "These numbers are too large to draw. Use fewer than 100 million people and costs below $1 trillion.";
  }
  if (plan.months < 1 || plan.months > 60) return "The planning horizon has to be between 1 and 60 months.";
  return null;
}
