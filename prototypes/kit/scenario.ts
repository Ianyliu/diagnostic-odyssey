/**
 * Planning arithmetic for the prototypes. Every number comes from the qualified scenario engine and
 * the application's own sensitivity, threshold and comparison modules. Nothing is calculated here.
 */
import { validateScenario, type Scenario, type ScenarioResult } from "@diagnostic-odyssey/contracts";
import { calculateScenario, InvalidScenarioError, InvalidScenarioResultError, type SensitivityPoint } from "@diagnostic-odyssey/scenario-engine";
import {
  createPlanningScenarioDefaults,
  PILOT_STRATEGY_PRESETS,
  PLANNING_DEFAULTS_DESCRIPTION,
  PLANNING_DEFAULTS_LABEL,
  type PilotStrategyPreset
} from "../../apps/web/src/data/planningScenarioDefaults.ts";
import { evaluateScenarioSensitivity, type SensitivityField } from "../../apps/web/src/data/decisionVisuals.ts";
import {
  buildCapacityThresholdCurveResult,
  CAPACITY_THRESHOLD_UNAVAILABLE_LABELS,
  type CapacityThresholdCurveResult
} from "../../apps/web/src/data/capacityThresholdCurve.ts";
import { buildScenarioComparisonRows, presetMatchesScenario, type ScenarioComparisonRow } from "../../apps/web/src/data/scenarioComparison.ts";
import { pilotInputFields, type PilotNumericField } from "../../apps/web/src/data/pilotInputDraft.ts";

export { PLANNING_DEFAULTS_LABEL, PLANNING_DEFAULTS_DESCRIPTION, CAPACITY_THRESHOLD_UNAVAILABLE_LABELS, pilotInputFields };
export type { PilotNumericField, PilotStrategyPreset, SensitivityField, SensitivityPoint, CapacityThresholdCurveResult, ScenarioComparisonRow };

/** The application prints this next to every sensitivity series (SensitivityExplorer). */
export const SENSITIVITY_NOTE = "Mechanical test range · other inputs fixed · not evidence-derived.";

/** The outputs the engine is allowed to produce, and what they are not. */
export const SCENARIO_BOUNDARY = "Scenario outputs are deterministic planning quantities, not savings, ROI, causal benefit, or observed improvement.";

export const SENSITIVITY_FIELDS: readonly SensitivityField[] = ["capacity", "reach", "alternative_window_months"];

export const INPUT_FIELDS: readonly PilotNumericField[] = pilotInputFields.map(field => field.key);

/** Slider ranges are interface affordances only; typed values outside them are still validated by the contract. */
export const INPUT_BOUNDS: Readonly<Record<PilotNumericField, { min: number; max: number; step: number }>> = Object.freeze({
  eligible_population: { min: 0, max: 30000, step: 500 },
  reach: { min: 0, max: 1, step: 0.01 },
  capacity: { min: 0, max: 8000, step: 50 },
  baseline_window_months: { min: 1, max: 24, step: 1 },
  alternative_window_months: { min: 1, max: 24, step: 1 },
  horizon_months: { min: 1, max: 36, step: 1 },
  fixed_cost: { min: 0, max: 1000000, step: 10000 },
  per_participant_cost: { min: 0, max: 1000, step: 10 }
});

export function defaultScenario(): Scenario {
  return createPlanningScenarioDefaults();
}

export function listPresets(): readonly PilotStrategyPreset[] {
  return PILOT_STRATEGY_PRESETS;
}

/** Same rule as the Strategy Lab: the preset's values replace the inputs and its id becomes the scenario id. */
export function applyPreset(base: Scenario, presetId: string): Scenario {
  const preset = PILOT_STRATEGY_PRESETS.find(candidate => candidate.id === presetId);
  if (!preset) return base;
  return { ...base, ...preset.values, scenario_id: preset.id };
}

export function matchingPreset(scenario: Scenario): PilotStrategyPreset | null {
  return PILOT_STRATEGY_PRESETS.find(preset => presetMatchesScenario(preset, scenario)) ?? null;
}

export type Evaluation =
  | { readonly ok: true; readonly result: ScenarioResult }
  | { readonly ok: false; readonly issues: readonly { path: string; message: string }[] };

/** Validate with the contract, then calculate with the engine. An invalid scenario yields no numbers. */
export function evaluate(scenario: Scenario): Evaluation {
  const issues = validateScenario(scenario);
  if (issues.length > 0) return { ok: false, issues };
  try {
    return { ok: true, result: calculateScenario(scenario) };
  } catch (error) {
    if (error instanceof InvalidScenarioError || error instanceof InvalidScenarioResultError) {
      return { ok: false, issues: [{ path: "scenario", message: error.message }] };
    }
    throw error;
  }
}

/** A copy of the scenario with one planning input replaced. Reach is a proportion (0–1). */
export function withInput(scenario: Scenario, field: PilotNumericField, value: number): Scenario {
  const normal = field === "reach" ? Number(value.toFixed(6)) : value;
  return { ...scenario, [field]: normal };
}

/**
 * Apply an edit only if the result is a valid scenario; otherwise keep the last valid one and report why.
 * This mirrors the application's "draft not applied" rule without its text-draft layer.
 */
export function tryInput(
  scenario: Scenario,
  field: PilotNumericField,
  value: number
): { scenario: Scenario; applied: boolean; issues: readonly { path: string; message: string }[] } {
  if (!Number.isFinite(value)) return { scenario, applied: false, issues: [{ path: `scenario.${field}`, message: "must be a number" }] };
  const candidate = withInput(scenario, field, value);
  const evaluation = evaluate(candidate);
  return evaluation.ok ? { scenario: candidate, applied: true, issues: [] } : { scenario, applied: false, issues: evaluation.issues };
}

/** One-way sensitivity over the application's own mechanical test range. */
export function sensitivity(scenario: Scenario, field: SensitivityField): { points: SensitivityPoint[]; error: string | null } {
  return evaluateScenarioSensitivity(scenario, field);
}

export function thresholdCurve(scenario: Scenario): CapacityThresholdCurveResult {
  return buildCapacityThresholdCurveResult(scenario);
}

/** The three presets and the current inputs, with signed differences. Descriptive only: nothing is ranked. */
export function compare(scenario: Scenario): readonly ScenarioComparisonRow[] {
  return buildScenarioComparisonRows(scenario);
}
