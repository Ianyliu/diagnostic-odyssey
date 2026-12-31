import type { Scenario } from "@diagnostic-odyssey/contracts";
import { PILOT_STRATEGY_PRESETS } from "../data/planningScenarioDefaults.ts";
import { planTiming, type ArrivalPattern, type StaffingPattern } from "./model/calendar.ts";
import type { AcceptedRisk, Attack, GameState, ReplyKind } from "./model/challenge.ts";
import type { ChoiceRule, LabOption } from "./model/firstQuestion.ts";
import { DEFAULT_LEARNING, type LearningDesign } from "./model/learning.ts";
import {
  DEFAULT_CORE_SHARE,
  DEFAULT_PROMISE,
  PROMISE_PARTS,
  UNKNOWN_KEYS,
  defaultRange,
  labInputProblem,
  planFromScenario,
  splitRunningCost,
  rangeAround,
  worldFromScenario,
  type LabPlan,
  type PlanPromise,
  type PromisePart,
  type Range,
  type Ranges,
  type UnknownKey,
  type World
} from "./model/plan.ts";

/**
 * Lab state lives in memory for this tab, outside React, so it survives a visit to Data requests and
 * back without adding a provider to the application. Nothing here reads or writes storage; keeping a plan
 * on the device is a separate, explicit act (labKeep.ts). The lab never
 * changes the applied scenario, the Brief or its exports; only the analyst's explicit "Use this plan"
 * and "Create a data request" do that, through the application's own functions.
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
  /** Running cost after the reply. */
  readonly running: number;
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
  /** Which rounds were kept. A different or longer game since then is not in the commitment. */
  readonly rounds: string;
  /** Things to confirm before starting. */
  readonly conditions: readonly Condition[];
  /** Turnout limits, which can only be watched once the pilot runs. */
  readonly watch: readonly Condition[];
  readonly acceptedRisks: readonly AcceptedRisk[];
  /** How many things must still go wrong at once; null when nothing else in the ranges breaks it. */
  readonly takes: number | null;
}

export type DecisionValue = "go" | "go-if" | "not-yet";
/** A decision belongs to the plan it was made about. */
export interface Decision { readonly value: DecisionValue; readonly signature: string }

/** Where a range came from. Fixed choices, so no names or stories are typed in. None of these is a reviewed source. */
export type Basis = "guess" | "estimate" | "similar" | "records";

export interface Answer {
  readonly key: UnknownKey;
  readonly basis: Exclude<Basis, "guess">;
  readonly on: string;
  readonly before: Range;
  readonly after: Range;
  /** Planned cost per person at the time, so a cost someone reported keeps its dollars. */
  readonly unit: number;
  /** Whether being wrong about this one unknown, within its range, could break the promise by itself. */
  readonly breaksBefore: boolean;
  readonly breaksAfter: boolean;
  /** Doubt left before and after, as shares of the combinations tested. */
  readonly wrongBefore: number;
  readonly wrongAfter: number;
}

const LEARNING_PARTS: readonly (keyof LearningDesign)[] = ["baseline", "sitesPerGroup", "followUp", "similarity"];

export type PlanChoices = Omit<LabPlan, "name" | "timing">;

export interface LabEdit {
  readonly plan: PlanChoices;
  readonly world: World;
  /** The applied scenario this edit started from. */
  readonly base: string;
}

export type ExampleKey = UnknownKey | "promise" | "running" | "opening" | "arrivals" | "learning";

export interface LabState {
  /** Null means the lab follows the scenario applied in Strategy Lab. */
  readonly edit: LabEdit | null;
  readonly ranges: Partial<Readonly<Record<UnknownKey, Range>>>;
  readonly promise: PlanPromise;
  /** Example numbers the analyst has looked at and chosen to keep, one by one. */
  readonly kept: readonly ExampleKey[];
  readonly answers: readonly Answer[];
  /** Null until the analyst chooses to compare options and says how to choose between them. */
  readonly rule: ChoiceRule | null;
  readonly alternatives: readonly LabOption[];
  readonly arrivals: ArrivalPattern;
  readonly staffing: StaffingPattern;
  /** Share of the plan's places opened each month, when set by hand. */
  readonly drawn: readonly number[] | null;
  /** The plan's places before months were drawn, so that drawing back also shrinks the plan back. */
  readonly drawnFrom: number | null;
  /** The last split of running cost, for when running cost itself passes through zero. */
  readonly coreShare: number | null;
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
  return {
    id, name: found.label, places: values.capacity, fixedCost: values.fixed_cost, costPerPerson: values.per_participant_cost,
    months: values.horizon_months, ...splitRunningCost(values.fixed_cost, values.capacity, DEFAULT_CORE_SHARE), timing: null
  };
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
    edit: null, ranges: {}, promise: DEFAULT_PROMISE, kept: [], answers: [], rule: null, alternatives: defaultAlternatives(),
    arrivals: "even", staffing: "even", drawn: null, drawnFrom: null, coreShare: null, learning: DEFAULT_LEARNING, learningPeople: null,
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
  /** The plan alone, or with the alternatives once the analyst has asked to compare. */
  readonly options: readonly LabOption[];
  /** True when the lab's plan would change the scenario applied in Strategy Lab. */
  readonly differs: boolean;
  /** True when the applied scenario was changed after the lab's plan was edited. */
  readonly moved: boolean;
  /** Which numbers are still the lab's examples rather than the analyst's own. */
  readonly examples: { readonly promise: readonly PromisePart[]; readonly ranges: readonly UnknownKey[]; readonly running: boolean; readonly timing: readonly ("opening" | "arrivals")[]; readonly learning: readonly (keyof LearningDesign)[] };
  /** True while the months drawn by hand fit the plan's length and are in use. */
  readonly byHand: boolean;
  readonly problem: string | null;
}

/** The numbers of the applied scenario that the lab works with. */
export function scenarioKey(scenario: Scenario): string {
  return [scenario.eligible_population, scenario.reach, scenario.capacity, scenario.horizon_months, scenario.fixed_cost, scenario.per_participant_cost].join("/");
}

export function labInputs(current: LabState, scenario: Scenario): LabInputs {
  const { edit } = current;
  const applied = planFromScenario(scenario);
  const choices: PlanChoices = edit?.plan ?? applied;
  const world = edit?.world ?? worldFromScenario(scenario);
  const months = Math.max(1, Math.round(choices.months));
  const drawn = current.drawn && current.drawn.length === months ? current.drawn : null;
  const timing = Number.isFinite(months) && months <= 60 ? planTiming(current.arrivals, current.staffing, drawn, months) : null;
  const plan: LabPlan = { ...choices, name: "Your plan", timing };
  const ranges = Object.fromEntries(UNKNOWN_KEYS.map(key =>
    [key, rangeAround(current.ranges[key] ?? defaultRange(key, world), world[key])])) as Record<UnknownKey, Range>;
  const sameAsPlan = (option: LabOption) =>
    option.places === plan.places && option.fixedCost === plan.fixedCost && option.costPerPerson === plan.costPerPerson;
  // Alternatives run for as long as the plan and open the same way, so only their size and cost differ.
  const alternatives = current.rule === null ? [] : current.alternatives.filter(option => !sameAsPlan(option))
    .map(option => ({ ...option, months: plan.months, timing }));
  return {
    plan, world, ranges, promise: current.promise,
    options: [{ ...plan, id: "yours" }, ...alternatives],
    differs: scenarioKey(scenarioFromLab(scenario, { plan, world })) !== scenarioKey(scenario),
    moved: edit !== null && edit.base !== scenarioKey(scenario),
    examples: {
      promise: current.kept.includes("promise") ? [] : PROMISE_PARTS.filter(part => current.promise[part] !== null && current.promise[part] === DEFAULT_PROMISE[part]),
      ranges: UNKNOWN_KEYS.filter(key => current.ranges[key] === undefined && !current.kept.includes(key)),
      running: !current.kept.includes("running"),
      timing: (["opening", "arrivals"] as const).filter(key => !current.kept.includes(key)),
      learning: current.kept.includes("learning") ? [] : LEARNING_PARTS.filter(part => current.learning[part] === DEFAULT_LEARNING[part])
    },
    byHand: drawn !== null,
    problem: labInputProblem(plan, world)
  };
}

const cents = (value: number) => Math.round(value * 100) / 100;

/**
 * The applied scenario with the lab's plan written into it. Strategy Lab has one number for places and
 * one for cost per person, so the best guesses for staffing and cost are folded in. Recognition
 * windows, mechanism and provenance stay as they were.
 */
export function scenarioFromLab(scenario: Scenario, { plan, world }: Pick<LabInputs, "plan" | "world">): Scenario {
  return {
    ...scenario,
    eligible_population: world.eligible,
    reach: world.uptake,
    capacity: world.delivery === 1 ? plan.places : Math.round(plan.places * world.delivery),
    fixed_cost: cents(plan.fixedCost),
    per_participant_cost: cents(plan.costPerPerson * world.unitCost),
    horizon_months: plan.months
  };
}

/** Identifies the inputs that a challenge, a decision or an agreement was made for. */
export function inputSignature(inputs: Pick<LabInputs, "plan" | "world" | "ranges" | "promise">): string {
  const { plan, world, ranges, promise } = inputs;
  return JSON.stringify([
    plan.places, cents(plan.fixedCost), plan.costPerPerson, plan.months, cents(plan.core), plan.timing,
    ...UNKNOWN_KEYS.map(key => [world[key], ranges[key].low, ranges[key].high]),
    promise.minPeople, promise.maxLeft, promise.maxCostPerPerson, promise.maxBudget
  ]);
}
