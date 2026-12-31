import type { Scenario } from "@diagnostic-odyssey/contracts";
import { labInputs, labStore, scenarioKey, type Answer, type LabInputs, type LabState, type PlanChoices } from "./labStore.ts";
import { measureDoubt } from "./model/firstQuestion.ts";
import { ratePerPlace, withPlaces, type Range, type UnknownKey, type World } from "./model/plan.ts";

/** Every way the analyst can change the lab's plan. Kept apart from the pages so each rule can be tested. */

export type Editable = LabInputs & { readonly state: LabState; readonly scenario: Scenario };

const choicesOf = ({ places, fixedCost, costPerPerson, months, grows, rate }: PlanChoices): PlanChoices =>
  ({ places, fixedCost, costPerPerson, months, grows, rate });

/** Every edit pins the whole plan, together with the scenario it started from. */
export function editPlan(lab: Editable, patch: { readonly plan?: Partial<PlanChoices>; readonly world?: Partial<World> }): void {
  const plan = { ...choicesOf(lab.plan), ...patch.plan };
  const world = { ...lab.world, ...patch.world };
  // Setting the running cost, or tying it to places again, fixes the cost per place from here on.
  const rate = patch.plan?.rate === undefined && (patch.plan?.fixedCost !== undefined || patch.plan?.grows) && plan.places > 0
    ? ratePerPlace(plan.fixedCost, plan.places) : plan.rate;
  // An answer covers its best guess too, and a cost was reported against the planned cost of the time.
  const stands = (key: UnknownKey) => world[key] === lab.world[key] && (key !== "unitCost" || plan.costPerPerson === lab.plan.costPerPerson);
  labStore.set({
    edit: { plan: { ...plan, rate }, world, base: lab.state.edit?.base ?? scenarioKey(lab.scenario) },
    answers: lab.state.answers.filter(answer => stands(answer.key))
  });
}

/** Changing the number of places carries the running cost with it when the plan says it moves. */
export function choosePlaces(lab: Editable, places: number): void {
  editPlan(lab, { plan: { places, fixedCost: withPlaces(lab.plan, places).fixedCost, rate: lab.plan.rate } });
}

/** A range changed by hand is a guess again, whatever answer it came from. */
export function setRange(lab: Editable, key: UnknownKey, range: Range): void {
  labStore.set({ ranges: { ...lab.state.ranges, [key]: range }, answers: lab.state.answers.filter(answer => answer.key !== key) });
}

/**
 * Drop the lab's edits and follow Strategy Lab again. Ranges for staffing and cost are shares of a plan,
 * so they go too: kept, they would apply a second time to numbers that may already include them.
 */
export function followScenario(lab: Editable): void {
  const { uptake, eligible } = lab.state.ranges;
  labStore.set({
    edit: null,
    ranges: { ...(uptake ? { uptake } : {}), ...(eligible ? { eligible } : {}) },
    answers: lab.state.answers.filter(answer => answer.key === "uptake" || answer.key === "eligible")
  });
}

/**
 * How big a program opens these places. It is sized by its busiest month: one that can open 285 places in
 * a month is a 3,420-place program over a year, whatever it opens in the other months.
 */
export function placesFor({ plan, world }: Pick<LabInputs, "plan" | "world">, monthly: readonly number[]): number {
  return world.delivery > 0 ? Math.max(plan.places, Math.ceil((Math.max(...monthly) * monthly.length) / world.delivery - 1e-6)) : plan.places;
}

/** Set the places opened in each month. More than the plan can open makes it a bigger plan, at its cost. */
export function setMonthlyPlaces(lab: Editable, monthly: readonly number[]): void {
  if (lab.plan.places <= 0 || lab.world.delivery <= 0) return;
  const places = placesFor(lab, monthly);
  labStore.set({ drawn: monthly.map(value => value / (places * lab.world.delivery)) });
  if (places > lab.plan.places) choosePlaces(lab, places);
}

/** Take in what someone found out: a narrower range, a best value, where it came from and what it changed. */
export function recordAnswer(lab: Editable, key: UnknownKey, found: { readonly low: number; readonly best: number; readonly high: number }, basis: Answer["basis"], on: string): void {
  const { state, scenario } = lab;
  const after = { low: found.low, high: found.high };
  const edit = { plan: choicesOf(lab.plan), world: { ...lab.world, [key]: found.best }, base: state.edit?.base ?? scenarioKey(scenario) };
  const ranges = { ...state.ranges, [key]: after };
  const next = labInputs({ ...state, edit, ranges }, scenario);
  const doubtOf = (inputs: LabInputs) => measureDoubt(inputs.options, inputs.world, inputs.ranges, inputs.promise, state.rule);
  const then = doubtOf(lab), now = doubtOf(next);
  const choice = (leading: string | null) =>
    leading === null ? "not go ahead" : state.rule === null ? "go ahead" : `choose ${lab.options.find(option => option.id === leading)?.name ?? "an option"}`;
  labStore.set({
    edit, ranges,
    answers: [...state.answers.filter(item => item.key !== key), {
      key, basis, on, before: lab.ranges[key], after, unit: lab.plan.costPerPerson,
      choiceBefore: choice(then.leading), choiceAfter: choice(now.leading),
      // Shares, so an answer that removes an unknown altogether still compares fairly.
      wrongBefore: then.wrongNow / then.tested, wrongAfter: now.wrongNow / now.tested
    }]
  });
}
