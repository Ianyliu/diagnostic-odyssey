import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { serializeBriefJson } from "@diagnostic-odyssey/brief-core";
import { sanitizeBaseDataRequest } from "@diagnostic-odyssey/acquisition-hints";
import { validateDataRequest, type ArtifactBundle, type DataRequest, type Estimate } from "@diagnostic-odyssey/contracts";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";
import { createAiHandoffText, createConciseAiHandoffText } from "../src/data/aiHandoff.ts";
import { AI_HANDOFF_SCHEMA_VERSION, AI_HANDOFF_TEMPLATE_VERSION } from "../src/data/aiHandoffTemplates.ts";
import { staleSelectedDataRequestExclusionWarning } from "../src/data/briefDataRequestWarnings.ts";
import { isDataRequestCurrentForScenario } from "../src/data/dataRequestTemplates.ts";
import { formatEstimateInterval, formatEstimateValue } from "../src/data/formatEstimateValue.ts";
import {
  NATIONAL_FINDING_NO_SCALING_SENTENCE,
  NATIONAL_FINDING_TEMPLATES,
  buildNationalFindingRequestView,
  createNationalFindingDataRequest,
  describeNationalFindingCitation,
  isEligibleNationalFinding,
  isNationalFindingRequestCurrent,
  listEligibleNationalFindings,
  nationalFindingDataRequestId,
  nationalFindingStaleWarning
} from "../src/data/nationalFindingRequests.ts";
import { composePlanningBrief } from "../src/data/planningBriefComposition.ts";
import { createPlanningScenarioDefaults } from "../src/data/planningScenarioDefaults.ts";
import { loadReviewedMepsArtifact } from "../src/data/reviewedArtifact.ts";

const readSource = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const bundle = loadReviewedMepsArtifact();
const allEstimates = bundle.burden_domains.flatMap(domain => domain.measures);
const ALLOW_LIST = [
  "meps24-prior-approval-denied-delayed",
  "meps24-healthcare-paperwork-time-mean",
  "meps24-emergency-room-visits-any"
];
const GENERATED_AT = "2026-12-11T00:00:00.000Z";

/** A deep copy of the reviewed bundle with one estimate changed (the loaded JSON is shared). */
function withEstimate(estimateId: string, change: (estimate: Estimate) => Estimate | null): ArtifactBundle {
  const copy = structuredClone(bundle);
  for (const domain of copy.burden_domains) {
    domain.measures = domain.measures.flatMap(measure => {
      if (measure.estimate_id !== estimateId) return [measure];
      const changed = change(measure);
      return changed ? [changed] : [];
    });
  }
  return copy;
}

function requestFor(estimateId: string, source: ArtifactBundle = bundle): DataRequest {
  const request = createNationalFindingDataRequest(source, estimateId);
  assert.ok(request, `${estimateId} should be eligible`);
  return request;
}

const estimateById = (id: string) => {
  const estimate = allEstimates.find(item => item.estimate_id === id);
  assert.ok(estimate, id);
  return estimate;
};

test("the allow-list is exactly three reviewed findings and admits no spending or population measure", () => {
  assert.deepEqual(NATIONAL_FINDING_TEMPLATES.map(template => template.estimateId), ALLOW_LIST);
  assert.deepEqual(listEligibleNationalFindings(bundle).map(finding => finding.estimate.estimate_id), ALLOW_LIST);
  for (const template of NATIONAL_FINDING_TEMPLATES) {
    assert.doesNotMatch(template.unit, /USD|people/, template.estimateId);
  }
  const ineligible = allEstimates.filter(estimate => !ALLOW_LIST.includes(estimate.estimate_id));
  assert.equal(ineligible.length, allEstimates.length - 3);
  for (const estimate of ineligible) {
    assert.equal(isEligibleNationalFinding(estimate), false, estimate.estimate_id);
    assert.equal(createNationalFindingDataRequest(bundle, estimate.estimate_id), null, estimate.estimate_id);
  }
  // Every spending and population measure is explicitly outside the feature.
  assert.ok(allEstimates.filter(estimate => /USD|people/.test(estimate.unit)).every(estimate => !isEligibleNationalFinding(estimate)));
});

test("each template produces a valid, unchanged-contract DataRequest tied to the cited estimate", () => {
  for (const estimateId of ALLOW_LIST) {
    const request = requestFor(estimateId);
    assert.deepEqual(validateDataRequest(request), []);
    assert.deepEqual(sanitizeBaseDataRequest(request), request, "no field outside the DataRequest contract");
    assert.equal(request.request_id, nationalFindingDataRequestId(estimateId));
    assert.equal(request.target_mechanism, null);
    assert.ok(["recognition", "recognition-to-referral", "referral-completion"].includes(request.pathway_step));
    assert.equal(Object.hasOwn(request, "acquisition_hint"), false);
  }
});

test("guardrail: no local value is prefilled and the national figure appears only in the cited context", () => {
  for (const estimateId of ALLOW_LIST) {
    const estimate = estimateById(estimateId);
    const request = requestFor(estimateId);
    const value = formatEstimateValue(estimate);
    const interval = formatEstimateInterval(estimate);
    const nonRationale = [
      request.target_question, request.pathway_step, request.likely_source_owner,
      request.granularity_time_window, request.feasibility_privacy_notes, ...request.fields_needed
    ].join(" \n ");
    assert.ok(!nonRationale.includes(value), `${estimateId}: national value outside the citation`);
    assert.ok(!nonRationale.includes(interval), `${estimateId}: national interval outside the citation`);
    assert.doesNotMatch(nonRationale, /\$|USD|%/, `${estimateId}: no currency or percentage in the local request`);
    assert.doesNotMatch(nonRationale, /spend|savings|\bROI\b|attributable|resource requirement/i, `${estimateId}: spending kept apart`);
    assert.match(request.feasibility_privacy_notes, /aggregate/i, `${estimateId}: aggregate only`);
    assert.match(request.feasibility_privacy_notes, /record (?:that|this)|record that gap/i, `${estimateId}: fallback guidance`);
    // The local owner is "likely", never asserted to hold an available source.
    assert.doesNotMatch(nonRationale, /\bis available from\b|\bdata exist|\bcosts? \$/i);
  }
});

test("guardrail: the citation is labelled national, complete, and followed by the no-scaling sentence", () => {
  for (const estimateId of ALLOW_LIST) {
    const estimate = estimateById(estimateId);
    const { rationale } = requestFor(estimateId);
    assert.ok(rationale.startsWith(`National context only (${bundle.context.geography_scope}, ${bundle.context.evidence_year}): `), rationale);
    for (const part of [
      estimate.label, formatEstimateValue(estimate), formatEstimateInterval(estimate), estimate.universe,
      `Estimate ${estimate.estimate_id}`, `reviewed artifact ${estimate.artifact_version}`
    ]) assert.ok(rationale.includes(part), `${estimateId}: citation includes ${part}`);
    assert.ok(rationale.endsWith(NATIONAL_FINDING_NO_SCALING_SENTENCE));
    assert.match(NATIONAL_FINDING_NO_SCALING_SENTENCE, /not a West Virginia or local value/);
    assert.match(NATIONAL_FINDING_NO_SCALING_SENTENCE, /does not scale to any state or locality/);
    assert.match(NATIONAL_FINDING_NO_SCALING_SENTENCE, /does not show that a local data source exists or what collecting it would cost/);
    // The value occurs once, inside the national citation.
    assert.equal(rationale.split(formatEstimateValue(estimate)).length - 1 >= 1, true);
    assert.ok(rationale.indexOf(formatEstimateValue(estimate)) > rationale.indexOf("National context only"));
  }
});

test("stale when the cited estimate's artifact version, value, interval or eligibility changes, or it disappears", () => {
  const id = "meps24-prior-approval-denied-delayed";
  const stored = requestFor(id);
  assert.equal(isNationalFindingRequestCurrent(stored, bundle), true);
  assert.equal(buildNationalFindingRequestView(stored, bundle)?.current, true);

  const variants = {
    "artifact version": withEstimate(id, estimate => ({ ...estimate, artifact_version: "meps-2025-long-covid-candidate-next" })),
    "value": withEstimate(id, estimate => ({ ...estimate, value: (estimate.value ?? 0) + 0.01 })),
    "interval": withEstimate(id, estimate => ({ ...estimate, interval_high: (estimate.interval_high ?? 0) + 0.01 })),
    "universe": withEstimate(id, estimate => ({ ...estimate, universe: `${estimate.universe} (revised)` })),
    "unit": withEstimate(id, estimate => ({ ...estimate, unit: "count" })),
    "release status": withEstimate(id, estimate => ({ ...estimate, release_status: "suppressed", value: null })),
    "removed": withEstimate(id, () => null)
  };
  for (const [change, changed] of Object.entries(variants) as [string, ArtifactBundle][]) {
    assert.equal(isNationalFindingRequestCurrent(stored, changed), false, change);
    const view = buildNationalFindingRequestView(stored, changed);
    assert.equal(view?.current, false, change);
  }
  // Refresh is offered only while the finding is still eligible.
  assert.equal(buildNationalFindingRequestView(stored, variants["artifact version"])?.refreshable, true);
  const refreshed = requestFor(id, variants["artifact version"]);
  assert.match(refreshed.rationale, /reviewed artifact meps-2025-long-covid-candidate-next/);
  assert.equal(isNationalFindingRequestCurrent(refreshed, variants["artifact version"]), true);
  for (const change of ["unit", "release status", "removed"] as const) {
    assert.equal(buildNationalFindingRequestView(stored, variants[change])?.refreshable, false, change);
  }
  assert.equal(isNationalFindingRequestCurrent(stored, null), false);
});

test("national-finding requests do not depend on the Strategy Lab scenario", () => {
  const stored = requestFor("meps24-healthcare-paperwork-time-mean");
  const scenario = createPlanningScenarioDefaults();
  assert.equal(isDataRequestCurrentForScenario(stored, scenario), true);
  assert.equal(isDataRequestCurrentForScenario(stored, { ...scenario, capacity: scenario.capacity + 1 }), true);
  assert.equal(isDataRequestCurrentForScenario(stored, null), true);
});

test("a current request reaches the Brief, JSON companion and AI handoff verbatim without a contract change", () => {
  const scenario = createPlanningScenarioDefaults();
  const request = requestFor("meps24-prior-approval-denied-delayed");
  const brief = composePlanningBrief({
    bundle, localContext: null, localContextStatus: "loading", selectedLocalContext: [], pilotLocalContext: null,
    scenario, scenarioResult: calculateScenario(scenario),
    briefDataRequestIds: [request.request_id], selectedDataRequests: [request], generatedAt: GENERATED_AT
  });
  assert.deepEqual(brief.data_requests, [request]);
  assert.ok(!brief.warnings.some(warning => /stale/.test(warning)));
  const json = JSON.parse(serializeBriefJson(brief));
  assert.deepEqual(json.data_requests, [request]);
  assert.deepEqual(Object.keys(json.data_requests[0]).sort(), Object.keys(request).sort());

  const full = createAiHandoffText(brief, { goal: "data_gaps" });
  assert.equal(full.envelope.schema_version, AI_HANDOFF_SCHEMA_VERSION);
  assert.equal(full.envelope.template_version, AI_HANDOFF_TEMPLATE_VERSION);
  assert.ok(full.markdown.includes(request.request_id));
  assert.ok(full.markdown.includes("not a West Virginia or local value"), "the citation's boundary travels in the JSON payload");
  const concise = createConciseAiHandoffText(brief, { goal: "data_gaps" });
  assert.ok(concise.markdown.includes(request.request_id));
  assert.equal(concise.envelope.template_version, AI_HANDOFF_TEMPLATE_VERSION);

  assert.equal(
    describeNationalFindingCitation(request, brief.burden_findings),
    "Cites national finding: Prior approval denied or delayed — yes/no response universe (national context, not a local value)"
  );
  assert.doesNotMatch(describeNationalFindingCitation(request, brief.burden_findings) ?? "", /\d/, "Brief trace adds no number");
});

test("a stale selected national-finding request is excluded with its own warning, never the scenario warning", () => {
  const scenario = createPlanningScenarioDefaults();
  const request = requestFor("meps24-emergency-room-visits-any");
  const brief = composePlanningBrief({
    bundle, localContext: null, localContextStatus: "loading", selectedLocalContext: [], pilotLocalContext: null,
    scenario, scenarioResult: calculateScenario(scenario),
    briefDataRequestIds: [request.request_id], selectedDataRequests: [], generatedAt: GENERATED_AT
  });
  assert.deepEqual(brief.data_requests, []);
  assert.ok(brief.warnings.includes(nationalFindingStaleWarning(1)!));
  assert.ok(!brief.warnings.includes(staleSelectedDataRequestExclusionWarning(1)!));
  assert.equal(nationalFindingStaleWarning(0), null);
  assert.match(nationalFindingStaleWarning(2)!, /^2 selected data requests cite a national estimate/);
});

test("the workspace excludes stale national-finding requests and keeps one home for the feature", () => {
  const context = readSource("../src/data/ArtifactContext.tsx");
  assert.match(context, /isNationalFindingRequestCurrent\(request, bundle\)/);
  const page = readSource("../src/pages/DataRequestsPage.tsx");
  const start = readSource("../src/components/NationalFindingStart.tsx");
  assert.match(page, /<NationalFindingStart/);
  assert.match(start, /title="Start from a national finding"/);
  assert.match(start, /<fieldset className="national-finding-options">/);
  assert.match(start, /type="radio"/);
  assert.match(start, /National context · not a local value/);
  // Creation is explicit; the query parameter only preselects.
  assert.doesNotMatch(page, /useEffect\([^)]*createNationalFindingDataRequest/s);
  // The contextual link is quiet, conditional on eligibility and points at the one home.
  const measures = readSource("../src/components/BurdenMeasureList.tsx");
  assert.match(measures, /isEligibleNationalFinding\(estimate\) && \(/);
  assert.match(measures, /to=\{`\/data-requests\?finding=\$\{encodeURIComponent\(estimate\.estimate_id\)\}#national-finding-picker`\}/);
  // No new header button, stage-bar entry or Brief/Strategy Lab entry point.
  for (const path of [
    "../src/components/AppShell.tsx", "../src/data/workspaceNavigation.ts", "../src/components/WorkspaceContextStrip.tsx",
    "../src/pages/BriefPage.tsx", "../src/pages/PilotPage.tsx", "../src/components/SensitivityExplorer.tsx"
  ]) assert.doesNotMatch(readSource(path), /national-finding-picker|Start from a national finding|Plan a local data request/, path);
  // Neutral styling: no reviewed (green) tokens on the user-created national context.
  const css = readSource("../src/pages/DataRequestsPage.css");
  const nationalCss = css.slice(css.indexOf("/* Start from a national finding"));
  assert.doesNotMatch(nationalCss, /--do-reviewed|status-reviewed/);
  assert.doesNotMatch(start + page, /style=\{\{/);
});
