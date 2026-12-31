import { arrivalShares, type ArrivalPattern } from "./calendar.ts";
import { axisFor, holdInterval } from "./limits.ts";
import type { LabPlan, PlanPromise, Ranges, World } from "./plan.ts";

/**
 * Commitment: turn the breaking points into limits agreed before the pilot starts.
 *
 * The corridor is the running number of people who should have come forward by the end of each month
 * for the promise still to be reachable, if people keep arriving in the assumed pattern.
 */

export interface CorridorMonth {
  readonly month: number;
  /** Running totals; null where the promise sets no limit on that side. */
  readonly low: number | null;
  readonly plan: number;
  readonly high: number | null;
}

export function corridor(
  plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise, pattern: ArrivalPattern
): readonly CorridorMonth[] | null {
  if (world.eligible <= 0) return null;
  // Uptake on its full axis, so the corridor does not depend on how wide the analyst's range is.
  const axis = { ...axisFor("uptake", world, ranges.uptake), high: 1 };
  const hold = holdInterval(plan, world, promise, "uptake", axis);
  if (!hold) return null;
  const months = Math.max(1, Math.round(plan.months));
  const shares = arrivalShares(pattern, months);
  const sum = shares.reduce((a, b) => a + b, 0);
  let running = 0;
  return shares.map((share, index) => {
    running += share;
    const portion = running / sum;
    return {
      month: index + 1,
      low: hold.lowBreaks ? Math.ceil(world.eligible * hold.low * portion - 1e-6) : null,
      plan: Math.round(world.eligible * world.uptake * portion),
      high: hold.highBreaks ? Math.floor(world.eligible * hold.high * portion + 1e-6) : null
    };
  });
}

export type CheckIn = "below" | "inside" | "above";

export function checkIn(month: CorridorMonth, people: number): CheckIn {
  if (month.low !== null && people < month.low) return "below";
  if (month.high !== null && people > month.high) return "above";
  return "inside";
}
