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

/** Find out first: which unknown, once known, does most to settle the choice between options? */

export interface LabOption extends LabPlan { readonly id: string }

/** How the analyst chooses among the options that keep the promise. The analyst owns this rule. */
export type ChoiceRule = "cheapest" | "most-people";

/** The option the rule picks in one possible world; null when no option keeps the promise. */
export function pickOption(options: readonly LabOption[], world: World, promise: PlanPromise, rule: ChoiceRule): string | null {
  let best: { id: string; served: number; cost: number } | null = null;
  for (const option of options) {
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

/** Which option the rule picks along one unknown, the others keeping their planning values. */
export function pickSegments(
  options: readonly LabOption[], world: World, ranges: Ranges, promise: PlanPromise, rule: ChoiceRule, key: UnknownKey, samples = 160
): PickSegment[] {
  const { low, high } = ranges[key];
  const pickAt = (value: number) => pickOption(options, withUnknown(world, key, value), promise, rule);
  if (low === high) return [{ from: low, to: high, pick: pickAt(low) }];
  const segments: { from: number; to: number; pick: string | null }[] = [{ from: low, to: high, pick: pickAt(low) }];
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

export interface QuestionStep {
  readonly key: UnknownKey;
  /** Tested combinations in which the best single answer would still be the wrong one, after this step. */
  readonly wrong: number;
}

export interface QuestionOrder {
  readonly tested: number;
  readonly wrongNow: number;
  /** The option the rule picks most often across the tested combinations. */
  readonly leading: string | null;
  /** Greedy order: at each step, the question that leaves the fewest wrong choices. */
  readonly steps: readonly QuestionStep[];
  /** Wrong choices left if only this one question were answered. */
  readonly alone: Readonly<Record<UnknownKey, number>>;
}

export const GRID_LEVELS = 9;

/**
 * Tests every combination of evenly spaced values inside the ranges and counts wrong choices.
 *
 * With no answers, one option has to be chosen for every combination; it is wrong wherever the rule
 * would have picked another. Once an unknown is known, the choice may differ for each of its values.
 * Each tested combination counts once. That compares questions with each other; it is not a
 * probability, because the lab has no evidence on how likely any combination is.
 */
export function orderQuestions(
  options: readonly LabOption[], world: World, ranges: Ranges, promise: PlanPromise, rule: ChoiceRule, levels = GRID_LEVELS
): QuestionOrder {
  const values = UNKNOWN_KEYS.map(key => {
    const { low, high } = ranges[key];
    return low === high ? [low] : Array.from({ length: levels }, (_, index) => low + ((high - low) * index) / (levels - 1));
  });
  const cells: { readonly at: readonly number[]; readonly pick: string }[] = [];
  const NONE = "";
  values[0]!.forEach((uptake, a) => values[1]!.forEach((eligible, b) => values[2]!.forEach((delivery, c) => values[3]!.forEach((unitCost, d) => {
    cells.push({ at: [a, b, c, d], pick: pickOption(options, { ...world, uptake, eligible, delivery, unitCost }, promise, rule) ?? NONE });
  }))));

  const wrongAfter = (known: readonly UnknownKey[]): number => {
    const indexes = known.map(key => UNKNOWN_KEYS.indexOf(key));
    const groups = new Map<string, Map<string, number>>();
    for (const cell of cells) {
      const group = indexes.map(index => cell.at[index]).join(":");
      const counts = groups.get(group) ?? new Map<string, number>();
      counts.set(cell.pick, (counts.get(cell.pick) ?? 0) + 1);
      groups.set(group, counts);
    }
    let right = 0;
    for (const counts of groups.values()) right += Math.max(...counts.values());
    return cells.length - right;
  };

  const totals = new Map<string, number>();
  for (const cell of cells) totals.set(cell.pick, (totals.get(cell.pick) ?? 0) + 1);
  const leading = [...totals].sort((a, b) => b[1] - a[1])[0]?.[0] ?? NONE;

  const steps: QuestionStep[] = [];
  let remaining = [...UNKNOWN_KEYS];
  while (remaining.length > 0) {
    const known = steps.map(step => step.key);
    const best = remaining
      .map(key => ({ key, wrong: wrongAfter([...known, key]) }))
      .reduce((a, b) => (b.wrong < a.wrong ? b : a));
    steps.push(best);
    remaining = remaining.filter(key => key !== best.key);
  }
  return {
    tested: cells.length,
    wrongNow: wrongAfter([]),
    leading: leading === NONE ? null : leading,
    steps,
    alone: Object.fromEntries(UNKNOWN_KEYS.map(key => [key, wrongAfter([key])])) as Record<UnknownKey, number>
  };
}
