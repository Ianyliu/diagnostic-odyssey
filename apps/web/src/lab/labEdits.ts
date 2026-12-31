import type { Scenario } from "@diagnostic-odyssey/contracts";
import { rangeProblem } from "./answers.ts";
import { labInputs, labStore, scenarioKey, type Answer, type ExampleKey, type LabInputs, type LabState, type PlanChoices } from "./labStore.ts";
import type { ArrivalPattern, StaffingPattern } from "./model/calendar.ts";
import { measureDoubt } from "./model/firstQuestion.ts";
import { holdInterval } from "./model/limits.ts";
import { coreShare, evaluate, splitRunningCost, withPlaces, type Range, type UnknownKey, type World } from "./model/plan.ts";

/** Every way the analyst can change the lab's plan. Kept apart from the pages so each rule can be tested. */

export type Editable = LabInputs & { readonly state: LabState; readonly scenario: Scenario };

const choicesOf = ({ places, fixedCost, costPerPerson, months, core, rate }: PlanChoices): PlanChoices =>
  ({ places, fixedCost, costPerPerson, months, core, rate });

/**
 * The state with its plan written out. An untouched plan follows Strategy Lab, which starts from its
 * defaults in a new tab, so a plan kept for later has to carry its own numbers.
 */
export const pinned = (lab: Editable): LabState =>
  ({ ...lab.state, edit: lab.state.edit ?? { plan: choicesOf(lab.plan), world: lab.world, base: scenarioKey(lab.scenario) } });

/** Every edit pins the whole plan, together with the scenario it started from. */
export function editPlan(lab: Editable, patch: { readonly plan?: Partial<PlanChoices>; readonly world?: Partial<World> }): void {
  const typed = { ...choicesOf(lab.plan), ...patch.plan };
  const world = { ...lab.world, ...patch.world };
  // A running cost typed by hand keeps the split between its fixed part and its part per place.
  const share = lab.plan.fixedCost > 0 ? coreShare(lab.plan) : lab.state.coreShare ?? coreShare(lab.plan);
  const plan = patch.plan?.fixedCost !== undefined && patch.plan.core === undefined
    ? { ...typed, ...splitRunningCost(typed.fixedCost, typed.places, share) } : typed;
  // An answer covers its best guess too, and a cost was reported against the planned cost of the time.
  const stands = (key: UnknownKey) => world[key] === lab.world[key] && (key !== "unitCost" || plan.costPerPerson === lab.plan.costPerPerson);
  labStore.set({
    coreShare: share,
    edit: { plan, world, base: lab.state.edit?.base ?? scenarioKey(lab.scenario) },
    answers: lab.state.answers.filter(answer => stands(answer.key))
  });
}

/** Changing the number of places changes the part of running cost that comes with them. */
export function choosePlaces(lab: Editable, places: number): void {
  resize(lab, places);
  // A size chosen here is the one that drawing months starts from next time.
  if (labStore.get().drawnFrom !== null) labStore.set({ drawnFrom: null });
}

/** Take over the plan a challenge ended with. An unchanged plan stays unpinned and keeps following Strategy Lab. */
export function adoptPlan(lab: Editable, { places, fixedCost, costPerPerson, core, rate }: PlanChoices): void {
  if (places === lab.plan.places && fixedCost === lab.plan.fixedCost && costPerPerson === lab.plan.costPerPerson) return;
  editPlan(lab, { plan: { places, fixedCost, costPerPerson, core, rate } });
  if (places !== lab.plan.places) labStore.set({ drawnFrom: null });
}

function resize(lab: Editable, places: number): void {
  const { fixedCost, core, rate } = withPlaces(lab.plan, places);
  editPlan(lab, { plan: { places, fixedCost, core, rate } });
}

/** How much of the running cost is the same at any size. Saying so makes it the analyst's own number. */
export function setCoreShare(lab: Editable, share: number): void {
  editPlan(lab, { plan: splitRunningCost(lab.plan.fixedCost, lab.plan.places, share) });
  keepExample("running");
}

/** Choosing a pattern, even the one already shown, makes it the analyst's own. It also undoes any drawing. */
export function chooseOpening(lab: Editable, staffing: StaffingPattern): void {
  const { drawnFrom } = lab.state;
  if (drawnFrom !== null && drawnFrom !== lab.plan.places) resize(lab, drawnFrom);
  labStore.set({ staffing, drawn: null, drawnFrom: null });
  keepExample("opening");
}

export function chooseArrivals(arrivals: ArrivalPattern): void {
  labStore.set({ arrivals });
  keepExample("arrivals");
}

export function keepExample(key: ExampleKey): void {
  const { kept } = labStore.get();
  if (!kept.includes(key)) labStore.set({ kept: [...kept, key] });
}

/** A range changed by hand is a guess again, whatever answer it came from. */
export function setRange(lab: Editable, key: UnknownKey, range: Range): void {
  labStore.set({ ranges: { ...lab.state.ranges, [key]: range }, answers: lab.state.answers.filter(answer => answer.key !== key) });
}

/**
 * Drop the lab's edits and follow Strategy Lab again. Ranges for staffing and cost are shares of a plan,
 * so they go too: kept, they would apply a second time to numbers that may already include them. The split
 * of running cost goes back to the example, and is called one again.
 */
export function followScenario(lab: Editable): void {
  const { uptake, eligible } = lab.state.ranges;
  labStore.set({
    edit: null, drawnFrom: null, coreShare: null,
    kept: lab.state.kept.filter(key => key !== "running"),
    ranges: { ...(uptake ? { uptake } : {}), ...(eligible ? { eligible } : {}) },
    answers: lab.state.answers.filter(answer => answer.key === "uptake" || answer.key === "eligible")
  });
}

/**
 * How big a program opens these places. It is sized by its busiest month: one that can open 285 places in
 * a month is a 3,420-place program over a year, whatever it opens in the other months. It is never smaller
 * than the plan was before any month was drawn.
 */
export function placesFor({ plan, world, state }: Pick<Editable, "plan" | "world" | "state">, monthly: readonly number[]): number {
  const { staffed } = evaluate(plan, world);
  const from = state.drawnFrom ?? plan.places;
  return staffed > 0 ? Math.max(from, Math.ceil(Math.max(...monthly) * monthly.length * (plan.places / staffed) - 1e-6)) : plan.places;
}

/** Set the places opened in each month. More than the plan can open makes it a bigger plan, at its cost. */
export function setMonthlyPlaces(lab: Editable, monthly: readonly number[]): void {
  const { staffed } = evaluate(lab.plan, lab.world);
  if (staffed <= 0) return;
  const places = placesFor(lab, monthly);
  const drawnFrom = lab.state.drawnFrom ?? lab.plan.places;
  if (places !== lab.plan.places) resize(lab, places);
  labStore.set({ drawnFrom, drawn: monthly.map(value => (value * (lab.plan.places / staffed)) / places) });
  keepExample("opening");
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
  const breaksAlone = (inputs: LabInputs) => rangeProblem(holdInterval(inputs.plan, inputs.world, inputs.promise, key), inputs.ranges[key]) !== "none";
  labStore.set({
    edit, ranges,
    answers: [...state.answers.filter(item => item.key !== key), {
      key, basis, on, before: lab.ranges[key], after, unit: lab.plan.costPerPerson,
      breaksBefore: breaksAlone(lab), breaksAfter: breaksAlone(next),
      // Shares, so an answer that removes an unknown altogether still compares fairly.
      wrongBefore: then.wrongNow / then.tested, wrongAfter: now.wrongNow / now.tested
    }]
  });
}
