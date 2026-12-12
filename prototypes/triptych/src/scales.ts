import type { FigureModel } from "@kit";

/** A drawing scale. These are axis extents for the range marks, not evidence values. */
export interface Scale { readonly min: number; readonly max: number }

/** Round up to a tidy axis end (1, 2, 2.5, 5 or 10 times a power of ten). */
export function niceCeil(value: number): number {
  if (!(value > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const mantissa = value / power;
  const tidy = mantissa <= 1 ? 1 : mantissa <= 2 ? 2 : mantissa <= 2.5 ? 2.5 : mantissa <= 5 ? 5 : 10;
  return tidy * power;
}

/**
 * One scale per unit, shared by every figure of that unit and by no other: proportions run 0 to 1,
 * screening scores run over their published range, everything else from 0 to a tidy end above the
 * widest interval. Different units never share an axis.
 */
export function buildScales(figures: readonly FigureModel[]): ReadonlyMap<string, Scale> {
  const ends = new Map<string, number>();
  for (const figure of figures) {
    const high = figure.uncertainty?.high ?? (typeof figure.raw === "number" ? figure.raw : null);
    if (high === null) continue;
    ends.set(figure.unit, Math.max(ends.get(figure.unit) ?? 0, high));
  }
  const scales = new Map<string, Scale>();
  for (const [unit, end] of ends) {
    const score = unit.match(/\(0-(\d+)\)/);
    if (unit === "proportion") scales.set(unit, { min: 0, max: 1 });
    else if (unit === "percent") scales.set(unit, { min: 0, max: 100 });
    else if (score) scales.set(unit, { min: 0, max: Number(score[1]) });
    else scales.set(unit, { min: 0, max: niceCeil(end * 1.04) });
  }
  return scales;
}

export function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

/** A tidy axis end for the plan diagram, chosen from fixed stops so the axis does not creep while you drag. */
export function axisStop(value: number, stops: readonly number[]): number {
  return stops.find(stop => stop >= value) ?? niceCeil(value);
}

export const PEOPLE_STOPS: readonly number[] = [1000, 2000, 4000, 6000, 8000, 10000, 15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000];
export const MONEY_STOPS: readonly number[] = [50000, 100000, 250000, 500000, 750000, 1000000, 1500000, 2000000, 3000000, 4000000, 5000000, 7500000, 10000000];

/** Tick positions from zero to the axis end. */
export function ticks(max: number, count: number): number[] {
  return Array.from({ length: count + 1 }, (_, index) => (max / count) * index);
}
