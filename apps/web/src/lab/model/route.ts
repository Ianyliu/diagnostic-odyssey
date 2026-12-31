import { boundary, holdInterval, strictInterval, verdictWithin, type HoldInterval } from "./limits.ts";
import { withUnknown, type LabPlan, type PlanPromise, type Range, type Ranges, type UnknownKey, type World } from "./plan.ts";

/**
 * The route to a decision.
 *
 * Some unknowns can be asked about before a pilot starts: what each person costs, how many places can be
 * staffed, how many people are eligible. One cannot: how many people come forward is only settled by
 * running it. So the useful question is how much turnout the plan could take, and how that changes as the
 * other answers come in.
 *
 * At every point on the route there are two bands of turnout. `possible` is where the promise can still
 * be kept, for at least one set of the answers still open. `sure` is where it is kept whatever those
 * answers turn out to be. As answers arrive the first can only shrink and the second can only grow, until
 * both are the plan's own limits. Nothing here says how likely any answer is.
 */

export type AskKey = Exclude<UnknownKey, "uptake">;
export const ASK_KEYS: readonly AskKey[] = ["unitCost", "delivery", "eligible"];

export interface Channel {
  readonly possible: Range | null;
  readonly sure: Range | null;
}

export interface RouteStop {
  readonly key: AskKey;
  readonly answered: boolean;
  /** The bands once this answer is in, with the ones after it still open. */
  readonly channel: Channel;
  /** The values of this answer that keep the promise when everything else is at its best guess. */
  readonly works: HoldInterval | null;
  /** False when no answer inside the range would move either band: there is no reason to ask. */
  readonly matters: boolean;
}

export interface DecisionRoute {
  readonly start: Channel;
  readonly stops: readonly RouteStop[];
  /** The plan's own turnout limits once every answer is in. */
  readonly end: HoldInterval | null;
}

/** An answer already in hand, and the range it replaced. */
export interface GivenAnswer { readonly key: AskKey; readonly before: Range }

const point = (value: number): Range => ({ low: value, high: value });
const width = (band: Range | null, within: Range): number =>
  band ? Math.max(0, Math.min(band.high, within.high) - Math.max(band.low, within.low)) : 0;

/** Turnouts at which some set of answers inside the ranges keeps the promise. They always form one band. */
function possibleBand(plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise): Range | null {
  const holds = (uptake: number) =>
    verdictWithin(plan, withUnknown(world, "uptake", uptake), { ...ranges, uptake: point(uptake) }, promise) !== "never";
  const best = holdInterval(plan, world, promise, "uptake");
  let inside = best ? (best.low + best.high) / 2 : null;
  if (inside === null || !holds(inside)) {
    inside = null;
    // A narrow band can sit between even steps, so small turnouts are searched more closely.
    for (let step = 0; step <= 120 && inside === null; step++) {
      const uptake = (step / 120) ** 2;
      if (holds(uptake)) inside = uptake;
    }
  }
  if (inside === null) return null;
  return { low: holds(0) ? 0 : boundary(holds, 0, inside), high: holds(1) ? 1 : boundary(holds, 1, inside) };
}

export function channelFor(plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise): Channel {
  const sure = strictInterval(plan, world, ranges, promise, "uptake", ASK_KEYS);
  const possible = possibleBand(plan, world, ranges, promise);
  return { possible, sure: sure ? { low: sure.low, high: sure.high } : null };
}

/** Turnout, inside the planner's own range, that is still neither surely fine nor surely not. */
function undecided(channel: Channel, turnout: Range): number {
  return Math.max(0, width(channel.possible, turnout) - width(channel.sure, turnout));
}

const same = (a: Range | null, b: Range | null) =>
  a === b || (a !== null && b !== null && Math.abs(a.low - b.low) < 5e-4 && Math.abs(a.high - b.high) < 5e-4);

/**
 * The order to ask in: next is always the question that leaves the least undecided even if its answer is
 * the least helpful one. That needs no view on which answers are likely.
 */
export function askingOrder(plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise, open: readonly AskKey[]): AskKey[] {
  const left = [...open], order: AskKey[] = [];
  let current = ranges;
  while (left.length > 1) {
    const scored = left.map(key => {
      const after = [ranges[key].low, world[key], ranges[key].high]
        .map(value => undecided(channelFor(plan, withUnknown(world, key, value), { ...current, [key]: point(value) }, promise), ranges.uptake));
      return { key, worst: Math.max(...after), sum: after.reduce((a, b) => a + b, 0) };
    });
    scored.sort((a, b) => (Math.abs(a.worst - b.worst) > 1e-4 ? a.worst - b.worst : a.sum - b.sum));
    const next = scored[0]!.key;
    order.push(next);
    left.splice(left.indexOf(next), 1);
    current = { ...current, [next]: point(world[next]) };
  }
  return [...order, ...left];
}

/**
 * The whole route: answers already given first, then the open questions in the order worth asking. Open
 * questions are taken as answered with the best guess, or with a value being tried out in `trial`.
 */
export function decisionRoute(
  plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise,
  given: readonly GivenAnswer[] = [], trial: Partial<Readonly<Record<AskKey, number>>> = {}, asking?: readonly AskKey[]
): DecisionRoute {
  const answered = given.map(answer => answer.key);
  const open = asking ?? askingOrder(plan, world, ranges, promise, ASK_KEYS.filter(key => !answered.includes(key)));
  let current: Ranges = given.reduce((all, answer) => ({ ...all, [answer.key]: answer.before }), ranges);
  let there = world;
  const start = channelFor(plan, there, current, promise);
  let last = start;
  const stops: RouteStop[] = [];
  for (const answer of given) {
    current = { ...current, [answer.key]: ranges[answer.key] };
    const channel = channelFor(plan, there, current, promise);
    stops.push({ key: answer.key, answered: true, channel, works: holdInterval(plan, world, promise, answer.key), matters: true });
    last = channel;
  }
  for (const key of open) {
    const works = holdInterval(plan, there, promise, key);
    const matters = [ranges[key].low, ranges[key].high].some(value => {
      const moved = channelFor(plan, withUnknown(there, key, value), { ...current, [key]: point(value) }, promise);
      return !same(moved.possible, last.possible) || !same(moved.sure, last.sure);
    });
    const value = trial[key] ?? world[key];
    there = withUnknown(there, key, value);
    current = { ...current, [key]: point(value) };
    const channel = channelFor(plan, there, current, promise);
    stops.push({ key, answered: false, channel, works, matters });
    last = channel;
  }
  return { start, stops, end: holdInterval(plan, there, promise, "uptake") };
}

/** Whether a turnout still fits: surely, only for some answers, or not at all. */
export function standing(channel: Channel, uptake: number): "sure" | "possible" | "out" {
  const inside = (band: Range | null) => band !== null && uptake >= band.low - 1e-9 && uptake <= band.high + 1e-9;
  return inside(channel.sure) ? "sure" : inside(channel.possible) ? "possible" : "out";
}
