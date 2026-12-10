import type { PlanningBrief } from "@diagnostic-odyssey/brief-core";
import { formatAppliedAssumption } from "../pages/briefAssumptions.ts";
import type { BriefDecisionStateRow } from "./briefDecisionState.ts";
import {
  BRIEF_HEADLINE_BOUNDARY,
  BRIEF_HEADLINE_WITHHELD,
  BRIEF_HEADLINES,
  PLANNING_BRIEF_HEADING,
  selectVerifiedHeadlines
} from "./briefExecutiveHeadlines.ts";
import { selectBriefLocalContextPreview } from "./briefLocalContextPreview.ts";
import { staleSelectedDataRequestExclusionWarning } from "./briefDataRequestWarnings.ts";
import { COVERAGE_EDITION_BADGE } from "./coverageCatalog.ts";
import { formatEstimateInterval, formatEstimateRange, formatEstimateValue } from "./formatEstimateValue.ts";
import { formatLocalContextValue } from "./formatLocalContextValue.ts";
import { formatPublishedLocalContextUncertainty } from "./localContextPresentation.ts";
import { formatMechanismLabel, formatPathwayStepLabel, getPathwayBoundaryPresentation } from "./pathwayBoundary.ts";
import { describeResourceBasis } from "./pilotDecisionPresentation.ts";
import { pilotInputFields } from "./pilotInputDraft.ts";
import type { PlanningInsightsModelV1 } from "./planningInsights.ts";
import { formatPlanningCurrency, formatPlanningNumber } from "./planningNumberFormatting.ts";
import { PLANNING_DEFAULTS_LABEL } from "./planningScenarioDefaults.ts";

/**
 * Boardroom mode: the Planning Brief as a sequence of slides for presenting to a room.
 *
 * The deck is a second view of the Brief, never a second document. Every string on a slide is
 * produced by the formatter or the sentence the Brief page already uses for the same field, and
 * the deck is never serialized, exported or sent anywhere. See docs/specs/boardroom-mode.md.
 */

export type SlideRole = "reviewed" | "context" | "assumption" | "result" | "gap" | "neutral";
export type EpistemicState = "known" | "assumed" | "unknown";

interface SlideBase {
  /** Stable across rebuilds, so it can sit in the URL: "assumptions", "assumptions-2". */
  readonly id: string;
  readonly title: string;
  readonly role: SlideRole;
  readonly state: EpistemicState | null;
  /** Continuation slides share a title and say "(2 of 3)". */
  readonly page: number;
  readonly pages: number;
}

export interface BoardroomPair { readonly term: string; readonly value: string }
export interface BoardroomListItem { readonly label: string; readonly value: string | null; readonly detail: string | null }
export interface BoardroomDecisionRow extends BriefDecisionStateRow { readonly state: EpistemicState }

export type BoardroomSlide =
  | (SlideBase & { readonly kind: "title"; readonly subtitle: string; readonly pairs: readonly BoardroomPair[] })
  | (SlideBase & { readonly kind: "decision-state"; readonly rows: readonly BoardroomDecisionRow[]; readonly note: string | null })
  | (SlideBase & {
      readonly kind: "figure";
      readonly estimateId: string;
      readonly value: string;
      /** The interval line the Brief prints, such as "95% CI 1.2M–1.6M"; null only when none is published. */
      readonly interval: string | null;
      /** The bare range, led with when the uncertainty lens is on. */
      readonly range: string | null;
      /** The interpretation sentence the Brief attaches to this figure. */
      readonly boundary: string;
      readonly note: string;
      readonly sourceLabel: string;
    })
  | (SlideBase & { readonly kind: "list"; readonly items: readonly BoardroomListItem[]; readonly note: string | null })
  | (SlideBase & { readonly kind: "pairs"; readonly pairs: readonly BoardroomPair[]; readonly note: string | null })
  | (SlideBase & {
      readonly kind: "empty";
      readonly message: string;
      readonly detail: string | null;
      readonly action: { readonly label: string; readonly to: string } | null;
    });

/** Presentation only: neither a wire contract nor scientific authority, and never serialized. */
export interface BoardroomDeck {
  readonly version: "boardroom.v1";
  readonly edition: string;
  readonly artifactVersion: string;
  readonly generatedAt: string;
  readonly scenarioLabel: string | null;
  readonly slides: readonly BoardroomSlide[];
}

export interface BoardroomDeckInput {
  brief: PlanningBrief;
  /** From buildVerifiedNationalBriefSection: the same identity gate the Brief uses. */
  national: PlanningInsightsModelV1["national"];
  /** From describeBriefDecisionState: the rows the Brief prints. */
  decisionState: readonly BriefDecisionStateRow[];
  /** Workspace label for the applied scenario (preset or saved-scenario name); null when none is applied. */
  scenarioLabel: string | null;
  localContextAvailable: boolean;
  dataRequestsAvailable: boolean;
  staleRequestCount: number;
}

export const BOARDROOM_ITEMS_PER_SLIDE = 6;

const ROLE_LABELS: Record<SlideRole, string> = {
  reviewed: "Reviewed evidence",
  context: "Reviewed local context",
  assumption: "Planning assumption",
  result: "Scenario arithmetic",
  gap: "Evidence gap",
  neutral: "Planning Brief"
};
const STATE_LABELS: Record<EpistemicState, string> = { known: "Known", assumed: "Assumed", unknown: "Unknown" };

/** The words above every slide title, so the role is never carried by colour alone. */
export function describeSlideEyebrow(slide: Pick<BoardroomSlide, "role" | "state">): string {
  return slide.state ? `${STATE_LABELS[slide.state]} · ${ROLE_LABELS[slide.role]}` : ROLE_LABELS[slide.role];
}

export function describeEpistemicState(state: EpistemicState): string {
  return STATE_LABELS[state];
}

/**
 * Split items into as few pages as fit `max` each, balanced so a continuation slide is never a
 * lone leftover (7 items become 4 + 3, not 6 + 1). An empty list is one empty page.
 */
export function paginate<T>(items: readonly T[], max = BOARDROOM_ITEMS_PER_SLIDE): T[][] {
  if (!Number.isInteger(max) || max < 1) throw new RangeError("max must be a positive integer");
  if (items.length === 0) return [[]];
  const pages = Math.ceil(items.length / max);
  const size = Math.ceil(items.length / pages);
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += size) result.push(items.slice(start, start + size));
  return result;
}

const resultNumber = new Intl.NumberFormat("en-US");

const DECISION_ROW_STATES: Record<string, EpistemicState> = {
  "Burden estimates": "known",
  "Local context": "known",
  "Scenario arithmetic": "assumed",
  "Evidence parameter": "unknown",
  "Data requests": "unknown"
};

function paged<T, S extends BoardroomSlide>(
  base: string,
  items: readonly T[],
  make: (pageItems: T[], page: { id: string; page: number; pages: number }) => S
): S[] {
  const pages = paginate(items);
  return pages.map((pageItems, index) =>
    make(pageItems, { id: index === 0 ? base : `${base}-${index + 1}`, page: index + 1, pages: pages.length }));
}

function uniqueInOrder(values: readonly string[]): string[] {
  return [...new Set(values)];
}

export function buildBoardroomDeck(input: BoardroomDeckInput): BoardroomDeck {
  const { brief, national, decisionState, scenarioLabel } = input;
  const slides: BoardroomSlide[] = [];
  const single = { page: 1, pages: 1 } as const;

  // 1. Title
  slides.push({
    id: "title", kind: "title", title: PLANNING_BRIEF_HEADING, role: "neutral", state: null, ...single,
    subtitle: "Reviewed national evidence, selected local context, and explicit pilot assumptions, with interpretation boundaries and data needs intact.",
    pairs: [
      { term: "Edition", value: COVERAGE_EDITION_BADGE },
      { term: "National reviewed artifact", value: brief.artifact_version },
      ...(brief.context.local_context_id ? [{ term: "Reviewed local-context artifact", value: brief.context.local_context_id }] : []),
      { term: "Generated", value: brief.generated_at },
      { term: "Applied scenario", value: brief.scenario ? scenarioLabel ?? "Applied in Strategy Lab" : "No scenario applied" }
    ]
  });

  // 2. Decision state
  const headlines = selectVerifiedHeadlines(national);
  slides.push({
    id: "decision-state", kind: "decision-state", title: "Decision state", role: "neutral", state: null, ...single,
    rows: decisionState.map(row => ({ ...row, state: DECISION_ROW_STATES[row.label] ?? "unknown" })),
    note: headlines.length === BRIEF_HEADLINES.length ? null : BRIEF_HEADLINE_WITHHELD
  });

  // 3–6. One verified national headline per slide; a withheld headline is counted on slide 2.
  for (const { key, title, meaning, finding } of headlines) {
    const { estimate } = finding;
    const hasInterval = estimate.interval_low !== null && estimate.interval_high !== null;
    slides.push({
      id: `headline-${key}`, kind: "figure", title, role: "reviewed", state: "known", ...single,
      estimateId: estimate.estimate_id,
      value: formatEstimateValue(estimate),
      interval: hasInterval ? formatEstimateInterval(estimate) : null,
      range: formatEstimateRange(estimate),
      boundary: meaning,
      note: BRIEF_HEADLINE_BOUNDARY,
      sourceLabel: `MEPS 2024 · ${estimate.estimate_id} · ${finding.source.source_ref}`
    });
  }

  // 7. Interpretation boundaries: every warning, in order.
  slides.push(...paged("boundaries", brief.warnings, (warnings, page) => ({
    ...page, kind: "list" as const, title: "Interpretation boundaries", role: "neutral" as const, state: null,
    items: warnings.map(warning => ({ label: warning, value: null, detail: null })),
    note: null
  })));

  // 8–9. Planning assumptions and scenario outputs
  if (brief.scenario) {
    const { input: scenario, result } = brief.scenario;
    const boundary = getPathwayBoundaryPresentation(scenario);
    const assumptions: BoardroomPair[] = [
      ...pilotInputFields.map(field => ({ term: field.label, value: formatAppliedAssumption(scenario, field) })),
      { term: "Target step", value: boundary.pathwayStepLabel },
      { term: "Mechanism", value: boundary.mechanismLabel }
    ];
    slides.push(...paged("assumptions", assumptions, (pairs, page) => ({
      ...page, kind: "pairs" as const, title: "Strategy Lab planning assumptions", role: "assumption" as const, state: "assumed" as const,
      pairs,
      note: `${PLANNING_DEFAULTS_LABEL}. These inputs are planning assumptions, not observed evidence. ${boundary.assumptionBoundaryStatement}`
    })));
    slides.push({
      id: "scenario-outputs", kind: "pairs", title: "Scenario outputs", role: "result", state: "assumed", ...single,
      pairs: [
        { term: "Participants within capacity", value: formatPlanningNumber(result.reached_participants, resultNumber) },
        { term: "Person-month planning exposure difference", value: `${formatPlanningNumber(result.difference_person_months, resultNumber)} pm` },
        { term: "Program-resource requirement", value: formatPlanningCurrency(result.program_resource_requirement) }
      ],
      note: `Deterministic planning quantities from the applied assumptions; not a forecast or savings, and not observed evidence. Resource requirement basis: ${describeResourceBasis(result)}`
    });
  } else {
    slides.push({
      id: "assumptions", kind: "empty", title: "Strategy Lab planning assumptions", role: "assumption", state: "assumed", ...single,
      message: "No scenario applied.",
      detail: "Scenario outputs appear here once a scenario is applied in Strategy Lab. Defaults are planning assumptions, not observed evidence.",
      action: { label: "Open Strategy Lab", to: "/pilot" }
    });
  }

  // 10. Local context: the Brief's synopsis of the included records.
  const included = brief.local_context;
  if (included.length > 0) {
    const preview = selectBriefLocalContextPreview(included);
    const recordWord = included.length === 1 ? "record" : "records";
    slides.push({
      id: "local-context", kind: "list", title: "Local implementation context", role: "context", state: "known", ...single,
      items: preview.map(record => ({
        label: record.label,
        value: formatLocalContextValue(record),
        detail: `${record.geography_name} · ${record.source_agency} · ${record.source_release_vintage} · Published uncertainty: ${formatPublishedLocalContextUncertainty(record)}`
      })),
      note: `${included.length} reviewed context ${recordWord} included in this Brief. These statewide West Virginia indicators inform implementation planning; they do not estimate state Long COVID prevalence, modify national burden, or prove savings.` +
        (included.length > preview.length
          ? ` Showing ${preview.length} source-traceable examples from the included selection, not a ranking, aggregate, or statewide severity score; the JSON companion contains all ${included.length}.`
          : "")
    });
  } else {
    slides.push({
      id: "local-context", kind: "empty", title: "Local implementation context", role: "context", state: "known", ...single,
      message: input.localContextAvailable
        ? "No local context has been selected for this brief or used in Strategy Lab; reviewed West Virginia state context is available."
        : "No local context has been selected for this brief.",
      detail: "National MEPS burden remains unchanged; no local prevalence or state-specific Long COVID burden is inferred.",
      action: input.localContextAvailable ? { label: "Select in Local context", to: "/local-context" } : null
    });
  }

  // 11. Intervention-effect evidence: the unknown the audience most needs to see.
  if (brief.evidence.length > 0) {
    slides.push(...paged("evidence", brief.evidence, (records, page) => ({
      ...page, kind: "list" as const, title: "Intervention-effect evidence", role: "gap" as const, state: "unknown" as const,
      items: records.map(record => ({ label: record.allowed_use, value: null, detail: record.source })),
      note: null
    })));
  } else {
    slides.push({
      id: "evidence", kind: "empty", title: "Intervention-effect evidence", role: "gap", state: "unknown", ...single,
      message: "No reviewed intervention-effect parameter is loaded.",
      detail: "Causal benefit, savings, ROI, and preventable-cost claims remain unavailable.",
      action: null
    });
  }

  // 12. What to collect next
  const staleWarning = staleSelectedDataRequestExclusionWarning(input.staleRequestCount) ?? null;
  if (brief.data_requests.length > 0) {
    slides.push(...paged("data-requests", brief.data_requests, (requests, page) => ({
      ...page, kind: "list" as const, title: "What to collect next", role: "gap" as const, state: "unknown" as const,
      items: requests.map(request => ({
        label: request.target_question,
        value: null,
        detail: `${request.fields_needed.join(", ")} · Pathway: ${formatPathwayStepLabel(request.pathway_step)}` +
          (request.target_mechanism ? ` · Mechanism: ${formatMechanismLabel(request.target_mechanism)}` : "")
      })),
      note: staleWarning
    })));
  } else {
    slides.push({
      id: "data-requests", kind: "empty", title: "What to collect next", role: "gap", state: "unknown", ...single,
      message: input.dataRequestsAvailable
        ? "Data requests are available, but none has been selected for this brief."
        : "No data request has been created or loaded.",
      detail: staleWarning ?? "Data requests are planning artifacts, not observed evidence.",
      action: { label: "Review data requests", to: "/data-requests" }
    });
  }

  // 13. Sources and provenance
  const sourcePairs: BoardroomPair[] = [
    { term: "Edition", value: COVERAGE_EDITION_BADGE },
    { term: "National reviewed artifact", value: brief.artifact_version },
    ...(brief.context.local_context_id ? [{ term: "Reviewed local-context artifact", value: brief.context.local_context_id }] : []),
    { term: "Generated", value: brief.generated_at },
    ...uniqueInOrder(brief.burden_findings.map(finding => finding.source_ref)).map(ref => ({ term: "National source", value: ref })),
    ...uniqueInOrder(included.map(record => `${record.source_agency} · ${record.source_release_vintage}`)).map(value => ({ term: "Local source", value })),
    ...uniqueInOrder(brief.evidence.map(record => record.source)).map(value => ({ term: "Evidence source", value }))
  ];
  slides.push(...paged("sources", sourcePairs, (pairs, page) => ({
    ...page, kind: "pairs" as const, title: "Sources and provenance", role: "neutral" as const, state: null,
    pairs,
    note: "This deck is a view of the Planning Brief, not a separate document. The Brief's Print / save PDF and JSON companion are the record of what was presented."
  })));

  return {
    version: "boardroom.v1",
    edition: COVERAGE_EDITION_BADGE,
    artifactVersion: brief.artifact_version,
    generatedAt: brief.generated_at,
    scenarioLabel: brief.scenario ? scenarioLabel : null,
    slides
  };
}

/** Index of the slide with this id, else of the first slide of the same section, else 0. */
export function findSlideIndex(deck: BoardroomDeck, id: string): number {
  const exact = deck.slides.findIndex(slide => slide.id === id);
  if (exact !== -1) return exact;
  const section = id.replace(/-\d+$/, "");
  const first = deck.slides.findIndex(slide => slide.id === section);
  return first === -1 ? 0 : first;
}
