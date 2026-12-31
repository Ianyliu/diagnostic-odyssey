import {
  BAD_END,
  PROMISE_PARTS,
  UNKNOWN_KEYS,
  evaluate,
  holdsPart,
  withPlaces,
  withUnknown,
  type LabPlan,
  type Outcome,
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
  /** The part of the promise that breaks beyond each end; null where nothing breaks before the domain ends. */
  readonly lowBreaks: PromisePart | null;
  readonly highBreaks: PromisePart | null;
}

/** Limits are found over everything an unknown could be. Only the drawing is cropped. */
export const DOMAINS: Readonly<Record<UnknownKey, Range>> = {
  uptake: { low: 0, high: 1 },
  eligible: { low: 0, high: 1e8 },
  delivery: { low: 0, high: 2 },
  unitCost: { low: 0, high: 10 }
};

/** What the map shows: the analyst's range, the best guess, and the limits when they are within reach. */
export function axisFor(key: UnknownKey, world: World, range: Range, hold: HoldInterval | null): Range {
  const top = Math.max(range.high, world[key]);
  const reach = [hold?.lowBreaks ? hold.low : 0, hold?.highBreaks ? hold.high : 0].filter(value => value <= top * 8);
  const wanted = Math.max(top, ...reach) * 1.2;
  if (key === "uptake") return { low: 0, high: Math.min(1, Math.max(0.05, Math.ceil(wanted * 20 - 1e-9) / 20)) };
  if (key === "eligible") {
    const size = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, wanted))));
    return { low: 0, high: Math.max(1, Math.ceil((wanted / size) * 5 - 1e-9) * (size / 5)) };
  }
  if (key === "delivery") return { low: 0, high: Math.min(2, Math.max(1.2, Math.ceil(wanted * 5 - 1e-9) / 5)) };
  return { low: Math.min(0.5, range.low), high: Math.max(1.75, Math.ceil(wanted * 4 - 1e-9) / 4) };
}

/** Boundary of a monotone predicate that differs between `failing` and `holding`; returns the holding side. */
export function boundary(holds: (value: number) => boolean, failing: number, holding: number): number {
  let bad = failing, good = holding;
  for (let step = 0; step < 64; step++) {
    const middle = (bad + good) / 2;
    if (middle === bad || middle === good) break;
    if (holds(middle)) good = middle; else bad = middle;
  }
  return good;
}

/**
 * The stretch of one unknown on which the promise holds while the others stay as given. It is one
 * interval because each part of the promise is monotone; null means it holds nowhere.
 */
export function holdInterval(plan: LabPlan, world: World, promise: PlanPromise, key: UnknownKey): HoldInterval | null {
  return intersect(PROMISE_PARTS.map(part => partInterval(plan, world, promise, part, key)));
}

function partInterval(plan: LabPlan, world: World, promise: PlanPromise, part: PromisePart, key: UnknownKey): HoldInterval | null {
  const domain = DOMAINS[key];
  const holds = (value: number) => holdsPart(part, evaluate(plan, withUnknown(world, key, value)), promise);
  const badEnd = BAD_END[part][key];
  if (!badEnd) return holds(world[key]) ? { ...domain, lowBreaks: null, highBreaks: null } : null;
  const bad = domain[badEnd], good = badEnd === "low" ? domain.high : domain.low;
  if (!holds(good)) return null;
  if (holds(bad)) return { ...domain, lowBreaks: null, highBreaks: null };
  const edge = boundary(holds, bad, good);
  return badEnd === "low"
    ? { low: edge, high: domain.high, lowBreaks: part, highBreaks: null }
    : { low: domain.low, high: edge, lowBreaks: null, highBreaks: part };
}

function intersect(intervals: readonly (HoldInterval | null)[]): HoldInterval | null {
  let result: HoldInterval | null = null;
  for (const interval of intervals) {
    if (!interval) return null;
    result = !result ? interval : {
      ...(interval.low > result.low ? { low: interval.low, lowBreaks: interval.lowBreaks } : { low: result.low, lowBreaks: result.lowBreaks }),
      ...(interval.high < result.high ? { high: interval.high, highBreaks: interval.highBreaks } : { high: result.high, highBreaks: result.highBreaks })
    };
  }
  return result && result.low <= result.high ? result : null;
}

/** The world inside the ranges that is worst for one part of the promise, moving only the unknowns in `keys`. */
export function worstWorld(part: PromisePart, world: World, ranges: Ranges, keys: readonly UnknownKey[] = UNKNOWN_KEYS): World {
  let result = world;
  for (const key of keys) {
    const end = BAD_END[part][key];
    if (end) result = withUnknown(result, key, ranges[key][end]);
  }
  return result;
}

/** As `holdInterval`, but the promise must hold wherever the unknowns in `others` fall inside their ranges. */
export function strictInterval(
  plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise, key: UnknownKey, others: readonly UnknownKey[]
): HoldInterval | null {
  return intersect(PROMISE_PARTS.map(part => partInterval(plan, worstWorld(part, world, ranges, others), promise, part, key)));
}

export type Verdict = "always" | "sometimes" | "never";

/** Whether the promise holds everywhere, somewhere or nowhere inside the ranges, all unknowns moving at once. */
export function verdictWithin(plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise): Verdict {
  if (PROMISE_PARTS.every(part => holdsPart(part, evaluate(plan, worstWorld(part, world, ranges)), promise))) return "always";
  return holdsSomewhere(plan, ranges, promise) ? "sometimes" : "never";
}

/**
 * Exact search for one kept promise. The lowest unit cost is always at least as good. Turnout runs
 * from every low end to every high end, which reaches every possible number of people. More staffing
 * helps every part except the budget, so only the most staffing the budget allows needs checking.
 */
function holdsSomewhere(plan: LabPlan, ranges: Ranges, promise: PlanPromise): boolean {
  const at = (turnout: number, delivery: number) => evaluate(plan, {
    uptake: ranges.uptake.low + (ranges.uptake.high - ranges.uptake.low) * turnout,
    eligible: ranges.eligible.low + (ranges.eligible.high - ranges.eligible.low) * turnout,
    delivery, unitCost: ranges.unitCost.low
  });
  const inBudget = (delivery: number) => holdsPart("maxBudget", at(0, delivery), promise);
  if (!inBudget(ranges.delivery.low)) return false;
  const delivery = inBudget(ranges.delivery.high) ? ranges.delivery.high : boundary(inBudget, ranges.delivery.high, ranges.delivery.low);
  const enough = (turnout: number) => (["minPeople", "maxCostPerPerson"] as const).every(part => holdsPart(part, at(turnout, delivery), promise));
  const notTooMany = (turnout: number) => (["maxLeft", "maxBudget"] as const).every(part => holdsPart(part, at(turnout, delivery), promise));
  if (!enough(1) || !notTooMany(0)) return false;
  const least = enough(0) ? 0 : boundary(enough, 0, 1);
  const most = notTooMany(1) ? 1 : boundary(notTooMany, 1, 0);
  return least <= most;
}

/** For the map: at each number of places, the stretch of the unknown on which the promise holds. */
export function placesBand(
  plan: LabPlan, world: World, promise: PlanPromise, key: UnknownKey, maxPlaces: number, steps = 90
): { readonly places: number; readonly hold: HoldInterval | null }[] {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const places = (maxPlaces * index) / steps;
    return { places, hold: holdInterval(withPlaces(plan, places), world, promise, key) };
  });
}

export interface Pinch { readonly end: "low" | "high"; readonly breaks: PromisePart; readonly places: number }

export type PlacesCover =
  | { readonly kind: "covers"; readonly low: number; readonly high: number | null }
  /** One end of the range fails whatever the number of places. */
  | { readonly kind: "hopeless"; readonly end: "low" | "high"; readonly breaks: PromisePart }
  /** One end needs at least this many, another allows at most this many, and the two do not meet. */
  | { readonly kind: "conflict"; readonly needs: Pinch; readonly allows: Pinch };

const MOST_PLACES = 1e8;

/**
 * The engine rounds to whole people and places. For a two-place program that can halve the cost per
 * person on paper, so sizes are compared with everything a million times larger, where it cannot matter.
 */
const SCALE = 1e6;

/**
 * The numbers of places at which the promise holds across the whole range of one unknown. More places
 * help serve people and hurt the budget. Cost per person first falls, as the fixed part is shared, and
 * then rises, as places go unused, so it can set both a least and a most.
 */
export function placesCovering(plan: LabPlan, world: World, promise: PlanPromise, key: UnknownKey, range: Range): PlacesCover {
  let needs: Pinch | null = null, allows: Pinch | null = null;
  const scaled: PlanPromise = {
    ...promise,
    minPeople: promise.minPeople === null ? null : promise.minPeople * SCALE,
    maxBudget: promise.maxBudget === null ? null : promise.maxBudget * SCALE
  };
  for (const part of PROMISE_PARTS) for (const end of ["low", "high"] as const) {
    if (promise[part] === null) continue;
    const there = withUnknown(world, key, range[end]);
    const at = (places: number) => {
      const sized = withPlaces(plan, places);
      return evaluate({ ...sized, places: places * SCALE, fixedCost: sized.fixedCost * SCALE }, { ...there, eligible: there.eligible * SCALE });
    };
    const holds = (places: number) => holdsPart(part, at(places), scaled);
    const smallest = there.delivery > 0 ? 1 / there.delivery : 1;
    const best = part === "maxBudget" ? smallest : part === "maxCostPerPerson" ? cheapestSize(at, smallest) : MOST_PLACES;
    if (!holds(best)) return { kind: "hopeless", end, breaks: part };
    if (best > smallest && !holds(smallest)) {
      const least = boundary(holds, smallest, best);
      if (!needs || least > needs.places) needs = { end, breaks: part, places: Math.ceil(least - 1e-6) };
    }
    if (best < MOST_PLACES && !holds(MOST_PLACES)) {
      const most = boundary(holds, MOST_PLACES, best);
      if (!allows || most < allows.places) allows = { end, breaks: part, places: Math.floor(most + 1e-6) };
    }
  }
  if (needs && allows && needs.places > allows.places) {
    // One reason at one end, seen from both sides, is not a trade-off: nothing works there.
    if (needs.end === allows.end && needs.breaks === allows.breaks) return { kind: "hopeless", end: needs.end, breaks: needs.breaks };
    return { kind: "conflict", needs, allows };
  }
  return { kind: "covers", low: needs?.places ?? 0, high: allows?.places ?? null };
}

/** The size with the lowest cost per person served: a coarse sweep over every scale, then a closer look. */
function cheapestSize(at: (places: number) => Outcome, smallest: number): number {
  const cost = (places: number) => { const outcome = at(places); return outcome.served > 0 ? outcome.cost / outcome.served : Infinity; };
  let best = smallest;
  for (let size = smallest; size <= MOST_PLACES; size *= 1.1) if (cost(size) < cost(best)) best = size;
  let low = best / 1.1, high = best * 1.1;
  for (let step = 0; step < 50; step++) {
    const left = low + (high - low) / 3, right = high - (high - low) / 3;
    if (cost(left) <= cost(right)) high = right; else low = left;
  }
  return cost((low + high) / 2) < cost(best) ? (low + high) / 2 : best;
}
