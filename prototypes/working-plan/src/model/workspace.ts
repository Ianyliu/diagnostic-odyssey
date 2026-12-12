import type { PlanningBrief } from "@diagnostic-odyssey/brief-core";
import type { DataRequest, LocalContextRecord, Scenario, ScenarioResult } from "@diagnostic-odyssey/contracts";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";
import {
  clearLocalContextSelection,
  clearPilotLocalContextSelection,
  composePlanningBrief,
  createEmptyLocalContextSelection,
  createEmptyPilotLocalContextSelection,
  createLocalContextSelectionForArtifact,
  createNationalFindingDataRequest,
  createPilotInputDraft,
  createPlanningScenarioDefaults,
  createPilotLocalContextSelectionForArtifact,
  createSensitivityDataRequest,
  evaluatePilotInputDraft,
  getSensitivityDataRequestStatus,
  isDataRequestCurrentForScenario,
  isNationalFindingRequestCurrent,
  isSelectableLocalContextRecord,
  nationalFindingEstimateIdFromDataRequestId,
  PILOT_STRATEGY_PRESETS,
  resolvePilotLocalContext,
  resolveSelectedLocalContext,
  selectPilotLocalContext,
  updateLocalContextSelection,
  type LocalContextSelectionState,
  type PilotDraftErrors,
  type PilotInputDraft,
  type PilotLocalContextSelectionState,
  type PilotNumericField,
  type SensitivityField
} from "./app.ts";
import { DEFAULT_FEATURED, type EvidenceState } from "./evidence.ts";

/**
 * Workspace state. Each field and transition mirrors the production workspace
 * (apps/web/src/data/ArtifactContext.tsx and apps/web/src/pages/PilotPage.tsx at 654c92f), so the
 * same actions produce the same applied scenario, the same requests and the same Brief. Only
 * `featured` is new, and it is presentation-only: it never changes what the Brief exports.
 */
export interface Workspace {
  scenario: Scenario;
  draft: PilotInputDraft;
  analystDataRequests: DataRequest[];
  briefDataRequestIds: string[];
  localContextSelection: LocalContextSelectionState;
  pilotLocalContextSelection: PilotLocalContextSelectionState;
  featured: string[];
}

export type WorkspaceAction =
  | { type: "draft"; field: PilotNumericField; raw: string }
  | { type: "preset"; presetId: string }
  | { type: "activate"; scenario: Scenario }
  | { type: "add-sensitivity-request"; field: SensitivityField }
  | { type: "add-national-request"; estimateId: string }
  | { type: "refresh-request"; requestId: string }
  | { type: "remove-request"; requestId: string }
  | { type: "toggle-request-in-brief"; requestId: string }
  | { type: "local-context"; indicatorId: string; selected: boolean }
  | { type: "local-context-all"; selected: boolean }
  | { type: "attach-pilot-context"; indicatorId: string }
  | { type: "clear-pilot-context" }
  | { type: "toggle-featured"; estimateId: string };

export function createWorkspace(evidence: EvidenceState): Workspace {
  const scenario = createPlanningScenarioDefaults();
  return {
    scenario,
    draft: createPilotInputDraft(scenario),
    analystDataRequests: [],
    briefDataRequestIds: [],
    localContextSelection: evidence.localContext ? createLocalContextSelectionForArtifact(evidence.localContext) : createEmptyLocalContextSelection(),
    pilotLocalContextSelection: evidence.localContext ? createPilotLocalContextSelectionForArtifact(evidence.localContext) : createEmptyPilotLocalContextSelection(),
    featured: [...DEFAULT_FEATURED]
  };
}

/** ArtifactContext.upsertAnalystDataRequest: a new request starts included; a refresh keeps the choice. */
function upsert(state: Workspace, request: DataRequest): Workspace {
  const isNew = !state.analystDataRequests.some(item => item.request_id === request.request_id);
  return {
    ...state,
    briefDataRequestIds: isNew && !state.briefDataRequestIds.includes(request.request_id)
      ? [...state.briefDataRequestIds, request.request_id]
      : state.briefDataRequestIds,
    analystDataRequests: [...state.analystDataRequests.filter(item => item.request_id !== request.request_id), request]
  };
}

export function workspaceReducer(evidence: EvidenceState) {
  return (state: Workspace, action: WorkspaceAction): Workspace => {
    switch (action.type) {
      case "draft": {
        // PilotPage.updateDraft: keep the draft; apply it only when it evaluates to a valid scenario.
        const draft = { ...state.draft, [action.field]: action.raw };
        const evaluation = evaluatePilotInputDraft(draft, state.scenario);
        return { ...state, draft, scenario: evaluation.candidate ?? state.scenario };
      }
      case "preset": {
        // PilotPage.applyPreset: the preset's eight inputs and its id; pathway, mechanism and refs are kept.
        const preset = PILOT_STRATEGY_PRESETS.find(candidate => candidate.id === action.presetId);
        if (!preset) return state;
        const scenario: Scenario = { ...state.scenario, ...preset.values, scenario_id: preset.id };
        return { ...state, scenario, draft: createPilotInputDraft(scenario) };
      }
      case "activate":
        return { ...state, scenario: action.scenario, draft: createPilotInputDraft(action.scenario) };
      case "add-sensitivity-request":
        return upsert(state, createSensitivityDataRequest(state.scenario, action.field));
      case "add-national-request": {
        const request = createNationalFindingDataRequest(evidence.bundle, action.estimateId);
        return request ? upsert(state, request) : state;
      }
      case "refresh-request": {
        const estimateId = nationalFindingEstimateIdFromDataRequestId(action.requestId);
        const field = sensitivityFieldOf(action.requestId);
        const request = estimateId
          ? createNationalFindingDataRequest(evidence.bundle, estimateId)
          : field ? createSensitivityDataRequest(state.scenario, field) : null;
        return request ? upsert(state, request) : state;
      }
      case "remove-request":
        return {
          ...state,
          analystDataRequests: state.analystDataRequests.filter(item => item.request_id !== action.requestId),
          briefDataRequestIds: state.briefDataRequestIds.filter(id => id !== action.requestId)
        };
      case "toggle-request-in-brief": {
        if (!availableDataRequests(evidence, state).some(request => request.request_id === action.requestId)) return state;
        const has = state.briefDataRequestIds.includes(action.requestId);
        return { ...state, briefDataRequestIds: has ? state.briefDataRequestIds.filter(id => id !== action.requestId) : [...state.briefDataRequestIds, action.requestId] };
      }
      case "local-context":
        if (!evidence.localContext) return state;
        return { ...state, localContextSelection: updateLocalContextSelection(state.localContextSelection, evidence.localContext, action.indicatorId, action.selected) };
      case "local-context-all":
        if (!evidence.localContext) return state;
        return {
          ...state,
          localContextSelection: action.selected
            ? createLocalContextSelectionForArtifact(evidence.localContext)
            : clearLocalContextSelection(evidence.localContext)
        };
      case "attach-pilot-context":
        if (!evidence.localContext) return state;
        return { ...state, pilotLocalContextSelection: selectPilotLocalContext(state.pilotLocalContextSelection, evidence.localContext, action.indicatorId) };
      case "clear-pilot-context":
        return { ...state, pilotLocalContextSelection: clearPilotLocalContextSelection(evidence.localContext) };
      case "toggle-featured": {
        const has = state.featured.includes(action.estimateId);
        return { ...state, featured: has ? state.featured.filter(id => id !== action.estimateId) : [...state.featured, action.estimateId] };
      }
    }
  };
}

export const SENSITIVITY_FIELDS: readonly SensitivityField[] = ["reach", "capacity", "alternative_window_months"];

export function sensitivityFieldOf(requestId: string): SensitivityField | null {
  const prefix = "session.sensitivity.";
  if (!requestId.startsWith(prefix)) return null;
  const field = requestId.slice(prefix.length);
  return (SENSITIVITY_FIELDS as readonly string[]).includes(field) ? field as SensitivityField : null;
}

/* ------------------------------------------------------------------ derived (selectors) ------ */

export function scenarioResultOf(scenario: Scenario): ScenarioResult | null {
  try { return calculateScenario(scenario); } catch { return null; }
}

export function availableDataRequests(evidence: EvidenceState, state: Workspace): DataRequest[] {
  const requests = new Map<string, DataRequest>();
  for (const request of evidence.bundle.data_requests) requests.set(request.request_id, request);
  for (const request of state.analystDataRequests) requests.set(request.request_id, request);
  return [...requests.values()];
}

/** ArtifactContext.selectedDataRequests: chosen for the Brief and current for the scenario and the release. */
export function selectedDataRequests(evidence: EvidenceState, state: Workspace): DataRequest[] {
  const selected = new Set(state.briefDataRequestIds);
  return availableDataRequests(evidence, state).filter(request =>
    selected.has(request.request_id) &&
    isDataRequestCurrentForScenario(request, state.scenario) &&
    isNationalFindingRequestCurrent(request, evidence.bundle)
  );
}

export type RequestStatus = "current" | "stale";

export function requestStatus(evidence: EvidenceState, state: Workspace, request: DataRequest): RequestStatus {
  return isDataRequestCurrentForScenario(request, state.scenario) && isNationalFindingRequestCurrent(request, evidence.bundle)
    ? "current" : "stale";
}

export const sensitivityStatus = (state: Workspace, field: SensitivityField) =>
  getSensitivityDataRequestStatus(state.scenario, field, state.analystDataRequests);

export function selectedLocalContext(evidence: EvidenceState, state: Workspace): LocalContextRecord[] {
  return resolveSelectedLocalContext(state.localContextSelection, evidence.localContextStatus, evidence.localContext);
}

export function pilotLocalContext(evidence: EvidenceState, state: Workspace): LocalContextRecord | null {
  return resolvePilotLocalContext(state.pilotLocalContextSelection, evidence.localContextStatus, evidence.localContext);
}

export const selectableLocalContext = (evidence: EvidenceState): LocalContextRecord[] =>
  (evidence.localContext?.indicators ?? []).filter(isSelectableLocalContextRecord);

/** The Planning Brief, composed by the production composer from exactly the production sources. */
export function composeBrief(evidence: EvidenceState, state: Workspace, generatedAt?: string): PlanningBrief {
  return composePlanningBrief({
    bundle: evidence.bundle,
    localContext: evidence.localContext,
    localContextStatus: evidence.localContextStatus,
    selectedLocalContext: selectedLocalContext(evidence, state),
    pilotLocalContext: pilotLocalContext(evidence, state),
    scenario: state.scenario,
    scenarioResult: scenarioResultOf(state.scenario),
    briefDataRequestIds: state.briefDataRequestIds,
    selectedDataRequests: selectedDataRequests(evidence, state),
    ...(generatedAt === undefined ? {} : { generatedAt })
  });
}

export function draftEvaluation(state: Workspace): { errors: PilotDraftErrors; formError: string | null; applied: boolean } {
  const evaluation = evaluatePilotInputDraft(state.draft, state.scenario);
  return { errors: evaluation.errors, formError: evaluation.formError, applied: evaluation.candidate !== null };
}

export const activePresetId = (scenario: Scenario): string | null =>
  PILOT_STRATEGY_PRESETS.find(preset =>
    (Object.keys(preset.values) as (keyof typeof preset.values)[]).every(key => preset.values[key] === scenario[key])
  )?.id ?? null;
