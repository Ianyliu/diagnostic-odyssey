import { arrivalShares, type ArrivalPattern } from "./calendar.ts";
import { holdInterval, strictInterval, type HoldInterval } from "./limits.ts";
import type { LabPlan, PlanPromise, Ranges, World } from "./plan.ts";

/**
 * Commitment: turn the breaking points into limits agreed before the pilot starts.
 *
 * Each corridor is the running number of people who should have come forward by the end of each month
 * if they keep arriving in the assumed pattern and the year ends inside the limits. The outer one takes
 * staffing and cost as planned. The inner one still works if both turn out at the bad end of their
 * ranges, and may not exist.
 */

export interface CorridorMonth {
  readonly month: number;
  /** Running totals; null where the promise sets no limit on that side. */
  readonly low: number | null;
  readonly plan: number;
  readonly high: number | null;
}

export interface Corridor {
  readonly months: readonly CorridorMonth[];
  /** Null when no turnout keeps the promise once staffing and cost are at their worst. */
  readonly safe: readonly CorridorMonth[] | null;
}

export function corridor(plan: LabPlan, world: World, ranges: Ranges, promise: PlanPromise, pattern: ArrivalPattern): Corridor | null {
  if (world.eligible <= 0) return null;
  const hold = holdInterval(plan, world, promise, "uptake");
  if (!hold) return null;
  const months = Math.max(1, Math.round(plan.months));
  let running = 0;
  const portions = arrivalShares(pattern, months).map(share => (running += share));
  const lines = (limits: HoldInterval) => portions.map((portion, index): CorridorMonth => {
    const expected = Math.round(world.eligible * world.uptake * portion);
    const planned = world.uptake >= limits.low && world.uptake <= limits.high;
    const low = limits.lowBreaks ? Math.ceil(world.eligible * limits.low * portion - 1e-6) : null;
    const high = limits.highBreaks ? Math.floor(world.eligible * limits.high * portion + 1e-6) : null;
    // Whole people: rounding must not put a plan that keeps its promise outside its own corridor.
    return {
      month: index + 1, plan: expected,
      low: low !== null && planned ? Math.min(low, expected) : low,
      high: high !== null && planned ? Math.max(high, expected) : high
    };
  });
  const strict = strictInterval(plan, world, ranges, promise, "uptake", ["delivery", "unitCost"]);
  return { months: lines(hold), safe: strict ? lines(strict) : null };
}

export type CheckIn = "below" | "inside" | "above";

export function checkIn(month: CorridorMonth, people: number): CheckIn {
  if (month.low !== null && people < month.low) return "below";
  if (month.high !== null && people > month.high) return "above";
  return "inside";
}
