import { canExportEstimate, type DataRequest, type Estimate, type LocalContextRecord, type Scenario } from "@diagnostic-odyssey/contracts";
import { formatAppliedAssumption } from "../pages/briefAssumptions.ts";
import { formatEstimateValue } from "./formatEstimateValue.ts";
import { formatLocalContextValue } from "./formatLocalContextValue.ts";
import { sensitivityFieldFromDataRequestId } from "./dataRequestTemplates.ts";
import { isSelectableLocalContextRecord } from "./localContextSelection.ts";
import { getNationalFindingTemplate, nationalFindingEstimateIdFromDataRequestId } from "./nationalFindingRequests.ts";
import { getPathwayBoundaryPresentation } from "./pathwayBoundary.ts";
import { pilotInputFields } from "./pilotInputDraft.ts";

/**
 * "Flag a mismatch" (#22; docs/specs/flag-a-mismatch.md). A flag says that a figure or an assumption
 * does not match what someone sees in practice. It is a request for attention, never evidence: this
 * module only reads evidence and scenarios, and nothing here is imported by the Brief, the exports of
 * the Brief, the AI handoff or the scenario engine.
 */
export type FlagTargetKind = "national-estimate" | "local-indicator" | "pilot-assumption" | "pilot-pathway" | "missing-evidence";

export interface FlagTarget {
  readonly kind: FlagTargetKind;
  readonly id: string;
  readonly label: string;
  /** What the workspace showed when it was flagged; null when there was nothing to show. */
  readonly shown: string | null;
  readonly source: string;
  readonly version: string | null;
}

export type FlagReason =
  | "wrong-geography"
  | "missing-pathway-step"
  | "stale-source"
  | "unrealistic-assumption"
  | "missing-population"
  | "other";

export type FlagRoute = "data-request" | "evidence-gap" | "product-feedback";
export type FlagOutcome = "assumption-changed" | "request-created" | "gap-recorded" | "passed-on" | "no-change";

export interface FlagResolution {
  readonly outcome: FlagOutcome;
  /** One factual sentence, written by the product from session state at the time. */
  readonly what_changed: string;
  readonly resolved_at: string;
}

export interface MismatchFlag {
  readonly flag_id: string;
  readonly target: FlagTarget;
  readonly reason: FlagReason;
  readonly note: string;
  readonly route: FlagRoute;
  readonly flagged_at: string;
  readonly resolution: FlagResolution | null;
}

export const FLAG_NOTE_LIMIT = 500;

export const FLAG_REASON_LABELS: Readonly<Record<FlagReason, string>> = {
  "wrong-geography": "Wrong place: it doesn’t describe our area",
  "missing-pathway-step": "A step in the care pathway is missing",
  "stale-source": "The source is out of date",
  "unrealistic-assumption": "The assumption isn’t realistic",
  "missing-population": "A group of people is left out",
  other: "Something else"
};

export const FLAG_ROUTE_LABELS: Readonly<Record<FlagRoute, string>> = {
  "data-request": "Ask for local data",
  "evidence-gap": "Keep as an evidence gap",
  "product-feedback": "Send to the product team"
};

export const FLAG_OUTCOME_LABELS: Readonly<Record<FlagOutcome, string>> = {
  "assumption-changed": "The assumption was changed",
  "request-created": "A data request was created",
  "gap-recorded": "Kept as an evidence gap",
  "passed-on": "Passed to the product team",
  "no-change": "Reviewed, nothing changed"
};

const PILOT_REASONS: readonly FlagReason[] = ["unrealistic-assumption", "missing-population", "wrong-geography", "other"];
const EVIDENCE_REASONS: readonly FlagReason[] = ["wrong-geography", "stale-source", "missing-population", "other"];

const REASONS_BY_TARGET: Readonly<Record<FlagTargetKind, readonly FlagReason[]>> = {
  "national-estimate": EVIDENCE_REASONS,
  "local-indicator": EVIDENCE_REASONS,
  "pilot-assumption": PILOT_REASONS,
  "pilot-pathway": ["missing-pathway-step", "unrealistic-assumption", "missing-population", "other"],
  "missing-evidence": ["missing-population", "missing-pathway-step", "wrong-geography", "other"]
};

const SUGGESTED_ROUTE: Readonly<Record<FlagReason, FlagRoute>> = {
  "wrong-geography": "data-request",
  "unrealistic-assumption": "data-request",
  "missing-pathway-step": "evidence-gap",
  "stale-source": "evidence-gap",
  "missing-population": "evidence-gap",
  other: "product-feedback"
};

export function flagReasonsFor(kind: FlagTargetKind): readonly FlagReason[] {
  return REASONS_BY_TARGET[kind];
}

/** A starting point only; the person can change it on the flag. */
export function suggestedFlagRoute(reason: FlagReason): FlagRoute {
  return SUGGESTED_ROUTE[reason];
}

export function flagTargetForEstimate(estimate: Estimate): FlagTarget {
  return {
    kind: "national-estimate",
    id: estimate.estimate_id,
    label: estimate.label,
    shown: canExportEstimate(estimate) ? formatEstimateValue(estimate) : null,
    source: estimate.source_ref,
    version: estimate.artifact_version
  };
}

export function flagTargetForLocalRecord(record: LocalContextRecord): FlagTarget {
  return {
    kind: "local-indicator",
    id: record.indicator_id,
    label: record.label,
    shown: isSelectableLocalContextRecord(record) ? formatLocalContextValue(record) : null,
    source: record.source_ref,
    version: record.observation_as_of_date ?? record.source_release_vintage
  };
}

/** Everything in the applied scenario that can be flagged, in the order Strategy Lab lists it. */
export function listPilotFlagTargets(scenario: Scenario): FlagTarget[] {
  const planned = { source: "Planning assumption, not evidence", version: scenario.scenario_id };
  return [
    ...pilotInputFields.map((field): FlagTarget => ({
      kind: "pilot-assumption",
      id: field.key,
      label: field.label,
      shown: formatAppliedAssumption(scenario, field),
      ...planned
    })),
    {
      kind: "pilot-pathway",
      id: "pathway-step",
      label: "Care pathway in the model",
      shown: getPathwayBoundaryPresentation(scenario).pathwayStepLabel,
      ...planned
    }
  ];
}

export const MISSING_EVIDENCE_TARGET: FlagTarget = {
  kind: "missing-evidence",
  id: "missing-evidence",
  label: "Evidence that isn’t in the workspace",
  shown: null,
  source: "Not in the workspace",
  version: null
};

/**
 * Catches the obvious cases before a note is kept. It cannot recognize names or a described case, so
 * the form also asks people not to write them.
 */
const IDENTIFIER_PATTERNS: readonly RegExp[] = [
  /[^\s@]+@[^\s@]+\.[^\s@]+/, // email
  /\b\d{3}-\d{2}-\d{4}\b/, // Social Security number
  /(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/, // phone
  /\b\d{7,}\b/, // record or account number
  /\b(?:MRN|medical record)\b/i,
  /\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/ // full date
];

export type FlagDraftProblem = { readonly field: "reason" | "note"; readonly message: string };

export function checkFlagDraft(target: FlagTarget, reason: FlagReason | null, note: string): FlagDraftProblem | null {
  const text = note.trim();
  if (!reason || !flagReasonsFor(target.kind).includes(reason)) return { field: "reason", message: "Choose what doesn’t match." };
  if (text.length === 0 && (reason === "other" || target.kind === "missing-evidence")) {
    return { field: "note", message: "Add a short note so the flag makes sense later." };
  }
  if (text.length > FLAG_NOTE_LIMIT) return { field: "note", message: `Shorten the note to ${FLAG_NOTE_LIMIT} characters.` };
  if (IDENTIFIER_PATTERNS.some(pattern => pattern.test(text))) {
    return { field: "note", message: "Remove the contact detail, record number or full date. Describe the problem, not a person." };
  }
  return null;
}

export function createFlag(target: FlagTarget, reason: FlagReason, note: string, flagId: string, now: string): MismatchFlag | null {
  if (checkFlagDraft(target, reason, note)) return null;
  return { flag_id: flagId, target, reason, note: note.trim(), route: suggestedFlagRoute(reason), flagged_at: now, resolution: null };
}

/** The value applied now, for a flag on the scenario; null for anything the session cannot change. */
export function currentPilotValue(target: FlagTarget, scenario: Scenario | null): string | null {
  if (!scenario || (target.kind !== "pilot-assumption" && target.kind !== "pilot-pathway")) return null;
  return listPilotFlagTargets(scenario).find(item => item.kind === target.kind && item.id === target.id)?.shown ?? null;
}

/** The ready-made request that covers this target, if the product has one. */
export function requestCoversFlag(request: DataRequest, target: FlagTarget): boolean {
  if (target.kind === "pilot-assumption") return sensitivityFieldFromDataRequestId(request.request_id) === target.id;
  if (target.kind === "national-estimate") return nationalFindingEstimateIdFromDataRequestId(request.request_id) === target.id;
  return false;
}

export function flagHasReadyRequest(target: FlagTarget): boolean {
  if (target.kind === "pilot-assumption") return sensitivityFieldFromDataRequestId(`session.sensitivity.${target.id}`) !== null;
  return target.kind === "national-estimate" && getNationalFindingTemplate(target.id) !== null;
}

export interface FlagSessionFacts {
  readonly scenario: Scenario | null;
  readonly requests: readonly DataRequest[];
}

/** Only outcomes the session can back up: a change is offered once the value really differs. */
export function availableFlagOutcomes(flag: MismatchFlag, facts: FlagSessionFacts): FlagOutcome[] {
  const now = currentPilotValue(flag.target, facts.scenario);
  return [
    ...(now !== null && now !== flag.target.shown ? ["assumption-changed" as const] : []),
    ...(facts.requests.some(request => requestCoversFlag(request, flag.target)) ? ["request-created" as const] : []),
    "gap-recorded",
    "passed-on",
    "no-change"
  ];
}

export function resolveFlag(flag: MismatchFlag, outcome: FlagOutcome, facts: FlagSessionFacts, now: string): MismatchFlag | null {
  if (!availableFlagOutcomes(flag, facts).includes(outcome)) return null;
  return { ...flag, resolution: { outcome, what_changed: describeOutcome(flag, outcome, facts), resolved_at: now } };
}

const NO_FIGURE_CHANGED = "No reviewed figure changed.";

function describeOutcome(flag: MismatchFlag, outcome: FlagOutcome, facts: FlagSessionFacts): string {
  switch (outcome) {
    case "assumption-changed":
      return `${flag.target.label} went from ${flag.target.shown} to ${currentPilotValue(flag.target, facts.scenario)} in the applied scenario. ${NO_FIGURE_CHANGED}`;
    case "request-created": {
      const request = facts.requests.find(item => requestCoversFlag(item, flag.target));
      return `A data request asks: “${request?.target_question ?? ""}” ${NO_FIGURE_CHANGED}`;
    }
    case "gap-recorded":
      return `Kept as a gap for the next evidence review. ${NO_FIGURE_CHANGED}`;
    case "passed-on":
      return `Marked as passed to the product team. ${NO_FIGURE_CHANGED}`;
    case "no-change":
      return "Reviewed. Nothing changed.";
  }
}

export const FLAG_EXPORT_STATEMENT =
  "These flags are requests for attention from one browser session. They are not evidence, they changed no reviewed figure, and their number says nothing about how common a problem is.";

export function serializeFlags(flags: readonly MismatchFlag[], exportedAt: string): string {
  return JSON.stringify({
    schema: "diagnostic-odyssey.mismatch-flags.v1",
    kind: "demand_signal_not_evidence",
    statement: FLAG_EXPORT_STATEMENT,
    exported_at: exportedAt,
    flags: flags.map(flag => ({
      ...flag,
      reason_label: FLAG_REASON_LABELS[flag.reason],
      route_label: FLAG_ROUTE_LABELS[flag.route]
    }))
  }, null, 2);
}
