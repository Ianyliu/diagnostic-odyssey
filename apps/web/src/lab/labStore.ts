import type { Scenario } from "@diagnostic-odyssey/contracts";
import { PILOT_STRATEGY_PRESETS } from "../data/planningScenarioDefaults.ts";
import type { ArrivalPattern, StaffingPattern } from "./model/calendar.ts";
import type { AcceptedRisk, GameState, ReplyKind, Attack } from "./model/challenge.ts";
import type { ChoiceRule, LabOption } from "./model/firstQuestion.ts";
import { DEFAULT_LEARNING, type LearningDesign } from "./model/learning.ts";
import {
  DEFAULT_PROMISE,
  UNKNOWN_KEYS,
  defaultRange,
  labInputProblem,
  planFromScenario,
  rangeAround,
  worldFromScenario,
  type LabPlan,
  type PlanPromise,
  type Range,
  type Ranges,
  type UnknownKey,
  type World
} from "./model/plan.ts";

/**
 * Lab state lives in memory for this tab, outside React, so it survives a visit to Data requests and
 * back without adding a provider to the application. It never reads or writes storage, and it never
 * changes the applied scenario, the Brief or its exports; only the analyst's explicit "Use this plan"
 * does that, through the application's own setter.
 */

export interface Condition { readonly key: UnknownKey; readonly end: "low" | "high"; readonly value: number }

export interface ChallengeRound {
  readonly attack: Attack;
  readonly reply: ReplyKind;
  readonly before: number | null;
  readonly after: number | null;
  /** Cost per person and best guesses when the round was played, so its wording never changes later. */
  readonly unit: number;
  readonly best: World;
}

export interface Game {
  readonly signature: string;
  readonly state: GameState;
  readonly rounds: readonly ChallengeRound[];
  /** How many things going wrong at once the analyst is testing for. */
  readonly level: number;
}

/** What a finished challenge settled, valid only for the inputs in `signature`. */
export interface Agreed {
  readonly signature: string;
  readonly conditions: readonly Condition[];
  readonly acceptedRisks: readonly AcceptedRisk[];
  /** How many things must still go wrong at once; null when nothing in the ranges breaks it. */
  readonly takes: number | null;
}

export type Decision = "go" | "go-if" | "not-yet";

export interface LabState {
  /** Null means the lab follows the scenario applied in Strategy Lab. */
  readonly plan: LabPlan | null;
  readonly world: Pick<World, "eligible" | "uptake"> | null;
  readonly ranges: Partial<Readonly<Record<UnknownKey, Range>>>;
  readonly promise: PlanPromise;
  readonly rule: ChoiceRule;
  readonly alternatives: readonly LabOption[];
  readonly arrivals: ArrivalPattern;
  readonly staffing: StaffingPattern;
  /** Monthly places set by hand, valid only for the plan they were drawn for. */
  readonly drawnPlaces: { readonly for: string; readonly places: readonly number[] } | null;
  readonly learning: LearningDesign;
  readonly learningPeople: number | null;
  readonly game: Game | null;
  readonly agreed: Agreed | null;
  readonly decision: Decision | null;
}

const preset = (id: string): LabOption => {
  const found = PILOT_STRATEGY_PRESETS.find(item => item.id === id);
  if (!found) throw new Error(`Unknown preset ${id}`);
  const { values } = found;
  return { id, name: found.label, places: values.capacity, fixedCost: values.fixed_cost, costPerPerson: values.per_participant_cost, months: values.horizon_months };
};

/** Alternatives come from the existing presets; "two clinics" is simply the clinic preset twice. */
export function defaultAlternatives(): LabOption[] {
  const clinic = preset("focused-clinic-pilot");
  return [
    clinic,
    { ...clinic, id: "two-focused-clinics", name: "Two focused clinics", places: clinic.places * 2, fixedCost: clinic.fixedCost * 2 },
    preset("regional-navigation-program")
  ];
}

export function initialLabState(): LabState {
  return {
    plan: null, world: null, ranges: {}, promise: DEFAULT_PROMISE, rule: "cheapest", alternatives: defaultAlternatives(),
    arrivals: "even", staffing: "build-up", drawnPlaces: null, learning: DEFAULT_LEARNING, learningPeople: null,
    game: null, agreed: null, decision: null
  };
}

let state = initialLabState();
const listeners = new Set<() => void>();

export const labStore = {
  get: (): LabState => state,
  set(patch: Partial<LabState>): void {
    state = { ...state, ...patch };
    listeners.forEach(listener => listener());
  },
  reset(): void {
    state = initialLabState();
    listeners.forEach(listener => listener());
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }
};

export interface LabInputs {
  readonly plan: LabPlan;
  readonly world: World;
  readonly ranges: Ranges;
  readonly promise: PlanPromise;
  readonly options: readonly LabOption[];
  /** True when the lab's plan is no longer the scenario applied in Strategy Lab. */
  readonly differs: boolean;
  readonly problem: string | null;
}

const samePlan = (a: LabPlan, b: LabPlan) =>
  a.places === b.places && a.fixedCost === b.fixedCost && a.costPerPerson === b.costPerPerson && a.months === b.months;

export function labInputs(current: LabState, scenario: Scenario): LabInputs {
  const applied = planFromScenario(scenario);
  const appliedWorld = worldFromScenario(scenario);
  const plan = current.plan ?? applied;
  const world: World = { ...appliedWorld, ...(current.world ?? {}) };
  const ranges = Object.fromEntries(UNKNOWN_KEYS.map(key =>
    [key, rangeAround(current.ranges[key] ?? defaultRange(key, world), world[key])])) as Record<UnknownKey, Range>;
  return {
    plan, world, ranges, promise: current.promise,
    options: [{ ...plan, id: "yours" }, ...current.alternatives.filter(option => !samePlan(option, plan))],
    differs: !samePlan(plan, applied) || world.eligible !== appliedWorld.eligible || world.uptake !== appliedWorld.uptake,
    problem: labInputProblem(plan, world)
  };
}

/** The applied scenario with the lab's plan written into it. Windows, mechanism and provenance stay as they were. */
export function scenarioFromLab(scenario: Scenario, inputs: Pick<LabInputs, "plan" | "world">): Scenario {
  return {
    ...scenario,
    eligible_population: inputs.world.eligible,
    reach: inputs.world.uptake,
    capacity: inputs.plan.places,
    fixed_cost: inputs.plan.fixedCost,
    per_participant_cost: inputs.plan.costPerPerson,
    horizon_months: inputs.plan.months
  };
}

/** Identifies the inputs a challenge or a drawn calendar was made for, so it never outlives them. */
export function inputSignature(inputs: Pick<LabInputs, "plan" | "world" | "ranges" | "promise">): string {
  const { plan, world, ranges, promise } = inputs;
  return JSON.stringify([
    plan.places, plan.fixedCost, plan.costPerPerson, plan.months,
    ...UNKNOWN_KEYS.map(key => [world[key], ranges[key].low, ranges[key].high]),
    promise.minPeople, promise.maxTurnedAway, promise.maxCostPerPerson, promise.maxBudget
  ]);
}

export function planSignature(plan: LabPlan): string {
  return `${plan.places}/${plan.months}`;
}
