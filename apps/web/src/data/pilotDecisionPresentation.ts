import { formatPlanningNumber } from "./planningNumberFormatting.ts";
import type { Scenario, ScenarioResult } from "@diagnostic-odyssey/contracts";

const integer = new Intl.NumberFormat("en-US", {maximumFractionDigits: 0});
const windowDelta = new Intl.NumberFormat("en-US", {maximumFractionDigits: 2});

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export interface CapacityCoveragePresentation {
  headline: string;
  coveragePercent: number | null;
  ariaLabel: string;
  noDemandCopy: string | null;
}

/**
 * Whole-percent coverage that never rounds across a boundary the arithmetic does not cross: a
 * remaining capacity gap never reads "100%", and a nonzero number served never reads "0%".
 */
function formatCoverageHeadline(coveragePercent: number, result: ScenarioResult): string {
  const rounded = Math.round(coveragePercent);
  if (result.capacity_gap > 0 && rounded >= 100) return ">99%";
  if (result.reached_participants > 0 && rounded <= 0) return "<1%";
  return `${rounded}%`;
}

export function getCapacityCoveragePresentation(
  result: ScenarioResult
): CapacityCoveragePresentation {
  if (result.intended_reach === 0) {
    return {
      headline: "N/A",
      coveragePercent: null,
      ariaLabel: `No intended participants under the current planning assumptions; capacity gap ${formatPlanningNumber(result.capacity_gap, integer)}.`,
      noDemandCopy: "No intended participants under the current reach assumption."
    };
  }

  const coveragePercent = clampPercent(
    (result.reached_participants / result.intended_reach) * 100
  );
  return {
    headline: formatCoverageHeadline(coveragePercent, result),
    coveragePercent,
    ariaLabel: `${formatPlanningNumber(result.reached_participants, integer)} of ${formatPlanningNumber(result.intended_reach, integer)} intended participants fit within the current program capacity assumption; capacity gap ${formatPlanningNumber(result.capacity_gap, integer)}.`,
    noDemandCopy: null
  };
}


export function formatRecognitionWindowDifference(
  baselineMonths: number,
  alternativeMonths: number
): string {
  return formatPlanningNumber(baselineMonths - alternativeMonths, windowDelta);
}

function participants(count: number): string {
  return `${formatPlanningNumber(count, integer)} ${count === 1 ? "participant" : "participants"}`;
}

/**
 * State the denominator of the program-resource requirement. The engine costs only participants
 * served within capacity, so a capacity gap must never be read as funded, and the figure is planning
 * expenditure rather than an impact or savings estimate.
 */
/**
 * The arithmetic caps both recognition windows at the planning horizon (person-months are counted only
 * inside it). When an entered window exceeds the horizon, say so, because the window bars show the
 * entered values and would otherwise imply a difference the exposure arithmetic does not use.
 */
export function describeHorizonCap(scenario: Scenario): string | null {
  const horizon = scenario.horizon_months;
  const baseline = scenario.baseline_window_months;
  const planning = scenario.alternative_window_months;
  if (baseline <= horizon && planning <= horizon) return null;
  const months = (value: number) => formatPlanningNumber(Math.min(value, horizon), windowDelta);
  return `The ${formatPlanningNumber(horizon, windowDelta)}-month planning horizon caps both windows, so the exposure difference uses ${months(baseline)} → ${months(planning)} months.`;
}

export function describeResourceBasis(result: ScenarioResult): string {
  const boundary = "Analyst-modeled program expenditure, not an estimated impact or savings.";
  if (result.intended_reach === 0) {
    return `No participants are intended under the current reach assumption, so only fixed program cost is counted. ${boundary}`;
  }
  if (result.capacity_gap > 0) {
    return `Covers the ${participants(result.reached_participants)} served within capacity, not all ${formatPlanningNumber(result.intended_reach, integer)} intended. The ${formatPlanningNumber(result.capacity_gap, integer)} beyond capacity ${result.capacity_gap === 1 ? "is" : "are"} excluded from this figure. ${boundary}`;
  }
  return `Covers all ${participants(result.reached_participants)} intended, who fit within capacity. ${boundary}`;
}
