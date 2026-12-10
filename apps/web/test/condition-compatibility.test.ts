import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { buildPlanningBrief, serializeBriefJson } from "@diagnostic-odyssey/brief-core";
import { longCovidAdapter, mecfsAdapter } from "@diagnostic-odyssey/condition-adapters";
import { canExportEstimate, validateScenario, type AnalysisContext, type Scenario } from "@diagnostic-odyssey/contracts";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";
import { describeConditionCompatibility } from "../src/data/conditionCompatibility.ts";
import { createSensitivityDataRequest, isDataRequestCurrentForScenario } from "../src/data/dataRequestTemplates.ts";
import { createPlanningScenarioDefaults } from "../src/data/planningScenarioDefaults.ts";
import { loadReviewedMepsArtifact } from "../src/data/reviewedArtifact.ts";
import { loadReviewedWvLocalContextArtifact } from "../src/data/reviewedLocalContext.ts";

const readSource = (path: string) =>
  readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

function mecfsScenario(): Scenario {
  return {
    ...createPlanningScenarioDefaults(),
    scenario_id: "mecfs-compatibility-proof",
    target_pathway_step: mecfsAdapter.pathway_steps[0]!.id
  };
}

const mecfsContext: AnalysisContext = {
  condition_id: mecfsAdapter.condition_id,
  cohort_id: mecfsAdapter.reference_cohort_id,
  age_range: "not established",
  evidence_year: 2024,
  geography_scope: "No reviewed national evidence",
  local_context_id: null,
  severity_filter: null,
  artifact_version: "mecfs-compatibility-proof"
};

test("ME/CFS marks every burden output unavailable and states no number (#27)", () => {
  const compatibility = describeConditionCompatibility(mecfsAdapter);
  assert.equal(compatibility.conditionLabel, "ME/CFS");
  assert.equal(compatibility.burdenOutputs.length, mecfsAdapter.burden_domain_ids.length + 2);
  for (const row of compatibility.burdenOutputs) {
    assert.equal(row.state, "unavailable", row.id);
    assert.match(row.note, /nothing is borrowed from another condition/i);
    assert.doesNotMatch(`${row.label} ${row.note}`, /\d/, `${row.id} must not state a figure`);
  }
  const ids = compatibility.burdenOutputs.map(row => row.id);
  assert.ok(ids.includes("payer-composition"));
  assert.ok(ids.includes("delayed-recognition-cost"));
});

test("reusable modules are reported as carrying over, and only those", () => {
  const compatibility = describeConditionCompatibility(mecfsAdapter);
  assert.deepEqual(compatibility.reusableModules.map(row => row.id), [
    "condition-context",
    "evidence-ledger",
    "scenario-schema",
    "data-requests",
    "local-context",
    "planning-brief"
  ]);
  assert.ok(compatibility.reusableModules.every(row => row.state === "carries_over"));
});

test("availability follows released measure counts and is never assumed for the reference edition", () => {
  const bundle = loadReviewedMepsArtifact();
  const released = Object.fromEntries(
    bundle.burden_domains.map(domain => [domain.domain_id, domain.measures.filter(canExportEstimate).length])
  );
  const reference = describeConditionCompatibility(longCovidAdapter, released);
  const byId = new Map(reference.burdenOutputs.map(row => [row.id, row]));
  assert.equal(byId.get("economic-healthcare")?.state, "available");
  assert.match(byId.get("economic-healthcare")?.note ?? "", /^13 reviewed measures released\.$/);
  assert.equal(byId.get("healthcare-work-admin")?.state, "available");
  assert.equal(byId.get("mental-human")?.state, "available");
  // Even the live edition has no reviewed payer split or delayed-recognition cost.
  assert.equal(byId.get("payer-composition")?.state, "unavailable");
  assert.equal(byId.get("delayed-recognition-cost")?.state, "unavailable");
  // Without counts nothing is presumed available.
  assert.ok(describeConditionCompatibility(longCovidAdapter).burdenOutputs.every(row => row.state === "unavailable"));
});

test("unavailable burden domains do not block the scenario engine or data requests", () => {
  const scenario = mecfsScenario();
  assert.deepEqual(validateScenario(scenario), []);
  const result = calculateScenario(scenario);
  assert.equal(result.target_pathway_step, "recognition");
  assert.equal(result.reached_participants, 3000);
  assert.equal(result.capacity_gap, 0);
  assert.equal(result.program_resource_requirement, 1200000);

  const request = createSensitivityDataRequest(scenario, "capacity");
  assert.equal(isDataRequestCurrentForScenario(request, scenario), true);
  assert.equal(isDataRequestCurrentForScenario(request, { ...scenario, capacity: scenario.capacity + 1 }), false);
});

test("a Planning Brief assembles for ME/CFS with an empty burden section and no borrowed estimate", () => {
  const scenario = mecfsScenario();
  const localRecords = loadReviewedWvLocalContextArtifact().indicators.slice(0, 2);
  const brief = buildPlanningBrief({
    context: mecfsContext,
    estimates: [],
    localContext: localRecords,
    scenario: { input: scenario, result: calculateScenario(scenario) },
    evidence: [],
    dataRequests: [createSensitivityDataRequest(scenario, "capacity")],
    generatedAt: "2026-12-10T00:00:00Z"
  });
  assert.equal(brief.context.condition_id, "mecfs");
  assert.deepEqual(brief.burden_findings, []);
  assert.equal(brief.local_context.length, 2);
  assert.equal(brief.scenario?.result.reached_participants, 3000);
  assert.equal(brief.data_requests.length, 1);

  const json = serializeBriefJson(brief);
  const longCovidMeasureIds = loadReviewedMepsArtifact().burden_domains.flatMap(domain =>
    domain.measures.map(measure => measure.measure_id)
  );
  assert.ok(longCovidMeasureIds.length > 0);
  for (const measureId of longCovidMeasureIds) {
    assert.equal(json.includes(measureId), false, `ME/CFS brief must not carry Long COVID measure ${measureId}`);
  }
  assert.doesNotMatch(json, /long-covid/i);
});

test("the edition drawer renders the compatibility matrix only for a planned condition adapter", () => {
  const drawer = readSource("../src/components/EditionDrawer.tsx");
  assert.match(drawer, /active\.status === "live" \? undefined : getConditionAdapter\(active\.id\)/);
  assert.match(drawer, /describeConditionCompatibility\(plannedAdapter\)/);
  assert.match(drawer, /title="Reused without change"/);
  assert.match(drawer, /title="Burden outputs"/);
  assert.doesNotMatch(drawer, /style=\{\{/);
});
