import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { buildPlanningBrief, serializeBriefJson } from "@diagnostic-odyssey/brief-core";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";
import type { LocalContextRecord } from "@diagnostic-odyssey/contracts";
import { withStaleSelectedDataRequestWarning } from "../src/data/briefDataRequestWarnings.ts";
import { describeBriefDecisionState } from "../src/data/briefDecisionState.ts";
import { BRIEF_HEADLINES, PLANNING_BRIEF_HEADING } from "../src/data/briefExecutiveHeadlines.ts";
import { mergeBriefLocalContext } from "../src/data/briefLocalContext.ts";
import { createSensitivityDataRequest } from "../src/data/dataRequestTemplates.ts";
import { getEvidenceFreshness } from "../src/data/evidenceFreshness.ts";
import { deriveBriefContextWithSelectedLocalContext } from "../src/data/localContextSelection.ts";
import { composePlanningBrief, countStaleSelectedDataRequests, createSharedPlanningBriefComposer, type PlanningBriefSources } from "../src/data/planningBriefComposition.ts";
import { createPlanningScenarioDefaults } from "../src/data/planningScenarioDefaults.ts";
import { loadReviewedMepsArtifact } from "../src/data/reviewedArtifact.ts";
import { loadReviewedWvLocalContextArtifact } from "../src/data/reviewedLocalContext.ts";
import { getEvidenceParameterReadiness, getNationalBurdenReadiness } from "../src/data/workspaceReadiness.ts";

const readSource = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const GENERATED_AT = "2026-12-10T00:00:00.000Z";
const bundle = loadReviewedMepsArtifact();
const local = loadReviewedWvLocalContextArtifact();
const scenario = createPlanningScenarioDefaults();
const capacityRequest = createSensitivityDataRequest(scenario, "capacity");

/**
 * The Brief composition exactly as BriefPage.tsx wrote it inline before the extraction, including
 * the source timing the evidence-timing branch (#161) added to that inline composition.
 */
function inlineBriefBeforeExtraction(sources: PlanningBriefSources) {
  const { localContext, localContextStatus, selectedLocalContext, pilotLocalContext,
    scenario: input, scenarioResult, briefDataRequestIds, selectedDataRequests } = sources;
  const estimates = bundle.burden_domains.flatMap(domain => domain.measures);
  const briefLocalContext = mergeBriefLocalContext(selectedLocalContext, pilotLocalContext);
  const briefContext = deriveBriefContextWithSelectedLocalContext(
    bundle.context, localContextStatus, localContext, briefLocalContext
  );
  const staleSelectedDataRequestCount = Math.max(0, briefDataRequestIds.length - selectedDataRequests.length);
  const baseBrief = buildPlanningBrief({
    context: briefContext,
    estimates,
    localContext: briefLocalContext,
    scenario: input && scenarioResult ? { input, result: scenarioResult } : null,
    evidence: bundle.evidence,
    dataRequests: selectedDataRequests,
    generatedAt: GENERATED_AT,
    evidenceFreshness: getEvidenceFreshness(bundle, localContext, new Date(GENERATED_AT))
  });
  return withStaleSelectedDataRequestWarning(baseBrief, staleSelectedDataRequestCount);
}

function workspace(overrides: Partial<PlanningBriefSources> = {}): PlanningBriefSources {
  return {
    bundle,
    localContext: null,
    localContextStatus: "loading",
    selectedLocalContext: [],
    pilotLocalContext: null,
    scenario: null,
    scenarioResult: null,
    briefDataRequestIds: [],
    selectedDataRequests: [],
    generatedAt: GENERATED_AT,
    ...overrides
  };
}

const records: LocalContextRecord[] = local.indicators;
const FIXTURES: Record<string, PlanningBriefSources> = {
  "nothing applied, local context still loading": workspace(),
  "local context loaded but none selected": workspace({ localContext: local, localContextStatus: "loaded" }),
  "local context failed to load": workspace({ localContextStatus: "error" }),
  "defaults applied, all local records, one current request": workspace({
    localContext: local, localContextStatus: "loaded", selectedLocalContext: records,
    scenario, scenarioResult: calculateScenario(scenario),
    briefDataRequestIds: [capacityRequest.request_id], selectedDataRequests: [capacityRequest]
  }),
  "Strategy Lab record only, one stale request": workspace({
    localContext: local, localContextStatus: "loaded", pilotLocalContext: records[3]!,
    scenario, scenarioResult: calculateScenario(scenario),
    briefDataRequestIds: [capacityRequest.request_id, "session.sensitivity.reach"], selectedDataRequests: [capacityRequest]
  })
};

test("the shared Brief composition is byte-identical to the former inline BriefPage composition", () => {
  for (const [name, sources] of Object.entries(FIXTURES)) {
    assert.equal(serializeBriefJson(composePlanningBrief(sources)), serializeBriefJson(inlineBriefBeforeExtraction(sources)), name);
    assert.deepEqual(composePlanningBrief(sources), inlineBriefBeforeExtraction(sources), name);
  }
  // Timing travels only with sources the Brief carries: national MEPS always, local sources once selected.
  const families = (name: string) => new Set(composePlanningBrief(FIXTURES[name]!).evidence_freshness?.map(entry => entry.source_family));
  assert.deepEqual([...families("nothing applied, local context still loading")], ["meps"]);
  assert.deepEqual([...families("defaults applied, all local records, one current request")].sort(), ["acs", "hrsa_hpsa", "meps"]);
  assert.equal(countStaleSelectedDataRequests(["a", "b"], [capacityRequest]), 1);
  assert.equal(countStaleSelectedDataRequests([], [capacityRequest]), 0);
});

test("decision-state rows say exactly what the Brief printed inline before the extraction", () => {
  for (const [name, sources] of Object.entries(FIXTURES)) {
    const brief = composePlanningBrief(sources);
    const localContextAvailable = sources.localContextStatus === "loaded" && sources.localContext !== null;
    const selectedCount = sources.selectedDataRequests.length;
    const before = [
      ["Burden estimates", getNationalBurdenReadiness(brief.burden_findings.length).briefStatus],
      ["Scenario arithmetic", brief.scenario ? "Planning assumptions" : "No applied scenario"],
      ["Evidence parameter", getEvidenceParameterReadiness(bundle.evidence, brief.scenario?.input ?? null).status],
      ["Local context", brief.local_context.length > 0 ? `${brief.local_context.length} included` : localContextAvailable ? "Available, not selected" : "Not selected"],
      ["Data requests", selectedCount > 0 ? `${selectedCount} selected` : "None selected"]
    ];
    const rows = describeBriefDecisionState({
      brief, evidence: bundle.evidence, localContextAvailable, selectedDataRequestCount: selectedCount
    });
    assert.deepEqual(rows.map(row => [row.label, row.status]), before, name);
  }
});

test("the Brief page and its executive summary read the shared definitions", () => {
  const page = readSource("../src/pages/BriefPage.tsx");
  const summary = readSource("../src/components/BriefExecutiveSummary.tsx");
  assert.match(page, /usePlanningBrief\(\)/);
  assert.doesNotMatch(page, /buildPlanningBrief\(/);
  assert.match(page, /describeBriefDecisionState\(\{/);
  assert.ok(page.includes(`<h1>${PLANNING_BRIEF_HEADING}</h1>`));
  assert.doesNotMatch(summary, /const HEADLINES/);
  assert.match(summary, /selectVerifiedHeadlines\(national\)/);
  assert.equal(BRIEF_HEADLINES.length, 4);
  assert.deepEqual(BRIEF_HEADLINES.map(headline => headline.key), ["population", "spending", "paperwork", "distress"]);
});

test("views of unchanged workspace state share one Brief object and one generated instant", () => {
  let composed = 0;
  const compose = createSharedPlanningBriefComposer(sources => { composed += 1; return composePlanningBrief(sources); });
  // The workspace never passes a timestamp; the composer stamps the current time.
  const sources: PlanningBriefSources = { ...workspace() };
  delete sources.generatedAt;
  const onBriefPage = compose(sources);
  // The boardroom deck mounts later with the same context objects (a fresh object literal, same members).
  const inDeck = compose({ ...sources });
  assert.equal(inDeck, onBriefPage);
  assert.equal(inDeck.generated_at, onBriefPage.generated_at);
  assert.equal(composed, 1);
  // Any changed source composes a new Brief.
  const changedScenario = { ...scenario, capacity: scenario.capacity + 1 };
  const changed = compose({ ...sources, scenario: changedScenario, scenarioResult: calculateScenario(changedScenario) });
  assert.notEqual(changed, onBriefPage);
  assert.equal(composed, 2);
  // An explicit test timestamp is never served from the cache.
  compose({ ...sources, generatedAt: GENERATED_AT });
  assert.equal(composed, 3);
});
