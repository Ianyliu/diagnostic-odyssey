/**
 * Writes the values a prototype must display, straight from the kit, for the parity check.
 * Usage: node --experimental-strip-types prototypes/kit/expected.ts <output.json>
 */
import { writeFileSync } from "node:fs";
import {
  applyPreset,
  compare,
  composeBrief,
  briefJson,
  createWorkspace,
  defaultScenario,
  evaluate,
  listLocalFigures,
  listNationalFigures,
  listPresets,
  loadEvidence,
  PLANNING_DEFAULTS_LABEL,
  ALWAYS_PRESENT_WARNINGS,
  sensitivity,
  SENSITIVITY_FIELDS,
  thresholdCurve,
  withInput,
  type Scenario
} from "./index.ts";

const evidence = loadEvidence();
const base = defaultScenario();

const cases: { id: string; inputs: Partial<Scenario>; scenario: Scenario }[] = [
  { id: "default", inputs: {}, scenario: base },
  ...listPresets().map(preset => ({ id: `preset:${preset.id}`, inputs: { ...preset.values }, scenario: applyPreset(base, preset.id) })),
  { id: "capacity-600", inputs: { capacity: 600 }, scenario: withInput(base, "capacity", 600) },
  { id: "capacity-4500", inputs: { capacity: 4500 }, scenario: withInput(base, "capacity", 4500) },
  { id: "reach-40", inputs: { reach: 0.4 }, scenario: withInput(base, "reach", 0.4) },
  { id: "window-8", inputs: { alternative_window_months: 8 }, scenario: withInput(base, "alternative_window_months", 8) },
  { id: "horizon-6", inputs: { horizon_months: 6 }, scenario: withInput(base, "horizon_months", 6) },
  { id: "capacity-0", inputs: { capacity: 0 }, scenario: withInput(base, "capacity", 0) }
];

const generatedAt = "2026-12-11T00:00:00.000Z";
const output = {
  kind: "kit-expected-values",
  generatedAt,
  requiredLabels: { planningDefaults: PLANNING_DEFAULTS_LABEL, warnings: ALWAYS_PRESENT_WARNINGS },
  national: listNationalFigures(evidence.bundle).map(({ figure }) => ({
    id: figure.id, valueText: figure.valueText, proseText: figure.proseText, raw: figure.raw,
    uncertaintyText: figure.uncertainty?.text ?? null, uncertaintyProse: figure.uncertainty?.proseText ?? null,
    qualifiers: figure.qualifiers, citable: figure.citable
  })),
  local: listLocalFigures(evidence.local).map(({ figure }) => ({
    id: figure.id, valueText: figure.valueText, proseText: figure.proseText, raw: figure.raw,
    uncertaintyText: figure.uncertainty?.text ?? null, uncertaintyProse: figure.uncertainty?.proseText ?? null,
    qualifiers: figure.qualifiers
  })),
  cases: cases.map(entry => {
    const evaluation = evaluate(entry.scenario);
    return {
      id: entry.id,
      inputs: entry.inputs,
      result: evaluation.ok ? evaluation.result : null,
      sensitivity: Object.fromEntries(SENSITIVITY_FIELDS.map(field => [field, sensitivity(entry.scenario, field).points.map(point => ({
        input: point.input_value, reached: point.result.reached_participants, gap: point.result.capacity_gap, requirement: point.result.program_resource_requirement
      }))])),
      curveStatus: thresholdCurve(entry.scenario).status,
      comparison: compare(entry.scenario).map(row => ({ id: row.id, reached: row.result?.reached_participants ?? null, gap: row.result?.capacity_gap ?? null, cost: row.result?.program_resource_requirement ?? null }))
    };
  }),
  defaultBriefJson: briefJson(composeBrief(createWorkspace(evidence), evidence, generatedAt))
};

const digits = (text: string) => (text.match(/[\d.,]+/g) ?? []).join(" ");
for (const entry of output.national) {
  if (digits(entry.valueText) !== digits(entry.proseText)) throw new Error(`prose wording changed the digits of ${entry.id}`);
  if (entry.uncertaintyText !== null && digits(entry.uncertaintyText) !== digits(entry.uncertaintyProse ?? "")) throw new Error(`prose wording changed the interval of ${entry.id}`);
}

const target = process.argv[2];
if (!target) throw new Error("usage: expected.ts <output.json>");
writeFileSync(target, JSON.stringify(output, null, 2) + "\n");
console.log(`wrote ${target}: ${output.national.length} national, ${output.local.length} local, ${output.cases.length} cases`);
