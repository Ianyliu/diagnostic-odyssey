import {
  BAD_END,
  PROMISE_PARTS,
  UNKNOWN_KEYS,
  evaluate,
  holdsPart,
  withUnknown,
  type LabPlan,
  type PlanPromise,
  type PromisePart,
  type Range,
  type Ranges,
  type UnknownKey,
  type World
} from "./plan.ts";

/** Limits: when does the plan stop keeping its promise? */

export interface HoldInterval {
  readonly low: number;
  readonly high: number;
  /** The part of the promise that breaks beyond each end; null where the axis ends first. */
  readonly lowBreaks: PromisePart | null;
  readonly highBreaks: PromisePart | null;
}

/** The axis on which an unknown is drawn. Always covers the analyst's range and the planning value. */
export function axisFor(key: UnknownKey, world: World, range: Range): Range {
  if (key === "uptake") return { low: 0, high: Math.min(1, Math.max(range.high * 1.35, 0.1)) };
  if (key === "eligible") return { low: 0, high: Math.max(1, Math.round(Math.max(range.high, world.eligible) * 1.25)) };
  if (key === "delivery") return { low: 0, high: Math.max(1.1, range.high * 1.1) };
  return { low: Math.min(0.5, range.low), high: Math.max(1.75, range.high * 1.2) };
}

/** Boundary of a monotone predicate that differs between `fails` and `holds`; returns the holding side. */
export function boundary(holds: (value: number) => boolean, failing: number, holding: number): number {
  let bad = failing, good = holding;
  for (let step = 0; step < 60; step++) {
    const middle = (bad + good) / 2;
    if (middle === bad || middle === good) break;
    if (holds(middle)) good = middle; else bad = middle;
  }
  return good;
}

/**
 * The stretch of one unknown on which the promise holds while the others keep their planning values.
 * It is one interval because each part of the promise is monotone; null means it holds nowhere.
 */
export function holdInterval(
  plan: LabPlan, world: World, promise: PlanPromise, key: UnknownKey, axis: Range
): HoldInterval | null {
  let low = axis.low, high = axis.high;
  let lowBreaks: PromisePart | null = null, highBreaks: PromisePart | null = null;
  for (const part of PROMISE_PARTS) {
    const holds = (value: number) => holdsPart(part, evaluate(plan, withUnknown(world, key, value)), promise);
    const badEnd = BAD_END[part][key];
    if (!badEnd) {
      if (!holds(axis.low)) return null;
      continue;
    }
    const bad = badEnd === "low" ? axis.low : axis.high;
    const good = badEnd === "low" ? axis.high : axis.low;
    if (!holds(good)) return null;
    if (holds(bad)) continue;
    const edge = boundary(holds, bad, good);
    if (badEnd === "low" && edge > low) { low = edge; lowBreaks = part; }
    if (badEnd === "high" && edge < high) { high = edge; highBreaks = part; }
  }
  return low <= high ? { low, high, lowBreaks, highBreaks } : null;
}

/** The world inside the ranges that is worst for one part of the promise. */
export function worstWorld(part: PromisePart, world: World, ranges: Ranges, keys: readonly UnknownKey[] = UNKNOWN_KEYS): World {
  let result = world;
  for (const key of keys) {
    const end = BAD_END[part][key];
    if (end) result = withUnknown(result, key, ranges[key][end]);
  }
  return result;
}

export type Verdict = "always" | "sometimes" | "never";

/** Whether the promise holds everywhere, somewhere or nowhere inside the ranges, all unknowns moving at once. */
export function verdictWithin(plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise): Verdict {
  if (PROMISE_PARTS.every(part => holdsPart(part, evaluate(plan, worstWorld(part, world, ranges)), promise))) return "always";
  return holdsSomewhere(plan, ranges, promise) ? "sometimes" : "never";
}

/**
 * Exact search for one kept promise. The cheapest unit cost is always at least as good, so only the
 * number coming forward and the places staffed matter, and a holding pair exists exactly when one
 * exists among the ends of both ranges and the points where a part of the promise starts to hold.
 */
function holdsSomewhere(plan: LabPlan, ranges: Ranges, promise: PlanPromise): boolean {
  const unit = plan.costPerPerson * ranges.unitCost.low;
  const demand = { low: Math.round(ranges.eligible.low * ranges.uptake.low), high: Math.round(ranges.eligible.high * ranges.uptake.high) };
  const staffed = { low: Math.round(plan.places * ranges.delivery.low), high: Math.round(plan.places * ranges.delivery.high) };
  const margin = promise.maxCostPerPerson === null ? null : promise.maxCostPerPerson - unit;
  const needed = Math.max(
    promise.minPeople ?? 0,
    margin === null || margin <= 0 ? 0 : Math.ceil(plan.fixedCost / margin - 1e-9)
  );
  const affordable = promise.maxBudget === null || unit === 0 ? Infinity : Math.floor((promise.maxBudget - plan.fixedCost) / unit + 1e-9);
  const share = 1 - (promise.maxTurnedAway ?? 1);
  const clip = (value: number, range: Range) => Math.min(range.high, Math.max(range.low, value));
  const staffedOptions = [staffed.low, staffed.high, needed, affordable].map(value => clip(value, staffed));
  for (const places of staffedOptions) {
    const demandOptions = [demand.low, demand.high, needed, affordable, places, share > 0 ? Math.floor(places / share + 1e-9) : Infinity]
      .map(value => clip(value, demand));
    for (const people of demandOptions) {
      const served = Math.min(people, places);
      const outcome = { demand: people, staffed: places, served, turnedAway: people - served, cost: plan.fixedCost + unit * served };
      if (PROMISE_PARTS.every(part => holdsPart(part, outcome, promise))) return true;
    }
  }
  return false;
}

/** For the map: at each number of places, the stretch of the unknown on which the promise holds. */
export function placesBand(
  plan: LabPlan, world: World, promise: PlanPromise, key: UnknownKey, axis: Range, maxPlaces: number, steps = 90
): { readonly places: number; readonly hold: HoldInterval | null }[] {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const places = (maxPlaces * index) / steps;
    return { places, hold: holdInterval({ ...plan, places }, world, promise, key, axis) };
  });
}

export type PlacesCover =
  | { readonly covers: true; readonly low: number; readonly high: number }
  /** No number of places helps: this end of the range breaks this part of the promise. */
  | { readonly covers: false; readonly end: "low" | "high"; readonly breaks: PromisePart };

/**
 * The numbers of places at which the promise holds across the whole range of one unknown. More places
 * help every part except the budget, so the answer is one interval. Running cost stays as entered.
 */
export function placesCovering(
  plan: LabPlan, world: World, promise: PlanPromise, key: UnknownKey, range: Range, maxPlaces: number
): PlacesCover {
  let low = 0, high = maxPlaces;
  for (const part of PROMISE_PARTS) for (const end of ["low", "high"] as const) {
    const at = withUnknown(world, key, range[end]);
    const holds = (places: number) => holdsPart(part, evaluate({ ...plan, places }, at), promise);
    const isBudget = part === "maxBudget";
    if (!holds(isBudget ? 0 : maxPlaces)) return { covers: false, end, breaks: part };
    if (isBudget && !holds(maxPlaces)) high = Math.min(high, Math.floor(boundary(holds, maxPlaces, 0)));
    if (!isBudget && !holds(0)) low = Math.max(low, Math.ceil(boundary(holds, 0, maxPlaces) - 1e-9));
  }
  return low <= high ? { covers: true, low, high } : { covers: false, end: "high", breaks: "maxBudget" };
}
