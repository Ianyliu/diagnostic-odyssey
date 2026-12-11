import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import type { Scenario } from "@diagnostic-odyssey/contracts";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";
import {
  describeHorizonCap,
  describeResourceBasis,
  formatRecognitionWindowDifference,
  getCapacityCoveragePresentation
} from "../src/data/pilotDecisionPresentation.ts";

const baseScenario: Scenario = {
  scenario_id: "coverage-test",
  eligible_population: 12000,
  reach: 0.25,
  capacity: 3000,
  baseline_window_months: 12,
  alternative_window_months: 6,
  horizon_months: 12,
  fixed_cost: 300000,
  per_participant_cost: 300,
  target_pathway_step: "recognition-to-referral",
  mechanism: "navigation-support",
  assumption_refs: [],
  artifact_version: "test"
};

const visualSource = readFileSync(
  fileURLToPath(new URL("../src/components/PilotDecisionVisuals.tsx", import.meta.url)),
  "utf8"
);

test("zero reach with positive eligible population renders no-demand capacity coverage", () => {
  const result = calculateScenario({...baseScenario, reach: 0});
  const presentation = getCapacityCoveragePresentation(result);

  assert.equal(result.intended_reach, 0);
  assert.equal(result.capacity_gap, 0);
  assert.equal(presentation.headline, "N/A");
  assert.equal(presentation.coveragePercent, null);
  assert.match(presentation.noDemandCopy ?? "", /No intended participants/i);
  assert.match(presentation.ariaLabel, /No intended participants/i);
  assert.match(presentation.ariaLabel, /capacity gap 0/i);
  assert.doesNotMatch(presentation.ariaLabel, /0 of 0|0% coverage/i);
});

test("zero eligible population renders no-demand capacity coverage", () => {
  const result = calculateScenario({...baseScenario, eligible_population: 0});
  const presentation = getCapacityCoveragePresentation(result);

  assert.equal(result.intended_reach, 0);
  assert.equal(result.capacity_gap, 0);
  assert.equal(presentation.headline, "N/A");
  assert.equal(presentation.coveragePercent, null);
  assert.match(presentation.ariaLabel, /No intended participants/i);
});

test("positive intended reach retains ordinary numeric capacity coverage", () => {
  const result = calculateScenario({...baseScenario, capacity: 1500});
  const presentation = getCapacityCoveragePresentation(result);

  assert.equal(result.intended_reach, 3000);
  assert.equal(result.reached_participants, 1500);
  assert.equal(result.capacity_gap, 1500);
  assert.equal(presentation.coveragePercent, 50);
  assert.equal(presentation.headline, "50%");
  assert.match(presentation.ariaLabel, /1,500 of 3,000 intended participants/i);
});

test("coverage headline never rounds a remaining gap up to 100% or a nonzero number served down to 0%", () => {
  // 10,000 × 30.01% = 3,001 intended; capacity 3,000 leaves a gap of 1 (99.97%).
  const nearlyFull = calculateScenario({...baseScenario, eligible_population: 10000, reach: 0.3001, capacity: 3000});
  assert.equal(nearlyFull.capacity_gap, 1);
  assert.equal(getCapacityCoveragePresentation(nearlyFull).headline, ">99%");
  // 1 of 1,000 served (0.1%).
  const barely = calculateScenario({...baseScenario, eligible_population: 1000, reach: 1, capacity: 1});
  assert.equal(barely.reached_participants, 1);
  assert.equal(getCapacityCoveragePresentation(barely).headline, "<1%");
  // Full coverage and ordinary values are unchanged.
  assert.equal(getCapacityCoveragePresentation(calculateScenario(baseScenario)).headline, "100%");
  assert.equal(getCapacityCoveragePresentation(calculateScenario({...baseScenario, capacity: 2000})).headline, "67%");
  // The gauge shows the same text as the headline.
  assert.doesNotMatch(visualSource, /Math\.round\(coveragePct\)/);
});

test("coverage headline is display-only: five boundary cases keep exact counts and the unrounded share", () => {
  const cases = [
    // [name, scenario overrides, expected headline]
    ["zero served", { capacity: 0 }, "0%"],
    ["nonzero near zero", { eligible_population: 1000, reach: 1, capacity: 1 }, "<1%"],
    ["near complete", { eligible_population: 10000, reach: 0.3001, capacity: 3000 }, ">99%"],
    ["complete", {}, "100%"],
    ["zero denominator", { reach: 0 }, "N/A"]
  ] as const;
  for (const [name, overrides, headline] of cases) {
    const result = calculateScenario({ ...baseScenario, ...overrides });
    const presentation = getCapacityCoveragePresentation(result);
    assert.equal(presentation.headline, headline, name);
    if (result.intended_reach === 0) {
      assert.equal(presentation.coveragePercent, null, name);
      continue;
    }
    // The share itself is never rounded; only the headline text is.
    assert.equal(presentation.coveragePercent, (result.reached_participants / result.intended_reach) * 100, name);
    // Exact integer counts are stated beside the rounded share.
    const count = (value: number) => value.toLocaleString("en-US");
    assert.ok(presentation.ariaLabel.startsWith(`${count(result.reached_participants)} of ${count(result.intended_reach)} intended participants`), name);
    assert.ok(presentation.ariaLabel.endsWith(`capacity gap ${count(result.capacity_gap)}.`), name);
  }
  // Display only: no Brief, JSON, deck or AI composition reads the coverage headline.
  for (const path of ["../src/data/planningBriefComposition.ts", "../src/data/boardroomDeck.ts", "../src/data/aiHandoff.ts", "../src/pages/BriefPage.tsx"]) {
    assert.doesNotMatch(readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8"), /getCapacityCoveragePresentation/, path);
  }
  assert.match(visualSource, /rounded to a whole percent; served and gap are exact counts/);
});

test("PilotDecisionVisuals renders the capacity presentation instead of a hard-coded zero-demand percentage", () => {
  assert.match(visualSource, /capacityCoverage\.headline/);
  assert.match(visualSource, /capacityCoverage\.ariaLabel/);
  assert.match(visualSource, /capacityCoverage\.coveragePercent \?\? 0/);
  assert.match(visualSource, /capacityCoverage\.noDemandCopy/);
  assert.doesNotMatch(visualSource, /coverage\.toFixed\(0\)/);
});


test("recognition-window difference formatting hides floating-point artifacts", () => {
  assert.equal(formatRecognitionWindowDifference(6.2, 5.1), "1.1");
  assert.equal(formatRecognitionWindowDifference(12, 6), "6");
});

test("PilotDecisionVisuals uses the recognition-window display formatter", () => {
  assert.match(visualSource, /formatRecognitionWindowDifference/);
  assert.doesNotMatch(
    visualSource,
    /scenario\.baseline_window_months - scenario\.alternative_window_months/
  );
});

test("modeled expenditure covers served participants and excludes unmet participants", () => {
  const result = calculateScenario({...baseScenario, reach: 0.4});
  assert.equal(result.program_resource_requirement, 1200000);
  const basis = describeResourceBasis(result);
  assert.match(basis, /Covers the 3,000 participants served within capacity, not all 4,800 intended\./);
  assert.match(basis, /The 1,800 beyond capacity are excluded from this figure\./);
  assert.match(basis, /not an estimated impact or savings\.$/);
});

test("the expenditure description handles fully covered reach, zero demand and a single unmet participant", () => {
  const fullyCovered = describeResourceBasis(calculateScenario(baseScenario));
  assert.match(fullyCovered, /^Covers all 3,000 participants intended/);
  assert.doesNotMatch(fullyCovered, /beyond capacity/);
  assert.match(describeResourceBasis(calculateScenario({...baseScenario, reach: 0})), /only fixed program cost is counted/);
  assert.match(describeResourceBasis(calculateScenario({...baseScenario, capacity: 2999})), /The 1 beyond capacity is excluded from this figure\./);
});

test("the decision inspector states the window change through the shared formatter, never raw subtraction", () => {
  const inspector = readFileSync(fileURLToPath(new URL("../src/pages/pilot/DecisionInspector.tsx", import.meta.url)), "utf8");
  assert.match(inspector, /formatRecognitionWindowDifference\(baseline, planning\)} mo shorter/);
  assert.match(inspector, /formatRecognitionWindowDifference\(planning, baseline\)} mo longer/);
  assert.doesNotMatch(inspector, /−\{windowDelta\}/);
  // 12 → 8.3 months is 3.7, not 3.6999999999999993.
  assert.equal(formatRecognitionWindowDifference(12, 8.3), "3.7");
});

test("the window visual says when the planning horizon caps a window the arithmetic uses", () => {
  // Defaults: 12 → 6 months inside a 12-month horizon; nothing is capped.
  assert.equal(describeHorizonCap(baseScenario), null);
  // Baseline 12, planning 6, horizon 6: the bars differ but the exposure difference is 0.
  const capped = { ...baseScenario, horizon_months: 6 };
  assert.equal(calculateScenario(capped).difference_person_months, 0);
  assert.equal(describeHorizonCap(capped), "The 6-month planning horizon caps both windows, so the exposure difference uses 6 → 6 months.");
  // Horizon 10: the arithmetic uses 10 → 6, not 12 → 6.
  assert.match(describeHorizonCap({ ...baseScenario, horizon_months: 10 }) ?? "", /uses 10 → 6 months/);
  assert.match(visualSource, /\{horizonCap && <p className="micro-caption">\{horizonCap\}<\/p>\}/);
});
