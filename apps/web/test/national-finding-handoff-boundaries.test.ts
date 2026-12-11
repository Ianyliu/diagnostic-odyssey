import assert from "node:assert/strict";
import test from "node:test";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";
import { createAiHandoffText, createConciseAiHandoffText } from "../src/data/aiHandoff.ts";
import {
  AI_GOALS, AI_HANDOFF_END_REMINDER, AI_HANDOFF_TEMPLATE_VERSION, AI_SCIENTIFIC_GUARDRAILS
} from "../src/data/aiHandoffTemplates.ts";
import {
  NATIONAL_FINDING_NO_SCALING_SENTENCE,
  NATIONAL_FINDING_TEMPLATES,
  createNationalFindingDataRequest,
  formatNationalCitationFigure,
  getNationalFindingTemplate
} from "../src/data/nationalFindingRequests.ts";
import { composePlanningBrief } from "../src/data/planningBriefComposition.ts";
import { createPlanningScenarioDefaults } from "../src/data/planningScenarioDefaults.ts";
import { loadReviewedMepsArtifact } from "../src/data/reviewedArtifact.ts";

/**
 * Scientific boundaries of national-finding requests in the two AI handoffs (#145 item 5, PR #179).
 * The full prompt embeds the canonical JSON, so each request's citation, no-scaling sentence and
 * template caveats travel verbatim. The concise prompt deliberately omits the citation; it must then
 * carry no national figure for the cited finding in the request line and keep the shared guardrails.
 */
const bundle = loadReviewedMepsArtifact();
const ED = "meps24-emergency-room-visits-any";
const ED_CAVEAT = "Coded encounters undercount people with persistent symptoms and are not a local prevalence estimate.";
const GOALS_WITH_REQUESTS = ["comprehensive", "executive", "pilot_planning", "data_gaps"];

function briefWithAllNationalFindingRequests() {
  const scenario = createPlanningScenarioDefaults();
  const requests = NATIONAL_FINDING_TEMPLATES.map(template => {
    const request = createNationalFindingDataRequest(bundle, template.estimateId);
    assert.ok(request, template.estimateId);
    return request;
  });
  const brief = composePlanningBrief({
    bundle, localContext: null, localContextStatus: "loading", selectedLocalContext: [], pilotLocalContext: null,
    scenario, scenarioResult: calculateScenario(scenario),
    briefDataRequestIds: requests.map(request => request.request_id), selectedDataRequests: requests,
    generatedAt: "2026-12-11T00:00:00.000Z"
  });
  assert.equal(brief.data_requests.length, 3);
  return { brief, requests };
}

const estimate = (id: string) => bundle.burden_domains.flatMap(domain => domain.measures).find(item => item.estimate_id === id)!;

test("the ED template asks an operational feasibility question and claims neither effectiveness nor prevalence", () => {
  const template = getNationalFindingTemplate(ED);
  assert.ok(template);
  assert.match(template.decisionQuestion, /^Is the emergency department a practical place to recognize .*\?$/, "a feasibility question, not a finding");
  assert.match(template.targetQuestion, /^How many emergency-department encounters .*\?$/, "asks for counts");
  assert.ok(template.feasibilityPrivacyNotes.includes(ED_CAVEAT));
  const text = [template.decisionQuestion, template.targetQuestion, ...template.fieldsNeeded, template.likelySourceOwner,
    template.granularityTimeWindow, template.whyLocal, template.feasibilityPrivacyNotes].join("\n");
  // The only mention of prevalence is the negation in the caveat.
  assert.equal(text.match(/prevalen/gi)?.length, 1);
  assert.doesNotMatch(text, /\b(effective|effectiveness|efficacy|improves?|reduces?|benefits?|outcomes?|savings|proven|shows that)\b/i,
    "no claim that ED-based recognition works");
  // No template, ED or otherwise, carries an effectiveness claim.
  for (const other of NATIONAL_FINDING_TEMPLATES) {
    assert.doesNotMatch([other.decisionQuestion, other.targetQuestion, other.whyLocal].join(" "),
      /\b(effective|effectiveness|efficacy|proven)\b/i, other.estimateId);
  }
});

test("the full handoff carries each citation, the no-scaling sentence and the ED caveat under every goal", () => {
  const { brief, requests } = briefWithAllNationalFindingRequests();
  for (const goal of AI_GOALS) {
    const full = createAiHandoffText(brief, { goal });
    assert.equal(full.envelope.template_version, AI_HANDOFF_TEMPLATE_VERSION, goal);
    assert.ok(full.markdown.includes(AI_SCIENTIFIC_GUARDRAILS), `${goal}: guardrails`);
    assert.ok(full.markdown.includes(AI_HANDOFF_END_REMINDER), `${goal}: end reminder`);
    for (const request of requests) {
      assert.ok(full.markdown.includes(request.rationale), `${goal}: ${request.request_id} rationale verbatim`);
    }
    assert.equal(full.markdown.split(NATIONAL_FINDING_NO_SCALING_SENTENCE).length - 1, 3, `${goal}: one no-scaling sentence per request`);
    assert.ok(full.markdown.includes(ED_CAVEAT), `${goal}: ED caveat`);
  }
});

test("the concise handoff omits the citation but never states the cited national figure as a request, and keeps the guardrails", () => {
  const { brief, requests } = briefWithAllNationalFindingRequests();
  for (const goal of AI_GOALS) {
    const concise = createConciseAiHandoffText(brief, { goal });
    const text = concise.markdown;
    assert.equal(concise.envelope.template_version, AI_HANDOFF_TEMPLATE_VERSION, goal);
    assert.ok(text.includes(AI_SCIENTIFIC_GUARDRAILS), `${goal}: same guardrails as the full prompt`);
    assert.match(text, /Never rescale national estimates with HRSA\/ACS or other local indicators\./);
    assert.match(text, /Download and attach companion canonical Brief JSON/, `${goal}: points to the full record`);
    assert.ok(!text.includes("National context only"), `${goal}: the concise prompt does not restate citations`);
    const lines = text.split("\n");
    for (const request of requests) {
      const line = lines.find(candidate => candidate.includes(`"${request.request_id}"`));
      if (!GOALS_WITH_REQUESTS.includes(goal)) {
        assert.equal(line, undefined, `${goal} lists no requests`);
        continue;
      }
      assert.ok(line, `${goal}: ${request.request_id} listed`);
      const cited = estimate(request.request_id.replace("session.national-finding.", ""));
      assert.ok(!line.includes(formatNationalCitationFigure(cited)), `${goal}: no national value or interval in the request line`);
      assert.doesNotMatch(line, /prevalen|West Virginia|\$/, `${goal}: no prevalence, locality or currency claim in the request line`);
      assert.ok(line.includes(request.target_question), `${goal}: the question travels`);
    }
    if (goal === "executive") {
      // Requests sit under Unknown, after the Known national anchors and the Assumed scenario.
      const unknown = text.indexOf("**Unknown — data requests & evidence limit:**");
      assert.ok(unknown > text.indexOf("**Assumed — Strategy Lab pilot:**"));
      for (const request of requests) assert.ok(text.indexOf(`"${request.request_id}"`) > unknown);
    }
  }
});
