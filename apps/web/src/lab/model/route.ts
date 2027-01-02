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

/** The finest answer anyone could give: one person, one place, one cent for each person. */
function finestAnswer(plan: LabPlan, key: AskKey): number {
  if (key === "eligible") return 1;
  return key === "delivery" ? 1 / Math.max(1, plan.places) : 0.01 / Math.max(0.01, plan.costPerPerson);
}

/** An answer that could be given strictly between two others, near the middle; null when there is none. */
function between(low: number, high: number, finest: number): number | null {
  const middle = Math.round((low + high) / 2 / finest) * finest, edge = finest * 1e-6;
  if (middle > low + edge && middle < high - edge) return middle;
  const next = (Math.floor(low / finest + 1e-6) + 1) * finest;
  return next < high - edge ? next : null;
}

/** Worst cases are found to within a twentieth of a percentage point of turnout. */
export const CLOSE_ENOUGH = 5e-4;

export interface WorstCase {
  /** The most turnout one answer to this question could leave undecided. */
  readonly left: number;
  /** An answer that leaves that much. */
  readonly at: number;
  /** No answer leaves more than this. It is at most CLOSE_ENOUGH above `left`. */
  readonly atMost: number;
}

/**
 * The least helpful answer to one question, wherever in the range it lies. Undecided turnout can jump: one
 * more dollar can push a plan over its budget. So a few evenly spaced tries can step over the worst answer.
 *
 * This cannot. Knowing only that an answer lies between two values leaves at least as much undecided as
 * any single answer between them, because the bands for a stretch contain, or are contained in, the bands
 * for each point of it. So a stretch whose own total is no worse than an answer already found needs no
 * further look, and only the others are split. Answers come in whole people, places and cents, so a stretch
 * with none left between its ends is finished too: both its ends have been tried.
 */
export function worstAnswer(plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise, key: AskKey, turnout: Range = ranges.uptake): WorstCase {
  const leftBetween = (low: number, high: number) => undecided(channelFor(plan, world, { ...ranges, [key]: { low, high } }, promise), turnout);
  const { low, high } = ranges[key], finest = finestAnswer(plan, key);
  let left = -1, at = low, ceiling = 0;
  const look = (value: number) => { const found = leftBetween(value, value); if (found > left) { left = found; at = value; } };
  for (const value of new Set([low, high, Math.min(high, Math.max(low, world[key]))])) look(value);
  const open = [{ low, high, most: leftBetween(low, high) }];
  while (open.length > 0) {
    const index = open.reduce((best, part, here) => (part.most > open[best]!.most ? here : best), 0);
    const part = open[index]!;
    if (part.most <= left + CLOSE_ENOUGH) return { left, at, atMost: Math.max(left, ceiling, part.most) };
    open[index] = open.at(-1)!;
    open.pop();
    const middle = between(part.low, part.high, finest);
    if (middle === null) continue;
    look(middle);
    for (const half of [{ low: part.low, high: middle }, { low: middle, high: part.high }]) {
      const most = leftBetween(half.low, half.high);
      if (most > left + CLOSE_ENOUGH) open.push({ ...half, most });
      else ceiling = Math.max(ceiling, most);
    }
  }
  return { left, at, atMost: Math.max(left, ceiling) };
}

/**
 * How far the best guess is from the nearest limit, as a share of the way to the end of the range. One
 * means no answer in the range breaks the plan; zero means the best guess is already at the edge.
 */
export function roomBeforeBreaking(works: HoldInterval | null, range: Range, guess: number): number {
  if (!works) return 0;
  // A range can end at the best guess. Then there is all the room there is, unless the guess itself is past the limit.
  const share = (limit: number, end: number) => (end === guess ? Number(limit === end) : Math.min(1, Math.max(0, (limit - guess) / (end - guess))));
  return Math.min(share(Math.min(works.high, range.high), range.high), share(Math.max(works.low, range.low), range.low));
}

/** What one answer settles by itself, at the best guess for turnout and whatever the other answers are. */
export interface Settles {
  /** Answers at which the plan holds whatever else is learned. */
  readonly holds: Range | null;
  /** Answers at which it could still hold. Beyond these it breaks whatever else is learned. */
  readonly could: Range | null;
}

/**
 * Two exact limits on one answer that lean on no other guess except turnout. Between them the answer
 * depends on the rest. Both sets are single stretches, for the same reason the turnout bands are.
 */
export function settledBy(plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise, key: AskKey): Settles {
  const others = ASK_KEYS.filter(other => other !== key);
  const surely = strictInterval(plan, world, ranges, promise, key, others);
  const range = ranges[key];
  const clip = (band: Range | null): Range | null => {
    const inside = band && { low: Math.max(band.low, range.low), high: Math.min(band.high, range.high) };
    return inside && inside.low <= inside.high ? inside : null;
  };
  const within = (low: number, high: number) => verdictWithin(plan, world, { ...ranges, uptake: point(world.uptake), [key]: { low, high } }, promise) !== "never";
  const { low, high } = range;
  const could = !within(low, high) ? null : {
    low: within(low, low) ? low : boundary(value => within(low, value), low, high),
    high: within(high, high) ? high : boundary(value => within(value, high), high, low)
  };
  return { holds: clip(surely), could };
}

/**
 * How much of its range settles the plan by itself, for good or ill, as a share of the range's width. It
 * counts every stretch of the range alike. That is a way to compare questions, not a view on likelihood.
 */
export function settlingShare(plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise, key: AskKey): number {
  const { low, high } = ranges[key], span = high - low;
  if (span <= 0) return 0;
  const { holds, could } = settledBy(plan, world, ranges, promise, key);
  return ((holds ? holds.high - holds.low : 0) + (could ? span - (could.high - could.low) : span)) / span;
}

/** What the order rests on, for one question. */
export interface Standing {
  readonly key: AskKey;
  /** The share of the range that settles the plan whatever the other answers are. */
  readonly settles: number;
  /** An answer inside the range would break the plan if the other guesses are right. */
  readonly breaks: boolean;
  readonly room: number;
}

/** Shares this close are a tie: one hundredth of a range is smaller than anyone's guess at its ends. */
export const TIE = 1e-2;

/**
 * The open questions, best first. First comes the one that settles the plan by itself over the widest
 * stretch of its range. A tie goes to the one whose best guess has least room before the plan breaks, and
 * a tie there to the one that leaves least undecided at its least helpful answer.
 */
export function rankQuestions(plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise, open: readonly AskKey[], turnout: Range = ranges.uptake): Standing[] {
  const left = open.map((key): Standing => {
    const works = holdInterval(plan, world, promise, key);
    return { key, settles: settlingShare(plan, world, ranges, promise, key), breaks: couldBreak(works, ranges[key]), room: roomBeforeBreaking(works, ranges[key], world[key]) };
  });
  const ranked: Standing[] = [];
  while (left.length > 0) {
    // Each step narrows the field against its best member, so the result does not depend on the listing order.
    const most = Math.max(...left.map(item => item.settles)), settling = left.filter(item => item.settles >= most - TIE);
    const room = Math.min(...settling.map(item => item.room)), closest = settling.filter(item => item.room <= room + 1e-9);
    const worst = closest.length > 1 ? closest.map(item => worstAnswer(plan, world, ranges, promise, item.key, turnout).left) : [0];
    const best = closest[worst.indexOf(Math.min(...worst))]!;
    ranked.push(best);
    left.splice(left.indexOf(best), 1);
  }
  return ranked;
}

/** Whether a second question would serve as well, as far as the rule can tell. */
export const tied = (a: Standing, b: Standing): boolean => Math.abs(a.settles - b.settles) <= TIE && Math.abs(a.room - b.room) <= 5 * TIE;

/**
 * The order to ask in.
 *
 * The limits under it are exact. The order is a rule of thumb: it looks one question ahead, counts every
 * part of a range alike, and takes each answer to match the best guess when it ranks the next. Tried on 152
 * made-up plans with five ways of drawing answers, it needed fewer questions than the rule before it and
 * came within 0.02 to 0.04 questions of the best first question in hindsight (1 January 2027; see the
 * phase 3 report). A fixed order needed about 0.35 more.
 */
export function askingOrder(plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise, open: readonly AskKey[]): AskKey[] {
  let left = [...open], current = ranges;
  const order: AskKey[] = [];
  while (left.length > 1) {
    const next = rankQuestions(plan, world, current, promise, left, ranges.uptake)[0]!.key;
    order.push(next);
    left = left.filter(key => key !== next);
    current = { ...current, [next]: point(world[next]) };
  }
  return [...order, ...left];
}

/**
 * Whether the first question survives small changes to the ranges: each end of each range, turnout included,
 * moved out and in by a tenth of its width, one at a time. A range never leaves its best guess behind.
 */
export function askedFirst(plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise, given: readonly AskKey[], first: AskKey): { readonly tried: number; readonly other: readonly AskKey[] } {
  const open = ASK_KEYS.filter(key => !given.includes(key));
  const other: AskKey[] = [];
  let tried = 0;
  for (const key of ["uptake", ...open] as const) for (const end of ["low", "high"] as const) for (const way of [-1, 1]) {
    const range = ranges[key], moved = Math.max(0, range[end] + (way * (range.high - range.low)) / 10);
    const next = end === "low" ? Math.min(moved, world[key]) : Math.max(key === "uptake" ? Math.min(1, moved) : moved, world[key]);
    if (next === range[end]) continue;
    tried += 1;
    const now = rankQuestions(plan, world, { ...ranges, [key]: { ...range, [end]: next } }, promise, open)[0]!.key;
    if (now !== first) other.push(now);
  }
  return { tried, other };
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
