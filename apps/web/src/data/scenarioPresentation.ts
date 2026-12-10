import type { Scenario } from "@diagnostic-odyssey/contracts";
import { PILOT_STRATEGY_PRESETS, type PilotStrategyPreset } from "./planningScenarioDefaults.ts";

export interface ScenarioDescription {
  /** Reader-facing name; never an internal scenario identifier. */
  readonly label: string;
  /** True only when every planning value still equals a named preset. */
  readonly matchesPreset: boolean;
}

const PRESET_FIELDS = [
  "eligible_population",
  "reach",
  "capacity",
  "baseline_window_months",
  "alternative_window_months",
  "horizon_months",
  "fixed_cost",
  "per_participant_cost"
] as const satisfies readonly (keyof PilotStrategyPreset["values"])[];

function matchesPresetValues(scenario: Scenario, preset: PilotStrategyPreset): boolean {
  return PRESET_FIELDS.every(field => scenario[field] === preset.values[field]);
}

/**
 * Name the applied scenario for people. A preset name is shown only while all of its values are
 * intact; once any assumption is edited the scenario is described as custom, so a familiar name can
 * never vouch for numbers it no longer describes.
 */
export function describeScenario(scenario: Scenario): ScenarioDescription {
  const exact = PILOT_STRATEGY_PRESETS.find(preset => matchesPresetValues(scenario, preset));
  if (exact) return { label: exact.label, matchesPreset: true };
  const origin = PILOT_STRATEGY_PRESETS.find(preset => preset.id === scenario.scenario_id);
  return {
    label: origin ? `Custom assumptions (edited from ${origin.label})` : "Custom assumptions",
    matchesPreset: false
  };
}
