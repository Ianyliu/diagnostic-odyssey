import { studentTQuantile } from "../../data/statDistributions.ts";

/**
 * What it can teach: a pilot is a measuring instrument, so ask how fine a difference it could see.
 *
 * Two groups of sites, one with the program and one without, compared on the share of people who
 * reach some agreed step. The smallest detectable difference uses the standard two-proportion
 * formula with a design effect for people clustered in sites and t quantiles on the number of sites,
 * because a handful of sites carries far less information than the number of people suggests.
 *
 * It describes the instrument. It says nothing about whether the program would make a difference.
 */

export interface LearningDesign {
  /** Assumed share reaching the step without the program. */
  readonly baseline: number;
  readonly sitesPerGroup: number;
  /** Intra-cluster correlation: how alike people at one site are. */
  readonly similarity: number;
  /** Share of people whose result is actually recorded. */
  readonly followUp: number;
}

export const DEFAULT_LEARNING: LearningDesign = Object.freeze({ baseline: 0.4, sitesPerGroup: 6, similarity: 0.02, followUp: 0.7 });

export const CONFIDENCE = 0.95;
export const POWER = 0.8;

export interface Detectable {
  /** People measured in each group. */
  readonly measured: number;
  /** The number of independent people that would carry the same information. */
  readonly effective: number;
  /** Smallest rise and fall that would be told apart from no difference; null when it exceeds what is possible. */
  readonly rise: number | null;
  readonly fall: number | null;
}

export function detectable(people: number, design: LearningDesign): Detectable | null {
  const { baseline, sitesPerGroup, similarity, followUp } = design;
  const measured = Math.floor(people * followUp);
  // One site per group: any difference could be the site itself, so nothing can be attributed.
  if (sitesPerGroup < 2 || measured < sitesPerGroup * 2) return null;
  const perSite = measured / sitesPerGroup;
  const effective = measured / (1 + (perSite - 1) * similarity);
  const df = 2 * (sitesPerGroup - 1);
  const multiplier = studentTQuantile(1 - (1 - CONFIDENCE) / 2, df) + studentTQuantile(POWER, df);
  const seen = (difference: number) => {
    const other = baseline + difference;
    const variance = (baseline * (1 - baseline) + other * (1 - other)) / effective;
    return Math.abs(difference) >= multiplier * Math.sqrt(variance);
  };
  const smallest = (room: number, sign: 1 | -1): number | null => {
    if (room <= 0 || !seen(sign * room)) return null;
    let low = 0, high = room;
    for (let index = 0; index < 60; index++) {
      const middle = (low + high) / 2;
      if (seen(sign * middle)) high = middle; else low = middle;
    }
    return high;
  };
  return { measured, effective, rise: smallest(1 - baseline, 1), fall: smallest(baseline, -1) };
}

/** The most information any number of people can give with this many sites. */
export function informationCeiling(design: LearningDesign): number {
  return design.similarity === 0 ? Infinity : design.sitesPerGroup / design.similarity;
}
