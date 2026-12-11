import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import type { Scenario } from "@diagnostic-odyssey/contracts";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";
import { describeResourceBasis } from "../src/data/pilotDecisionPresentation.ts";
import { PILOT_STRATEGY_PRESETS, createPlanningScenarioDefaults } from "../src/data/planningScenarioDefaults.ts";
import { describeScenario } from "../src/data/scenarioPresentation.ts";

const readSource = (path: string) =>
  readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

function scenarioWith(overrides: Partial<Scenario>): Scenario {
  return { ...createPlanningScenarioDefaults(), ...overrides };
}

test("resource requirement names its denominator and excludes participants beyond capacity (#145)", () => {
  // The issue's worked example: 4,800 intended, 3,000 served, 1,800 beyond capacity, $1,200,000.
  const result = calculateScenario(scenarioWith({ reach: 0.4 }));
  assert.equal(result.intended_reach, 4800);
  assert.equal(result.reached_participants, 3000);
  assert.equal(result.capacity_gap, 1800);
  assert.equal(result.program_resource_requirement, 1200000);
  // The engine costs served participants only, so the sentence must say the same thing.
  assert.equal(result.variable_program_cost, 300 * result.reached_participants);

  const basis = describeResourceBasis(result);
  assert.match(basis, /Covers the 3,000 participants served within capacity, not all 4,800 intended\./);
  assert.match(basis, /The 1,800 beyond capacity are excluded from this figure\./);
  assert.match(basis, /Analyst-modeled program expenditure, not an estimated impact or savings\.$/);
});

test("resource basis is computed, not hardcoded, across full coverage, singular and zero-demand cases", () => {
  const full = describeResourceBasis(calculateScenario(createPlanningScenarioDefaults()));
  assert.match(full, /^Covers all 3,000 participants intended, who fit within capacity\./);
  assert.doesNotMatch(full, /beyond capacity/);

  const single = describeResourceBasis(calculateScenario(scenarioWith({ eligible_population: 4, reach: 0.25, capacity: 10 })));
  assert.match(single, /^Covers all 1 participant intended/);

  const stress = describeResourceBasis(calculateScenario(scenarioWith(PILOT_STRATEGY_PRESETS[2]!.values)));
  assert.match(stress, /not all 6,300 intended\. The 3,300 beyond capacity are excluded/);

  const none = describeResourceBasis(calculateScenario(scenarioWith({ reach: 0 })));
  assert.match(none, /^No participants are intended under the current reach assumption, so only fixed program cost is counted\./);

  for (const sentence of [full, single, stress, none]) {
    assert.match(sentence, /not an estimated impact or savings\.$/);
  }
});

test("Strategy Lab and the Planning Brief state the resource basis from the same helper", () => {
  const results = readSource("../src/pages/pilot/ResultsPanel.tsx");
  const brief = readSource("../src/pages/BriefPage.tsx");
  assert.match(results, /describeResourceBasis\(scenarioResult\)/);
  assert.match(brief, /describeResourceBasis\(brief\.scenario\.result\)/);
  assert.match(results, /Resource requirement basis:/);
  assert.match(brief, /Resource requirement basis:/);
});

test("session-only workspace state is disclosed on every workspace route without implying restore (#145)", () => {
  const shell = readSource("../src/components/AppShell.tsx");
  const strip = readSource("../src/components/WorkspaceContextStrip.tsx");
  assert.match(shell, /const isWorkspaceRoute = location\.pathname !== "\/"/);
  assert.match(shell, /isWorkspaceRoute && <WorkspaceContextStrip key=\{location\.pathname\} advisorAvailable=\{advisorAvailable\} \/>/);
  assert.match(strip, /<span>Session only<span className="workspace-context-session-detail"> · not saved<\/span><\/span>/);
  assert.match(strip, /cleared when the tab is reloaded or closed/);
  assert.match(strip, /it cannot be re-imported to restore a session/);
  assert.match(strip, /<Link className="text-button" to="\/brief#brief-export-actions">/);
  // Disclosure only: no persistence is introduced.
  assert.doesNotMatch(strip, /localStorage|sessionStorage/);
  assert.doesNotMatch(readSource("../src/data/ArtifactContext.tsx"), /localStorage|sessionStorage/);
  assert.doesNotMatch(strip, /style=\{\{/);
});

test("sensitivity series is disclosed as staying outside the Brief, JSON companion and AI handoff (#145)", () => {
  const sensitivity = readSource("../src/components/SensitivityExplorer.tsx");
  assert.match(sensitivity, /this sensitivity series is not part of the Planning Brief, its JSON\s+companion or the AI handoff/);
  assert.match(sensitivity, /<Link to="\/data-requests">Data requests<\/Link>/);
  assert.match(sensitivity, /<Link to="\/brief">Planning Brief<\/Link>/);
  // The handoff contract itself is unchanged.
  assert.match(readSource("../src/data/aiHandoff.ts"), /sensitivity_status: "not_in_planning_brief"/);
});

test("Data requests stays a first-class destination whose accessible name is exactly its label (#145)", () => {
  const shell = readSource("../src/components/AppShell.tsx");
  assert.match(shell, /to="\/data-requests"\s+end\s+className="atlas-requests-link"/);
  assert.match(shell, /<span className="atlas-requests-count" aria-hidden="true">\{currentRequestCount\}<\/span>/);
  assert.match(shell, /<nav className="footer-links" aria-label="Supporting navigation">/);
});

test("scenario names shown to analysts are never internal identifiers (#39)", () => {
  const defaults = createPlanningScenarioDefaults();
  assert.deepEqual(describeScenario(defaults), { label: "Regional Navigation Program", matchesPreset: true });

  for (const preset of PILOT_STRATEGY_PRESETS) {
    const applied = scenarioWith({ ...preset.values, scenario_id: preset.id });
    assert.deepEqual(describeScenario(applied), { label: preset.label, matchesPreset: true });
    // One edited assumption: the preset name may no longer vouch for the numbers.
    const edited = describeScenario({ ...applied, capacity: applied.capacity + 1 });
    assert.equal(edited.matchesPreset, false);
    assert.equal(edited.label, `Custom assumptions (edited from ${preset.label})`);
  }

  const custom = describeScenario(scenarioWith({ capacity: 1234 }));
  assert.equal(custom.label, "Custom assumptions");
  assert.doesNotMatch(custom.label, /illustrative-navigation-pilot-default/);

  const requests = readSource("../src/pages/DataRequestsPage.tsx");
  assert.match(requests, /describeScenario\(scenario\)\.label/);
  assert.doesNotMatch(requests, /<small>\{scenario \? scenario\.scenario_id/);
});
