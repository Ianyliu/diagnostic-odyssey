import { boundary, worstWorld } from "./limits.ts";
import {
  BAD_END,
  PROMISE_PARTS,
  UNKNOWN_KEYS,
  brokenParts,
  evaluate,
  coreShare,
  holdsPart,
  splitRunningCost,
  withPlaces,
  withUnknown,
  type LabPlan,
  type Outcome,
  type PlanPromise,
  type PromisePart,
  type Ranges,
  type UnknownKey,
  type World
} from "./plan.ts";

/**
 * Challenge: a deterministic opponent. It looks inside the analyst's own ranges for the fewest things
 * that have to go wrong at once to break the promise. Among those it takes the one that needs the
 * smallest shift, moving each unknown the same share of the way from the best guess to its bad end. No
 * model is called and no likelihood is implied.
 */

export interface AcceptedRisk { readonly part: PromisePart; readonly keys: readonly UnknownKey[] }

export interface Attack {
  readonly part: PromisePart;
  readonly keys: readonly UnknownKey[];
  /** How far from the planning values towards the bad ends, 0 to 1, the promise first breaks. */
  readonly fraction: number;
  /** Just past the breaking point. */
  readonly breaking: World;
  /** All the way at the bad ends. */
  readonly worst: World;
  readonly outcome: Outcome;
}

export interface GameState {
  readonly plan: LabPlan;
  readonly world: World;
  readonly ranges: Ranges;
  readonly promise: PlanPromise;
  readonly accepted: readonly AcceptedRisk[];
}

function subsets<T>(items: readonly T[], size: number): T[][] {
  if (size === 0) return [[]];
  return items.flatMap((item, index) => subsets(items.slice(index + 1), size - 1).map(rest => [item, ...rest]));
}

const isAccepted = (state: GameState, part: PromisePart, keys: readonly UnknownKey[]) =>
  state.accepted.some(risk => risk.part === part && risk.keys.every(key => keys.includes(key)));

/** The parts already broken before anything goes wrong. The opponent has nothing to add then. */
export function brokenAsPlanned(state: GameState): PromisePart[] {
  return brokenParts(evaluate(state.plan, state.world), state.promise);
}

export function findAttack(state: GameState): Attack | null {
  const { plan, world, ranges, promise } = state;
  for (let size = 1; size <= UNKNOWN_KEYS.length; size++) {
    let best: Attack | null = null;
    for (const part of PROMISE_PARTS) {
      if (promise[part] === null) continue;
      const movable = UNKNOWN_KEYS.filter(key => {
        const end = BAD_END[part][key];
        return end !== undefined && ranges[key][end] !== world[key];
      });
      for (const keys of subsets(movable, size)) {
        if (isAccepted(state, part, keys)) continue;
        const worst = worstWorld(part, world, ranges, keys);
        const at = (fraction: number) => keys.reduce(
          (current, key) => withUnknown(current, key, fraction >= 1 ? worst[key] : world[key] + (worst[key] - world[key]) * fraction), world);
        const breaks = (fraction: number) => !holdsPart(part, evaluate(plan, at(fraction)), promise);
        if (!breaks(1)) continue;
        const fraction = breaks(0) ? 0 : boundary(breaks, 0, 1);
        if (!best || fraction < best.fraction - 1e-9) {
          best = { part, keys, fraction, breaking: at(fraction), worst, outcome: evaluate(plan, worst) };
        }
      }
    }
    if (best) return best;
  }
  return null;
}

/**
 * `confirm-first` is for things that can be known before starting: a count, a staffing plan, a price.
 * Turnout is not one of them. It can only be watched, so it gets `watch` instead.
 */
export type ReplyKind =
  | "add-places" | "cut-places" | "cut-running-cost" | "cut-unit-cost" | "relax-promise" | "confirm-first" | "watch" | "accept";

export interface Reply {
  readonly kind: ReplyKind;
  readonly next: GameState;
  /** The plan or promise value before and after, for the replies that change one. */
  readonly before: number | null;
  readonly after: number | null;
}

/** Friendly steps, rounded to the side that keeps the promise. */
const step = (value: number): number => {
  if (value <= 100) return 1;
  if (value <= 2_000) return 10;
  if (value <= 20_000) return 50;
  return 1_000;
};
const roundUp = (value: number) => { const size = step(value); return Math.ceil(value / size - 1e-9) * size; };
const roundDown = (value: number) => { const size = step(value); return Math.floor(value / size + 1e-9) * size; };

/**
 * Replies that really stop this attack anywhere up to the end of the range, and leave the plan keeping
 * its promise at the best guess. Each changes one thing. Accepting the risk is always possible.
 */
export function repliesTo(state: GameState, attack: Attack): Reply[] {
  const { plan, promise, ranges, world } = state;
  const { part, worst } = attack;
  const stops = (candidate: LabPlan) => holdsPart(part, evaluate(candidate, worst), promise);
  const replies: Reply[] = [];

  const more = nearestPlaces(value => stops(withPlaces(plan, value)), plan.places, "more");
  if (more !== null) {
    const after = roundUp(more);
    if (stops(withPlaces(plan, after))) replies.push({ kind: "add-places", before: plan.places, after, next: { ...state, plan: withPlaces(plan, after) } });
  }
  const fewer = nearestPlaces(value => stops(withPlaces(plan, value)), plan.places, "fewer");
  if (fewer !== null) {
    const after = roundDown(fewer);
    if (after > 0 && stops(withPlaces(plan, after))) replies.push({ kind: "cut-places", before: plan.places, after, next: { ...state, plan: withPlaces(plan, after) } });
  }

  const running = (fixedCost: number): LabPlan => ({ ...plan, fixedCost, ...splitRunningCost(fixedCost, plan.places, coreShare(plan)) });
  if (plan.fixedCost > 0 && stops(running(0))) {
    const after = roundDown(boundary(value => stops(running(value)), plan.fixedCost, 0));
    if (stops(running(after))) replies.push({ kind: "cut-running-cost", before: plan.fixedCost, after, next: { ...state, plan: running(after) } });
  }

  const unit = (costPerPerson: number): LabPlan => ({ ...plan, costPerPerson });
  if (plan.costPerPerson > 0 && stops(unit(0))) {
    const after = roundDown(boundary(value => stops(unit(value)), plan.costPerPerson, 0));
    if (stops(unit(after))) replies.push({ kind: "cut-unit-cost", before: plan.costPerPerson, after, next: { ...state, plan: unit(after) } });
  }

  const relaxed = relaxPart(part, attack.outcome);
  if (relaxed !== null) {
    replies.push({ kind: "relax-promise", before: promise[part], after: relaxed, next: { ...state, promise: { ...promise, [part]: relaxed } } });
  }

  // One unknown at a time can become a condition: the range is cut just before the breaking point.
  const [key] = attack.keys;
  if (attack.keys.length === 1 && key && attack.fraction > 0) {
    const end = BAD_END[part][key]!;
    const safe = boundary(value => holdsPart(part, evaluate(plan, withUnknown(world, key, value)), promise), worst[key], world[key]);
    const rounded = roundCondition(key, safe, end);
    // Rounding must not push the condition past the best guess itself.
    const cut = end === "low" ? Math.min(rounded, world[key]) : Math.max(rounded, world[key]);
    replies.push({
      kind: key === "uptake" ? "watch" : "confirm-first", before: ranges[key][end], after: cut,
      next: { ...state, ranges: { ...ranges, [key]: { ...ranges[key], [end]: cut } } }
    });
  }

  return [
    ...replies.filter(reply => brokenAsPlanned(reply.next).length === 0),
    { kind: "accept", before: null, after: null, next: { ...state, accepted: [...state.accepted, { part, keys: attack.keys }] } }
  ];
}

/** The nearest number of places, going one way, at which `stops` first becomes true. */
function nearestPlaces(stops: (places: number) => boolean, from: number, way: "more" | "fewer"): number | null {
  let last = from;
  for (let step = 1; step <= 90; step++) {
    const next = way === "more" ? Math.max(from, 10) * 1.06 ** step : from / 1.06 ** step;
    if (next < 1) return null;
    if (stops(next)) return boundary(stops, last, next);
    last = next;
  }
  return null;
}

/** Round a condition towards the safe side, so meeting the rounded number always keeps the promise. */
export function roundCondition(key: UnknownKey, value: number, end: "low" | "high"): number {
  const size = key === "eligible" ? 10 : 0.001;
  const scaled = value / size;
  const rounded = end === "low" ? Math.ceil(scaled - 1e-9) : Math.floor(scaled + 1e-9);
  return key === "eligible" ? rounded * size : rounded / 1000;
}

function relaxPart(part: PromisePart, outcome: Outcome): number | null {
  switch (part) {
    case "minPeople": return Math.floor(outcome.served);
    case "maxLeft": return outcome.demand === 0 ? null : Math.ceil((outcome.left / outcome.demand) * 100 - 1e-6) / 100;
    case "maxCostPerPerson": return outcome.served === 0 ? null : Math.ceil(outcome.cost / outcome.served - 1e-9);
    case "maxBudget": return Math.ceil(outcome.cost - 1e-9);
  }
}
