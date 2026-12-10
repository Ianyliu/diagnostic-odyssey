import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { serializeBriefJson, type PlanningBrief } from "@diagnostic-odyssey/brief-core";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";
import { formatAppliedAssumption } from "../src/pages/briefAssumptions.ts";
import {
  buildBoardroomDeck,
  describeSlideEyebrow,
  findSlideIndex,
  paginate,
  type BoardroomDeck,
  type BoardroomDeckInput
} from "../src/data/boardroomDeck.ts";
import { staleSelectedDataRequestExclusionWarning } from "../src/data/briefDataRequestWarnings.ts";
import { describeBriefDecisionState } from "../src/data/briefDecisionState.ts";
import { BRIEF_HEADLINE_BOUNDARY, BRIEF_HEADLINES, PLANNING_BRIEF_HEADING } from "../src/data/briefExecutiveHeadlines.ts";
import { selectBriefLocalContextPreview } from "../src/data/briefLocalContextPreview.ts";
import { COVERAGE_EDITION_BADGE } from "../src/data/coverageCatalog.ts";
import { createSensitivityDataRequest } from "../src/data/dataRequestTemplates.ts";
import { formatEstimateInterval, formatEstimateValue } from "../src/data/formatEstimateValue.ts";
import { formatLocalContextValue } from "../src/data/formatLocalContextValue.ts";
import { formatPublishedLocalContextUncertainty } from "../src/data/localContextPresentation.ts";
import { getPathwayBoundaryPresentation } from "../src/data/pathwayBoundary.ts";
import { describeResourceBasis } from "../src/data/pilotDecisionPresentation.ts";
import { pilotInputFields } from "../src/data/pilotInputDraft.ts";
import { composePlanningBrief, type PlanningBriefSources } from "../src/data/planningBriefComposition.ts";
import { buildVerifiedNationalBriefSection } from "../src/data/planningInsights.ts";
import { formatPlanningCurrency, formatPlanningNumber } from "../src/data/planningNumberFormatting.ts";
import { createPlanningScenarioDefaults, PLANNING_DEFAULTS_LABEL } from "../src/data/planningScenarioDefaults.ts";
import { describeScenario } from "../src/data/scenarioPresentation.ts";
import { loadReviewedMepsArtifact } from "../src/data/reviewedArtifact.ts";
import { loadReviewedWvLocalContextArtifact } from "../src/data/reviewedLocalContext.ts";

const readSource = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const bundle = loadReviewedMepsArtifact();
const local = loadReviewedWvLocalContextArtifact();
const scenario = createPlanningScenarioDefaults();
const requests = [createSensitivityDataRequest(scenario, "capacity"), createSensitivityDataRequest(scenario, "reach")];

function workspace(overrides: Partial<PlanningBriefSources> = {}): PlanningBriefSources {
  return {
    bundle, localContext: local, localContextStatus: "loaded", selectedLocalContext: [], pilotLocalContext: null,
    scenario: null, scenarioResult: null, briefDataRequestIds: [], selectedDataRequests: [],
    generatedAt: "2026-12-10T00:00:00.000Z", ...overrides
  };
}

function deckInput(sources: PlanningBriefSources, brief = composePlanningBrief(sources)): BoardroomDeckInput {
  return {
    brief,
    national: buildVerifiedNationalBriefSection(brief, bundle),
    decisionState: describeBriefDecisionState({
      brief, evidence: bundle.evidence, localContextAvailable: sources.localContext !== null,
      selectedDataRequestCount: sources.selectedDataRequests.length
    }),
    scenarioLabel: brief.scenario ? describeScenario(brief.scenario.input).label : null,
    localContextAvailable: sources.localContext !== null,
    dataRequestsAvailable: sources.briefDataRequestIds.length > 0,
    staleRequestCount: Math.max(0, sources.briefDataRequestIds.length - sources.selectedDataRequests.length)
  };
}

const EMPTY = workspace();
const FULL = workspace({
  selectedLocalContext: local.indicators, scenario, scenarioResult: calculateScenario(scenario),
  briefDataRequestIds: requests.map(request => request.request_id), selectedDataRequests: requests
});
const STALE = workspace({
  pilotLocalContext: local.indicators[2]!, scenario, scenarioResult: calculateScenario(scenario),
  briefDataRequestIds: [requests[0]!.request_id, "session.sensitivity.stale"], selectedDataRequests: [requests[0]!]
});
const FIXTURES = { EMPTY, FULL, STALE };

/** Every string value in the deck except slide ids, which are structural. */
function deckStrings(deck: BoardroomDeck): string[] {
  const out: string[] = [];
  const walk = (value: unknown, key: string) => {
    if (typeof value === "string") { if (key !== "id") out.push(value); return; }
    if (Array.isArray(value)) { value.forEach(item => walk(item, key)); return; }
    if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, k);
  };
  walk(deck, "");
  return out;
}

/** What the Brief page renders for the same Brief, using the formatters and sentences it uses. */
function briefRendering(input: BoardroomDeckInput): string {
  const { brief } = input;
  const parts: string[] = [
    serializeBriefJson(brief), COVERAGE_EDITION_BADGE, PLANNING_BRIEF_HEADING, PLANNING_DEFAULTS_LABEL,
    BRIEF_HEADLINE_BOUNDARY, ...BRIEF_HEADLINES.map(headline => headline.meaning),
    // The executive summary prints this provenance prefix beside each headline.
    "MEPS 2024",
    ...input.decisionState.map(row => row.status),
    ...brief.burden_findings.flatMap(finding => [formatEstimateValue(finding), formatEstimateInterval(finding)]),
    ...brief.local_context.flatMap(record => [formatLocalContextValue(record), formatPublishedLocalContextUncertainty(record)]),
    String(brief.local_context.length), String(selectBriefLocalContextPreview(brief.local_context).length),
    staleSelectedDataRequestExclusionWarning(input.staleRequestCount) ?? "",
    input.scenarioLabel ?? ""
  ];
  if (brief.scenario) {
    const { input: applied, result } = brief.scenario;
    const resultNumber = new Intl.NumberFormat("en-US");
    parts.push(
      ...pilotInputFields.map(field => formatAppliedAssumption(applied, field)),
      getPathwayBoundaryPresentation(applied).assumptionBoundaryStatement,
      formatPlanningNumber(result.reached_participants, resultNumber),
      formatPlanningNumber(result.difference_person_months, resultNumber),
      formatPlanningCurrency(result.program_resource_requirement),
      describeResourceBasis(result)
    );
  }
  return parts.join("\n");
}

test("I1: no new numbers — every number on a slide is one the Brief already renders", () => {
  for (const [name, sources] of Object.entries(FIXTURES)) {
    const input = deckInput(sources);
    const corpus = briefRendering(input);
    for (const text of deckStrings(buildBoardroomDeck(input))) {
      for (const token of text.match(/\d(?:[\d,.]*\d)?/g) ?? []) {
        assert.ok(corpus.includes(token), `${name}: "${token}" in "${text}" is not in the Brief`);
      }
    }
  }
});

test("I2 and I3: every figure carries its boundary sentence and its published interval", () => {
  const input = deckInput(FULL);
  const figures = buildBoardroomDeck(input).slides.filter(slide => slide.kind === "figure");
  assert.equal(figures.length, 4);
  for (const slide of figures) {
    const headline = BRIEF_HEADLINES.find(item => `headline-${item.key}` === slide.id)!;
    assert.equal(slide.boundary, headline.meaning);
    assert.equal(slide.note, BRIEF_HEADLINE_BOUNDARY);
    const estimate = input.brief.burden_findings.find(finding => finding.estimate_id === slide.estimateId)!;
    assert.equal(slide.value, formatEstimateValue(estimate));
    if (estimate.interval_low !== null && estimate.interval_high !== null) {
      assert.equal(slide.interval, formatEstimateInterval(estimate));
      assert.ok(slide.range && slide.interval.endsWith(slide.range));
    } else {
      assert.equal(slide.interval, null);
    }
  }
  // The spending figure states that it is not attributable spending, on its own slide.
  assert.match(figures.find(slide => slide.id === "headline-spending")!.boundary, /not spending attributable to Long COVID/);
});

test("I4: a missing scenario, local context or data request is an explicit empty slide", () => {
  const deck = buildBoardroomDeck(deckInput(EMPTY));
  const byId = new Map(deck.slides.map(slide => [slide.id, slide]));
  for (const id of ["assumptions", "local-context", "evidence", "data-requests"]) {
    assert.equal(byId.get(id)?.kind, "empty", id);
  }
  assert.equal(byId.has("scenario-outputs"), false);
  const assumptions = byId.get("assumptions");
  assert.ok(assumptions?.kind === "empty");
  assert.equal(assumptions.message, "No scenario applied.");
  assert.deepEqual(assumptions.action, { label: "Open Strategy Lab", to: "/pilot" });
  const title = deck.slides[0]!;
  assert.ok(title.kind === "title" && title.pairs.some(pair => pair.value === "No scenario applied"));
  assert.equal(deck.scenarioLabel, null);
});

test("I6: the boundaries slides list every Brief warning, in order", () => {
  for (const sources of Object.values(FIXTURES)) {
    const input = deckInput(sources);
    const listed = buildBoardroomDeck(input).slides
      .filter(slide => slide.id === "boundaries" || slide.id.startsWith("boundaries-"))
      .flatMap(slide => (slide.kind === "list" ? slide.items.map(item => item.label) : []));
    assert.deepEqual(listed, input.brief.warnings);
  }
  // A long warning list continues on further slides rather than shrinking.
  const input = deckInput(FULL);
  const many: PlanningBrief = { ...input.brief, warnings: Array.from({ length: 13 }, (_, index) => `Warning ${String.fromCharCode(65 + index)}`) };
  const slides = buildBoardroomDeck({ ...input, brief: many }).slides.filter(slide => slide.title === "Interpretation boundaries");
  assert.deepEqual(slides.map(slide => [slide.id, slide.page, slide.pages]), [["boundaries", 1, 3], ["boundaries-2", 2, 3], ["boundaries-3", 3, 3]]);
  assert.deepEqual(slides.flatMap(slide => (slide.kind === "list" ? slide.items.map(item => item.label) : [])), many.warnings);
});

test("I5: boardroom modules import nothing exploratory, candidate or AI-generated, and never persist the deck", () => {
  const deck = readSource("../src/data/boardroomDeck.ts");
  assert.doesNotMatch(deck, /metaAnalysis|spatialAssociation|countyCandidate|forestPlot|SynthesisPage|CountyMapPage|concept\/|aiHandoff|buildPlanningInsights|FutureAI/);
  assert.doesNotMatch(deck, /localStorage|sessionStorage|JSON\.stringify|serializeBriefJson|fetch\(/);
  assert.match(deck, /import type \{ PlanningInsightsModelV1 \} from "\.\/planningInsights\.ts"/);
});

test("the deck follows the Brief's reading order with stable, unique ids", () => {
  const deck = buildBoardroomDeck(deckInput(FULL));
  const ids = deck.slides.map(slide => slide.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids, [
    "title", "decision-state",
    "headline-population", "headline-spending", "headline-paperwork", "headline-distress",
    "boundaries", "assumptions", "assumptions-2", "scenario-outputs",
    "local-context", "evidence", "data-requests", "sources", "sources-2"
  ]);
  assert.equal(deck.version, "boardroom.v1");
  assert.equal(deck.scenarioLabel, describeScenario(scenario).label);
  assert.deepEqual(buildBoardroomDeck(deckInput(FULL)), deck, "same Brief, same deck");
  for (const slide of deck.slides) {
    assert.ok(describeSlideEyebrow(slide).length > 0);
    assert.ok(slide.page >= 1 && slide.page <= slide.pages);
  }
  assert.equal(describeSlideEyebrow(deck.slides[2]!), "Known · Reviewed evidence");
  const decision = deck.slides[1]!;
  assert.ok(decision.kind === "decision-state");
  assert.deepEqual(decision.rows.map(row => row.state), ["known", "assumed", "unknown", "known", "unknown"]);
  assert.equal(decision.note, null);
});

test("planning assumptions show exactly the eight applied assumptions the Brief shows, formatted identically", () => {
  const input = deckInput(FULL);
  const pairs = buildBoardroomDeck(input).slides
    .filter(slide => slide.title === "Strategy Lab planning assumptions")
    .flatMap(slide => (slide.kind === "pairs" ? slide.pairs : []));
  assert.deepEqual(
    pairs.slice(0, pilotInputFields.length),
    pilotInputFields.map(field => ({ term: field.label, value: formatAppliedAssumption(scenario, field) }))
  );
  assert.deepEqual(pairs.slice(pilotInputFields.length).map(pair => pair.term), ["Target step", "Mechanism"]);
  const outputs = buildBoardroomDeck(input).slides.find(slide => slide.id === "scenario-outputs");
  assert.ok(outputs?.kind === "pairs");
  assert.match(outputs.note ?? "", /not a forecast or savings/);
});

test("a withheld headline is left out and said so, never imputed", () => {
  const input = deckInput(FULL);
  const national = { ...input.national, context: { ...input.national.context, population: null } };
  const deck = buildBoardroomDeck({ ...input, national });
  assert.equal(deck.slides.some(slide => slide.id === "headline-population"), false);
  assert.equal(deck.slides.filter(slide => slide.kind === "figure").length, 3);
  const decision = deck.slides[1]!;
  assert.ok(decision.kind === "decision-state");
  assert.match(decision.note ?? "", /withheld, not imputed/);
});

test("stale requests are disclosed on the requests slide and local records come from the Brief synopsis", () => {
  const input = deckInput(STALE);
  const deck = buildBoardroomDeck(input);
  const requestSlide = deck.slides.find(slide => slide.id === "data-requests");
  assert.ok(requestSlide?.kind === "list");
  assert.equal(requestSlide.note, staleSelectedDataRequestExclusionWarning(1));
  const localSlide = deck.slides.find(slide => slide.id === "local-context");
  assert.ok(localSlide?.kind === "list");
  assert.deepEqual(localSlide.items.map(item => item.label), selectBriefLocalContextPreview(input.brief.local_context).map(record => record.label));
});

test("pagination balances continuation slides and the URL id falls back to the section", () => {
  assert.deepEqual(paginate([]), [[]]);
  assert.deepEqual(paginate([1, 2, 3, 4, 5, 6]).map(page => page.length), [6]);
  assert.deepEqual(paginate([1, 2, 3, 4, 5, 6, 7]).map(page => page.length), [4, 3]);
  assert.deepEqual(paginate(Array.from({ length: 13 }, (_, i) => i)).map(page => page.length), [5, 5, 3]);
  assert.throws(() => paginate([1], 0), RangeError);
  const empty = buildBoardroomDeck(deckInput(EMPTY));
  assert.equal(findSlideIndex(empty, "assumptions-2"), empty.slides.findIndex(slide => slide.id === "assumptions"));
  assert.equal(findSlideIndex(empty, "scenario-outputs"), 0);
  assert.equal(findSlideIndex(empty, "sources"), empty.slides.length - 1);
});
