import {
  UNKNOWN_KEYS,
  brokenParts,
  evaluate,
  withUnknown,
  type LabPlan,
  type PlanPromise,
  type Ranges,
  type UnknownKey,
  type World
} from "./plan.ts";

/** Find out first: which unknown, once known, does most to settle whether to go ahead? */

export interface LabOption extends LabPlan { readonly id: string }

/** How the analyst chooses when more than one option keeps the promise. There is no default. */
export type ChoiceRule = "cheapest" | "most-people";

/**
 * The option to go ahead with in one possible world; null when none keeps the promise. With a single
 * option no rule is needed: the choice is to go ahead or not.
 */
export function pickOption(options: readonly LabOption[], world: World, promise: PlanPromise, rule: ChoiceRule | null): string | null {
  let best: { id: string; served: number; cost: number } | null = null;
  for (const option of rule === null ? options.slice(0, 1) : options) {
    const outcome = evaluate(option, world);
    if (brokenParts(outcome, promise).length > 0) continue;
    const better = best === null || (rule === "cheapest"
      ? outcome.cost < best.cost || (outcome.cost === best.cost && outcome.served > best.served)
      : outcome.served > best.served || (outcome.served === best.served && outcome.cost < best.cost));
    if (better) best = { id: option.id, served: outcome.served, cost: outcome.cost };
  }
  return best?.id ?? null;
}

export interface PickSegment { readonly from: number; readonly to: number; readonly pick: string | null }

/** Which option is picked along one unknown, the others keeping their best guesses. */
export function pickSegments(
  options: readonly LabOption[], world: World, ranges: Ranges, promise: PlanPromise, rule: ChoiceRule | null, key: UnknownKey, samples = 160
): PickSegment[] {
  const { low, high } = ranges[key];
  const pickAt = (value: number) => pickOption(options, withUnknown(world, key, value), promise, rule);
  const segments: { from: number; to: number; pick: string | null }[] = [{ from: low, to: high, pick: pickAt(low) }];
  if (low === high) return segments;
  let previous = low;
  for (let index = 1; index <= samples; index++) {
    const value = low + ((high - low) * index) / samples;
    const pick = pickAt(value);
    const current = segments[segments.length - 1]!;
    if (pick !== current.pick) {
      // Refine the switch point between two samples.
      let left = previous, right = value;
      for (let step = 0; step < 40; step++) {
        const middle = (left + right) / 2;
        if (pickAt(middle) === current.pick) left = middle; else right = middle;
      }
      current.to = right;
      segments.push({ from: right, to: high, pick });
    }
    previous = value;
  }
  return segments;
}

export interface QuestionSet { readonly keys: readonly UnknownKey[]; readonly wrong: number }

export interface Doubt {
  readonly tested: number;
  /** Combinations in which the first option, the analyst's own plan, breaks the promise. */
  readonly broken: number;
  /** Combinations in which the best single choice made today would be the wrong one. */
  readonly wrongNow: number;
  /** The choice that is right most often if nothing more is known; null means not going ahead. */
  readonly leading: string | null;
  /** For one, two, three and four answers: the set that leaves the fewest wrong choices. Sets need not nest. */
  readonly best: readonly QuestionSet[];
  /** Wrong choices left if only this one question were answered. */
  readonly alone: Readonly<Record<UnknownKey, number>>;
  /** Unknowns that can be left out without a single wrong choice, once the other three are known. */
  readonly idle: readonly UnknownKey[];
}

export const GRID_LEVELS = 9;

/**
 * Tests every combination of evenly spaced values inside the ranges and counts wrong choices.
 *
 * With no answers, one choice has to be made for every combination; it is wrong wherever another
 * would have been picked. Once an unknown is known, the choice may differ for each of its values. Each
 * tested combination counts once, and a near miss counts as much as a disaster. That compares
 * questions with each other; it is not a probability, because the lab has no evidence on how likely
 * any combination is.
 */
export function measureDoubt(
  options: readonly LabOption[], world: World, ranges: Ranges, promise: PlanPromise, rule: ChoiceRule | null, levels = GRID_LEVELS
): Doubt {
  const values = UNKNOWN_KEYS.map(key => {
    const { low, high } = ranges[key];
    return low === high ? [low] : Array.from({ length: levels }, (_, index) => low + ((high - low) * index) / (levels - 1));
  });
  const ids = options.map(option => option.id);
  const choices = ids.length + 1;
  const sizes = values.map(list => list.length);
  const tested = sizes.reduce((a, b) => a * b, 1);
  // Position 0 is "do not go ahead"; option n is position n + 1.
  const picks = new Uint8Array(tested);
  let broken = 0;
  const digits = (cell: number): number[] => {
    const result: number[] = [];
    for (let index = sizes.length - 1; index >= 0; index--) { result[index] = cell % sizes[index]!; cell = Math.floor(cell / sizes[index]!); }
    return result;
  };
  for (let cell = 0; cell < tested; cell++) {
    const [a, b, c, d] = digits(cell) as [number, number, number, number];
    const there = { ...world, [UNKNOWN_KEYS[0]!]: values[0]![a]!, [UNKNOWN_KEYS[1]!]: values[1]![b]!, [UNKNOWN_KEYS[2]!]: values[2]![c]!, [UNKNOWN_KEYS[3]!]: values[3]![d]! };
    const pick = pickOption(options, there, promise, rule);
    if ((rule === null ? pick : pickOption(options, there, promise, null)) === null) broken += 1;
    picks[cell] = pick === null ? 0 : ids.indexOf(pick) + 1;
  }

  const wrongKnowing = (known: readonly UnknownKey[]): number => {
    const indexes = known.map(key => UNKNOWN_KEYS.indexOf(key));
    const groups = indexes.reduce((total, index) => total * sizes[index]!, 1);
    const counts = new Uint32Array(groups * choices);
    for (let cell = 0; cell < tested; cell++) {
      const at = digits(cell);
      const group = indexes.reduce((total, index) => total * sizes[index]! + at[index]!, 0);
      const slot = group * choices + picks[cell]!;
      counts[slot] = counts[slot]! + 1;
    }
    let right = 0;
    for (let group = 0; group < groups; group++) right += Math.max(...counts.subarray(group * choices, (group + 1) * choices));
    return tested - right;
  };

  const totals = Array.from({ length: choices }, () => 0);
  for (const pick of picks) totals[pick] = totals[pick]! + 1;
  const leading = totals.indexOf(Math.max(...totals));
  const sets = subsets(UNKNOWN_KEYS).filter(keys => keys.length > 0).map(keys => ({ keys, wrong: wrongKnowing(keys) }));
  const wrongOf = (keys: readonly UnknownKey[]) => sets.find(set => set.keys.length === keys.length && keys.every(key => set.keys.includes(key)))!.wrong;
  return {
    tested,
    broken,
    wrongNow: tested - Math.max(...totals),
    leading: leading === 0 ? null : ids[leading - 1]!,
    best: [1, 2, 3, 4].map(size => sets.filter(set => set.keys.length === size).reduce((a, b) => (b.wrong < a.wrong ? b : a))),
    alone: { uptake: wrongOf(["uptake"]), eligible: wrongOf(["eligible"]), delivery: wrongOf(["delivery"]), unitCost: wrongOf(["unitCost"]) },
    idle: UNKNOWN_KEYS.filter(key => wrongOf(UNKNOWN_KEYS.filter(other => other !== key)) === 0)
  };
}

export function subsets<T>(items: readonly T[]): T[][] {
  return items.reduce<T[][]>((all, item) => [...all, ...all.map(set => [...set, item])], [[]]);
}
