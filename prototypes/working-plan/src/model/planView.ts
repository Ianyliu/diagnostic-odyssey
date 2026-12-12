import type { Scenario, ScenarioResult } from "@diagnostic-odyssey/contracts";
import {
  buildCapacityThresholdCurveResult,
  evaluateScenarioSensitivity,
  formatPlanningCurrency,
  formatPlanningNumber,
  formatPlanningPercent,
  type SensitivityField
} from "./app.ts";

/**
 * Presentation of the applied scenario. Every quantity shown comes from the scenario engine
 * (calculateScenario / oneWaySensitivity via the app's evaluateScenarioSensitivity) or from the
 * app's capacity-threshold helper. This module only formats, labels and scales those outputs
 * for drawing; it never derives a new planning quantity.
 */

export const people = (value: number) => formatPlanningNumber(value);
export const usd = (value: number) => formatPlanningCurrency(value);
export const percent = (proportion: number) => formatPlanningPercent(proportion);
export const months = (value: number) => `${formatPlanningNumber(value)} ${value === 1 ? "month" : "months"}`;
export const personMonths = (value: number) => `${formatPlanningNumber(value)} person-months`;

/* ------------------------------------------------------------------ people field ------------- */

export interface PeopleField {
  /** People represented by one dot. */
  unit: number;
  served: number;
  beyond: number;
  rest: number;
  total: number;
}

const DOT_UNITS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000];
const MAX_DOTS = 240;

/** Scale engine counts to dots. A nonzero group always gets at least one dot; labels carry the exact counts. */
export function peopleField(eligible: number, result: ScenarioResult): PeopleField | null {
  if (!(eligible > 0)) return null;
  const unit = DOT_UNITS.find(candidate => Math.ceil(eligible / candidate) <= MAX_DOTS) ?? null;
  if (unit === null) return null;
  const dots = (count: number) => count > 0 ? Math.max(1, Math.round(count / unit)) : 0;
  const total = Math.max(1, Math.round(eligible / unit));
  const served = dots(result.reached_participants);
  const beyond = dots(result.capacity_gap);
  const rest = Math.max(0, total - served - beyond);
  return { unit, served, beyond, rest, total: served + beyond + rest };
}

/* ------------------------------------------------------------------ sensitivity -------------- */

export interface SensitivityColumn {
  input: number;
  inputLabel: string;
  current: boolean;
  result: ScenarioResult;
}

export interface SensitivityTable {
  field: SensitivityField;
  title: string;
  question: string;
  columns: SensitivityColumn[];
  error: string | null;
  /** Which outputs actually move across the tested values (rows that are constant are flagged). */
  moves: { reached: boolean; gap: boolean; difference: boolean; resources: boolean };
}

const SENSITIVITY_COPY: Record<SensitivityField, { title: string; question: string; label: (value: number) => string; current: (s: Scenario) => number }> = {
  reach: {
    title: "Intended reach",
    question: "What if the pilot reaches a different share of the eligible population?",
    label: value => percent(value),
    current: s => s.reach
  },
  capacity: {
    title: "Program capacity",
    question: "What if the program can take more or fewer participants?",
    label: value => people(value),
    current: s => s.capacity
  },
  alternative_window_months: {
    title: "Planning recognition window",
    question: "What if recognition and referral take longer or shorter than planned?",
    label: value => months(value),
    current: s => s.alternative_window_months
  }
};

export function sensitivityTable(scenario: Scenario, field: SensitivityField): SensitivityTable {
  const copy = SENSITIVITY_COPY[field];
  const { points, error } = evaluateScenarioSensitivity(scenario, field);
  const current = copy.current(scenario);
  const columns = points.map(point => ({ input: point.input_value, inputLabel: copy.label(point.input_value), current: point.input_value === current, result: point.result }));
  const distinct = (pick: (r: ScenarioResult) => number) => new Set(columns.map(column => pick(column.result))).size > 1;
  return {
    field,
    title: copy.title,
    question: copy.question,
    columns,
    error,
    moves: {
      reached: distinct(r => r.reached_participants),
      gap: distinct(r => r.capacity_gap),
      difference: distinct(r => r.difference_person_months),
      resources: distinct(r => r.program_resource_requirement)
    }
  };
}

/* ------------------------------------------------------------------ capacity threshold ------- */

export interface ThresholdView {
  breakEven: number;
  current: number;
  sufficient: boolean;
  points: { capacity: number; reached: number; gap: number; current: boolean; breakEven: boolean }[];
  maxCapacity: number;
  maxY: number;
}

export function thresholdView(scenario: Scenario): ThresholdView | { unavailable: string } {
  const built = buildCapacityThresholdCurveResult(scenario);
  if (built.status !== "available") return { unavailable: built.message };
  const curve = built.curve;
  return {
    breakEven: curve.breakEvenCapacity,
    current: curve.currentCapacity,
    sufficient: curve.currentGap === 0,
    points: curve.points.map(point => ({ capacity: point.capacity, reached: point.reachedParticipants, gap: point.capacityGap, current: point.isCurrent, breakEven: point.isBreakEven })),
    maxCapacity: curve.maxCapacity,
    maxY: curve.maxY
  };
}

/* ------------------------------------------------------------------ worksheet formulas ------- */

/** "Show your working" text for each calculated result. The numbers are the engine's; the words explain the rule. */
export function workingFor(scenario: Scenario, result: ScenarioResult) {
  return {
    intended: `${percent(scenario.reach)} of ${people(scenario.eligible_population)} assumed eligible, rounded to whole people`,
    reached: `the smaller of ${people(result.intended_reach)} intended and ${people(scenario.capacity)} modeled capacity`,
    gap: result.capacity_gap > 0
      ? `${people(result.intended_reach)} intended minus ${people(scenario.capacity)} modeled capacity`
      : `modeled capacity covers every intended participant`,
    difference: `${people(result.reached_participants)} participants × (${months(Math.min(scenario.baseline_window_months, scenario.horizon_months))} − ${months(Math.min(scenario.alternative_window_months, scenario.horizon_months))}), each window capped at the ${months(scenario.horizon_months)} horizon`,
    resources: `${usd(scenario.fixed_cost)} fixed + ${usd(scenario.per_participant_cost)} × ${people(result.reached_participants)} participants`
  };
}
