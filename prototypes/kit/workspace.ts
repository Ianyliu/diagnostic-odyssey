/**
 * Workspace state as a plain value with pure transitions.
 *
 * Reused directly from the application: local-context selection (`localContextSelection.ts`), request
 * creation and currency (`@diagnostic-odyssey/acquisition-hints`, `nationalFindingRequests.ts`) and the
 * saved-scenario library (`scenarioLibrary.ts`).
 *
 * Mirrored, because the application keeps it inside a React context (`ArtifactContext.tsx`): the few
 * lines that decide which requests are available, which are selected for the brief, and that a new
 * request starts selected. `prototypes/tools/oracle.ts` and the browser oracle check this mirror against
 * the unmodified application.
 *
 * Intentionally simplified for the prototypes:
 *  - saved scenarios live in memory for the session; the application also offers browser storage;
 *  - there is one "cite in brief" selection for local indicators; the application's separate
 *    "use in Strategy Lab" attachment (one indicator shown beside the scenario) is not modelled,
 *    so the brief's local context is exactly the cited indicators;
 *  - acquisition guidance attachments are not modelled (the registry admits none in this edition).
 */
import type { DataRequest, LocalContextRecord, Scenario } from "@diagnostic-odyssey/contracts";
import {
  createSensitivityDataRequest,
  getSensitivityDataRequestStatus,
  isDataRequestCurrentForScenario,
  sanitizeBaseDataRequest,
  sensitivityFieldFromDataRequestId,
  type SensitivityDataRequestStatus
} from "@diagnostic-odyssey/acquisition-hints";
import {
  clearLocalContextSelection,
  createLocalContextSelectionForArtifact,
  resolveSelectedLocalContext,
  updateLocalContextSelection,
  type LocalContextSelectionState
} from "../../apps/web/src/data/localContextSelection.ts";
import {
  createNationalFindingDataRequest,
  isNationalFindingRequestCurrent,
  listEligibleNationalFindings,
  nationalFindingDataRequestId,
  nationalFindingEstimateIdFromDataRequestId,
  NATIONAL_FINDING_NO_SCALING_SENTENCE,
  type EligibleNationalFinding
} from "../../apps/web/src/data/nationalFindingRequests.ts";
import {
  buildSavedComparison,
  createEmptyCatalog,
  matchesSnapshot,
  planRestore,
  saveAsNewScenario,
  saveNewVersion,
  type ComparisonColumn,
  type ScenarioCatalogV1,
  type ScenarioVersion
} from "../../apps/web/src/data/scenarioLibrary.ts";
import type { SensitivityField } from "../../apps/web/src/data/decisionVisuals.ts";
import type { Evidence } from "./evidence.ts";
import { defaultScenario, evaluate } from "./scenario.ts";

export { NATIONAL_FINDING_NO_SCALING_SENTENCE };
export type { EligibleNationalFinding, ComparisonColumn, ScenarioVersion, SensitivityDataRequestStatus };

export interface WorkspaceState {
  readonly scenario: Scenario;
  readonly localSelection: LocalContextSelectionState;
  readonly analystRequests: readonly DataRequest[];
  readonly briefRequestIds: readonly string[];
  readonly catalog: ScenarioCatalogV1;
}

/** The application's starting state: default scenario, every reviewed local indicator cited, no requests. */
export function createWorkspace(evidence: Evidence): WorkspaceState {
  return {
    scenario: defaultScenario(),
    localSelection: createLocalContextSelectionForArtifact(evidence.local),
    analystRequests: [],
    briefRequestIds: [],
    catalog: createEmptyCatalog()
  };
}

export function setScenario(state: WorkspaceState, scenario: Scenario): WorkspaceState {
  return { ...state, scenario };
}

// --- Local context: one "cite in brief" selection -------------------------------------------------

export function setLocalCited(state: WorkspaceState, evidence: Evidence, indicatorId: string, cited: boolean): WorkspaceState {
  return { ...state, localSelection: updateLocalContextSelection(state.localSelection, evidence.local, indicatorId, cited) };
}

export function citeAllLocal(state: WorkspaceState, evidence: Evidence): WorkspaceState {
  return { ...state, localSelection: createLocalContextSelectionForArtifact(evidence.local) };
}

export function citeNoLocal(state: WorkspaceState, evidence: Evidence): WorkspaceState {
  return { ...state, localSelection: clearLocalContextSelection(evidence.local) };
}

export function citedLocalRecords(state: WorkspaceState, evidence: Evidence): LocalContextRecord[] {
  return resolveSelectedLocalContext(state.localSelection, "loaded", evidence.local);
}

// --- Data requests (mirror of ArtifactContext wiring; rules themselves are the application's) ------

/** Bundle templates plus session requests; a session request replaces a template with the same id. */
export function availableRequests(state: WorkspaceState, evidence: Evidence): DataRequest[] {
  const requests = new Map<string, DataRequest>();
  for (const request of evidence.bundle.data_requests ?? []) requests.set(request.request_id, request);
  for (const request of state.analystRequests) requests.set(request.request_id, request);
  return Array.from(requests.values());
}

/** Requests that will be exported: selected, current for the applied scenario, and current for the loaded bundle. */
export function selectedRequests(state: WorkspaceState, evidence: Evidence): DataRequest[] {
  const selected = new Set(state.briefRequestIds);
  return availableRequests(state, evidence).filter(request =>
    selected.has(request.request_id) &&
    isDataRequestCurrentForScenario(request, state.scenario) &&
    isNationalFindingRequestCurrent(request, evidence.bundle)
  );
}

/** Add or refresh a request. A new request starts selected for the brief; a refresh keeps the analyst's choice. */
export function upsertRequest(state: WorkspaceState, request: DataRequest): WorkspaceState {
  const clean = sanitizeBaseDataRequest(request);
  const isNew = !state.analystRequests.some(item => item.request_id === clean.request_id);
  return {
    ...state,
    briefRequestIds: isNew && !state.briefRequestIds.includes(clean.request_id)
      ? [...state.briefRequestIds, clean.request_id]
      : state.briefRequestIds,
    analystRequests: [...state.analystRequests.filter(item => item.request_id !== clean.request_id), clean]
  };
}

export function removeRequest(state: WorkspaceState, requestId: string): WorkspaceState {
  return {
    ...state,
    analystRequests: state.analystRequests.filter(item => item.request_id !== requestId),
    briefRequestIds: state.briefRequestIds.filter(id => id !== requestId)
  };
}

export function toggleRequestInBrief(state: WorkspaceState, evidence: Evidence, requestId: string): WorkspaceState {
  if (!availableRequests(state, evidence).some(request => request.request_id === requestId)) return state;
  return {
    ...state,
    briefRequestIds: state.briefRequestIds.includes(requestId)
      ? state.briefRequestIds.filter(id => id !== requestId)
      : [...state.briefRequestIds, requestId]
  };
}

/** The application's fixed request template for one tested assumption, quoting the applied values. */
export function requestFromSensitivity(scenario: Scenario, field: SensitivityField): DataRequest {
  return createSensitivityDataRequest(scenario, field);
}

export function sensitivityRequestStatus(state: WorkspaceState, field: SensitivityField): SensitivityDataRequestStatus {
  return getSensitivityDataRequestStatus(state.scenario, field, [...state.analystRequests]);
}

/** National findings that have a reviewed local-request template (an allow-list in the application). */
export function listNationalFindingStarts(evidence: Evidence): EligibleNationalFinding[] {
  return listEligibleNationalFindings(evidence.bundle);
}

/** The application's fixed request for the local equivalent of a national finding, or null if not eligible. */
export function requestFromNationalFinding(evidence: Evidence, estimateId: string): DataRequest | null {
  return createNationalFindingDataRequest(evidence.bundle, estimateId);
}

export type RequestOrigin =
  | { readonly kind: "sensitivity"; readonly field: SensitivityField }
  | { readonly kind: "national-finding"; readonly estimateId: string }
  | { readonly kind: "template" };

export function requestOrigin(request: DataRequest): RequestOrigin {
  const field = sensitivityFieldFromDataRequestId(request.request_id);
  if (field) return { kind: "sensitivity", field };
  const estimateId = nationalFindingEstimateIdFromDataRequestId(request.request_id);
  if (estimateId) return { kind: "national-finding", estimateId };
  return { kind: "template" };
}

export function nationalFindingRequestId(estimateId: string): string {
  return nationalFindingDataRequestId(estimateId);
}

/** Current: the request still matches what its template generates from the applied scenario and loaded bundle. */
export function isRequestCurrent(state: WorkspaceState, evidence: Evidence, request: DataRequest): boolean {
  return isDataRequestCurrentForScenario(request, state.scenario) && isNationalFindingRequestCurrent(request, evidence.bundle);
}

/** Regenerate a stale request from its template; the analyst's include/exclude choice is preserved. */
export function refreshRequest(state: WorkspaceState, evidence: Evidence, requestId: string): WorkspaceState {
  const existing = state.analystRequests.find(item => item.request_id === requestId);
  if (!existing) return state;
  const origin = requestOrigin(existing);
  const next = origin.kind === "sensitivity"
    ? createSensitivityDataRequest(state.scenario, origin.field)
    : origin.kind === "national-finding"
      ? createNationalFindingDataRequest(evidence.bundle, origin.estimateId)
      : null;
  return next ? upsertRequest(state, next) : state;
}

/**
 * What a completed local data request can and cannot establish. Shown wherever a request is drafted.
 */
export const REQUEST_SCOPE_NOTE =
  "A completed request describes local operations. It can replace an assumption with a local figure once that figure is reviewed. It does not show that the program works, and it does not estimate Long COVID locally.";

// --- Saved scenarios (the application's library, held in memory) ------------------------------------

function saveContext(state: WorkspaceState, evidence: Evidence, now: string, randomUUID: (() => string) | null) {
  return {
    scenario: state.scenario,
    pilotContext: { state: "none" as const, artifactVersion: evidence.local.manifest.artifact_version },
    sources: {
      nationalArtifactVersion: evidence.bundle.manifest.artifact_version,
      nationalCodeCommit: evidence.bundle.manifest.code_commit,
      localArtifactVersion: evidence.local.manifest.artifact_version
    },
    now,
    randomUUID
  };
}

export type SaveOutcome = { ok: true; state: WorkspaceState; version: ScenarioVersion } | { ok: false; reason: string };

/** Save the applied scenario as a new named scenario (revision 1). The applied scenario adopts the saved id. */
export function saveScenarioAs(state: WorkspaceState, evidence: Evidence, name: string, now: string, randomUUID: (() => string) | null): SaveOutcome {
  if (!evaluate(state.scenario).ok) return { ok: false, reason: "Fix the planning inputs before saving." };
  const outcome = saveAsNewScenario(state.catalog, name, saveContext(state, evidence, now, randomUUID));
  if (!outcome.ok) return outcome;
  return { ok: true, state: { ...state, catalog: outcome.catalog, scenario: outcome.activatedScenario }, version: outcome.version };
}

/** Save the applied scenario as the next immutable revision of an existing saved scenario. */
export function saveScenarioVersion(state: WorkspaceState, evidence: Evidence, scenarioId: string, now: string, randomUUID: (() => string) | null): SaveOutcome {
  if (!evaluate(state.scenario).ok) return { ok: false, reason: "Fix the planning inputs before saving." };
  const outcome = saveNewVersion(state.catalog, scenarioId, saveContext(state, evidence, now, randomUUID));
  if (!outcome.ok) return outcome;
  return { ok: true, state: { ...state, catalog: outcome.catalog }, version: outcome.version };
}

/** Make a saved version the applied scenario again. */
export function restoreVersion(state: WorkspaceState, evidence: Evidence, versionId: string): { ok: true; state: WorkspaceState } | { ok: false; reason: string } {
  const outcome = planRestore(state.catalog, versionId, {
    localArtifactVersion: evidence.local.manifest.artifact_version,
    selectableIndicatorIds: new Set(evidence.local.indicators.map(record => record.indicator_id))
  });
  if (!outcome.ok) return outcome;
  return { ok: true, state: { ...state, scenario: outcome.plan.scenario } };
}

export interface SavedVersionSummary {
  readonly versionId: string;
  readonly scenarioId: string;
  readonly name: string;
  readonly revision: number;
  readonly savedAt: string;
  readonly isApplied: boolean;
}

export function listSavedVersions(state: WorkspaceState): SavedVersionSummary[] {
  return state.catalog.versions.map(version => ({
    versionId: version.versionId,
    scenarioId: version.scenarioId,
    name: state.catalog.families.find(family => family.scenarioId === version.scenarioId)?.currentName ?? version.nameAtSave,
    revision: version.revision,
    savedAt: version.savedAt,
    isApplied: matchesSnapshot(state.scenario, version)
  }));
}

/** Two or three saved versions recomputed side by side. No score, ranking or "best" label exists. */
export function compareSaved(state: WorkspaceState, versionIds: readonly string[]): { ok: true; columns: ComparisonColumn[] } | { ok: false; reason: string } {
  return buildSavedComparison(state.catalog, versionIds);
}
