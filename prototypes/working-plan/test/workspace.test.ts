import assert from "node:assert/strict";
import test from "node:test";
import { serializeBriefJson } from "@diagnostic-odyssey/brief-core";
import { calculateScenario, oneWaySensitivity } from "@diagnostic-odyssey/scenario-engine";
import { buildSensitivityValues } from "../../../apps/web/src/data/decisionVisuals.ts";
import { createPlanningScenarioDefaults, PILOT_STRATEGY_PRESETS } from "../../../apps/web/src/data/planningScenarioDefaults.ts";
import { composePlanningBrief } from "../../../apps/web/src/data/planningBriefComposition.ts";
import { loadEvidence } from "../src/model/evidence.ts";
import { peopleField, sensitivityTable, thresholdView } from "../src/model/planView.ts";
import { decodeSketch, encodeSketch } from "../src/model/sketchLink.ts";
import {
  composeBrief,
  createWorkspace,
  draftEvaluation,
  pilotLocalContext,
  scenarioResultOf,
  selectedDataRequests,
  selectedLocalContext,
  SENSITIVITY_FIELDS,
  sensitivityStatus,
  workspaceReducer,
  type Workspace,
  type WorkspaceAction
} from "../src/model/workspace.ts";

const evidence = loadEvidence();
const reduce = workspaceReducer(evidence);
const run = (...actions: WorkspaceAction[]): Workspace => actions.reduce(reduce, createWorkspace(evidence));
const AT = "2026-12-11T12:00:00.000Z";

test("the workspace starts from the production planning defaults and the production selections", () => {
  const state = run();
  assert.deepEqual(state.scenario, createPlanningScenarioDefaults());
  assert.equal(selectedLocalContext(evidence, state).length, 34, "all reviewed WV records start included, as in production");
  assert.equal(pilotLocalContext(evidence, state), null);
  assert.deepEqual(state.briefDataRequestIds, []);
});

test("engine parity: presets apply exactly as Strategy Lab applies them and results come from calculateScenario", () => {
  const expected: Record<string, [number, number, number, number, number]> = {
    "focused-clinic-pilot": [600, 600, 0, 2400, 252000],
    "regional-navigation-program": [3000, 3000, 0, 18000, 1200000],
    "high-demand-stress-test": [6300, 3000, 3300, 18000, 1200000]
  };
  for (const preset of PILOT_STRATEGY_PRESETS) {
    const state = run({ type: "preset", presetId: preset.id });
    assert.deepEqual(state.scenario, { ...createPlanningScenarioDefaults(), ...preset.values, scenario_id: preset.id });
    const result = scenarioResultOf(state.scenario);
    assert.deepEqual(result, calculateScenario(state.scenario));
    assert.deepEqual([result?.intended_reach, result?.reached_participants, result?.capacity_gap, result?.difference_person_months, result?.program_resource_requirement], expected[preset.id]);
  }
});

test("drafts apply only when the production validator accepts them", () => {
  const ok = run({ type: "draft", field: "reach", raw: "30" });
  assert.equal(ok.scenario.reach, 0.3);
  const bad = run({ type: "draft", field: "alternative_window_months", raw: "13" });
  assert.equal(bad.scenario.alternative_window_months, 6, "invalid draft is not applied");
  assert.equal(draftEvaluation(bad).errors.alternative_window_months, "Planning recognition window cannot exceed baseline recognition window.");
  const junk = run({ type: "draft", field: "capacity", raw: "2e" });
  assert.equal(junk.scenario.capacity, 3000);
  assert.equal(draftEvaluation(junk).applied, false);
});

test("sensitivity uses the production test values and the engine's one-way sensitivity", () => {
  const scenario = createPlanningScenarioDefaults();
  for (const field of SENSITIVITY_FIELDS) {
    const table = sensitivityTable(scenario, field);
    const points = oneWaySensitivity(scenario, field, buildSensitivityValues(scenario, field));
    assert.deepEqual(table.columns.map(column => column.result), points.map(point => point.result), field);
    assert.equal(table.columns.filter(column => column.current).length, 1, field);
  }
  assert.deepEqual(sensitivityTable(scenario, "capacity").columns.map(c => c.input), [1500, 2250, 3000, 3750, 4500]);
});

test("capacity threshold equals intended reach (production curve)", () => {
  const stress = run({ type: "preset", presetId: "high-demand-stress-test" }).scenario;
  const view = thresholdView(stress);
  assert.ok(!("unavailable" in view));
  if (!("unavailable" in view)) {
    assert.equal(view.breakEven, calculateScenario(stress).intended_reach);
    assert.equal(view.sufficient, false);
  }
});

test("people field scales engine counts without inventing any", () => {
  const stress = run({ type: "preset", presetId: "high-demand-stress-test" }).scenario;
  const result = calculateScenario(stress);
  const field = peopleField(stress.eligible_population, result);
  assert.ok(field);
  assert.equal(field?.unit, 100);
  assert.deepEqual([field?.served, field?.beyond, field?.rest], [30, 33, 117]);
});

test("sensitivity requests: start included, go stale when the plan changes, leave the Brief until refreshed", () => {
  let state = run({ type: "add-sensitivity-request", field: "capacity" });
  assert.deepEqual(state.briefDataRequestIds, ["session.sensitivity.capacity"]);
  assert.equal(sensitivityStatus(state, "capacity"), "current");
  assert.equal(selectedDataRequests(evidence, state).length, 1);
  state = reduce(state, { type: "draft", field: "capacity", raw: "2000" });
  assert.equal(sensitivityStatus(state, "capacity"), "stale");
  assert.equal(selectedDataRequests(evidence, state).length, 0);
  const staleBrief = composeBrief(evidence, state, AT);
  assert.ok(staleBrief.warnings.some(w => /stale for the current scenario/.test(w)));
  state = reduce(state, { type: "refresh-request", requestId: "session.sensitivity.capacity" });
  assert.equal(sensitivityStatus(state, "capacity"), "current");
  assert.deepEqual(state.briefDataRequestIds, ["session.sensitivity.capacity"], "refresh keeps the existing choice");
});

test("national-finding requests are the production template and reach the Brief JSON", () => {
  const state = run({ type: "add-national-request", estimateId: "meps24-prior-approval-denied-delayed" });
  const brief = composeBrief(evidence, state, AT);
  const request = brief.data_requests.find(r => r.request_id === "session.national-finding.meps24-prior-approval-denied-delayed");
  assert.ok(request);
  assert.match(request?.rationale ?? "", /^National context only \(United States national evidence, 2024\)/);
  assert.equal(request?.target_mechanism, null);
  const ineligible = run({ type: "add-national-request", estimateId: "meps24-gross-all-cause-spending-mean" });
  assert.equal(ineligible.analystDataRequests.length, 0, "spending is never eligible");
});

test("the Brief is the production composition for the same sources, and the JSON is the production serializer's", () => {
  const state = run(
    { type: "preset", presetId: "high-demand-stress-test" },
    { type: "add-sensitivity-request", field: "capacity" },
    { type: "add-national-request", estimateId: "meps24-prior-approval-denied-delayed" },
    { type: "local-context", indicatorId: "wv.acs.broadband_pct", selected: false },
    { type: "attach-pilot-context", indicatorId: "wv.acs.broadband_pct" }
  );
  const brief = composeBrief(evidence, state, AT);
  const reference = composePlanningBrief({
    bundle: evidence.bundle,
    localContext: evidence.localContext,
    localContextStatus: "loaded",
    selectedLocalContext: selectedLocalContext(evidence, state),
    pilotLocalContext: pilotLocalContext(evidence, state),
    scenario: state.scenario,
    scenarioResult: calculateScenario(state.scenario),
    briefDataRequestIds: state.briefDataRequestIds,
    selectedDataRequests: selectedDataRequests(evidence, state),
    generatedAt: AT
  });
  assert.equal(serializeBriefJson(brief), serializeBriefJson(reference));
  assert.equal(brief.burden_findings.length, 21);
  assert.equal(brief.local_context.length, 34, "33 selected plus the attached record, merged by production");
  assert.equal(brief.data_requests.length, 2);
  for (const warning of [
    "Gross burden is not attributable burden.",
    "Local context informs implementation and does not modify national burden.",
    "Scenario outputs are deterministic planning quantities, not savings, ROI, causal benefit, or observed improvement."
  ]) assert.ok(brief.warnings.includes(warning));
  assert.ok(!state.featured.some(id => !brief.burden_findings.some(e => e.estimate_id === id)), "featured is presentation-only and within the exported set");
});

test("featured figures never change what the Brief exports", () => {
  const a = run();
  const b = run({ type: "toggle-featured", estimateId: "meps24-gross-all-cause-spending-total" }, { type: "toggle-featured", estimateId: "meps24-phq2-screen-positive" });
  assert.equal(serializeBriefJson(composeBrief(evidence, a, AT)), serializeBriefJson(composeBrief(evidence, b, AT)));
});

test("experimental sketch links carry only the eight numbers and pass the production validator", () => {
  const stress = run({ type: "preset", presetId: "high-demand-stress-test" }).scenario;
  const encoded = encodeSketch(stress);
  assert.match(encoded, /^[ercbahfp0-9.~]+$/);
  const decoded = decodeSketch(encoded, createPlanningScenarioDefaults());
  assert.ok(decoded);
  for (const key of ["eligible_population", "reach", "capacity", "baseline_window_months", "alternative_window_months", "horizon_months", "fixed_cost", "per_participant_cost"] as const) {
    assert.equal(decoded?.[key], stress[key]);
  }
  assert.equal(decoded?.scenario_id, createPlanningScenarioDefaults().scenario_id);
  assert.equal(decodeSketch("e1~r2~c3", createPlanningScenarioDefaults()), null);
  assert.equal(decodeSketch(encoded.replace("a6", "a60"), createPlanningScenarioDefaults()), null, "window beyond baseline is rejected");
  assert.equal(decodeSketch(encoded.replace(/e\d+/, "e<script>"), createPlanningScenarioDefaults()), null);
});
