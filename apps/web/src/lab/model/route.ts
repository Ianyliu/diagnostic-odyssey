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
 * answers turn out to be. While answers fall inside their ranges the first can only shrink and the second
 * can only grow, until both are the plan's own limits. Nothing here says how likely any answer is.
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
  /** False when no answer inside the range would move either band, with the answers before it as assumed. */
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

/**
 * Turnouts at which some set of answers inside the ranges keeps the promise. They always form one band, so
 * its edges can be found by asking whether anything holds below a turnout, and above it. That is exact and
 * cannot step over a narrow band.
 */
function possibleBand(plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise): Range | null {
  const holdsBetween = (low: number, high: number) => verdictWithin(plan, world, { ...ranges, uptake: { low, high } }, promise) !== "never";
  if (!holdsBetween(0, 1)) return null;
  return {
    low: holdsBetween(0, 0) ? 0 : boundary(uptake => holdsBetween(0, uptake), 0, 1),
    high: holdsBetween(1, 1) ? 1 : boundary(uptake => holdsBetween(uptake, 1), 1, 0)
  };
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

/** Whether some answer inside the range would break the plan by itself, with the rest at the best guess. */
export function couldBreak(works: HoldInterval | null, range: Range): boolean {
  return works !== null && (range.low < works.low || range.high > works.high);
}

/** Answers tried for each question. The least helpful one can lie inside the range, not only at its ends. */
const SAMPLES = 9;

/**
 * The order to ask in. A question whose answer could break the plan comes before one whose answer could
 * not. Among those, next is the one that leaves the least undecided even at its least helpful answer.
 * Neither rule needs a view on which answers are likely.
 */
export function askingOrder(plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise, open: readonly AskKey[]): AskKey[] {
  const left = [...open], order: AskKey[] = [];
  let current = ranges;
  while (left.length > 1) {
    const scored = left.map(key => {
      const { low, high } = ranges[key];
      const after = [world[key], ...Array.from({ length: SAMPLES }, (_, index) => low + ((high - low) * index) / (SAMPLES - 1))]
        .map(value => undecided(channelFor(plan, withUnknown(world, key, value), { ...current, [key]: point(value) }, promise), ranges.uptake));
      const breaks = couldBreak(holdInterval(plan, world, promise, key), ranges[key]);
      return { key, breaks, worst: Math.max(...after), sum: after.reduce((a, b) => a + b, 0) };
    });
    scored.sort((a, b) => Number(b.breaks) - Number(a.breaks) || (Math.abs(a.worst - b.worst) > 1e-4 ? a.worst - b.worst : a.sum - b.sum));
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
