/**
 * The one place the prototype reaches into Diagnostic Odyssey's production code.
 *
 * Everything re-exported here is the application's own pure data layer at the baseline commit:
 * the reviewed-artifact loaders and validators, the Strategy Lab presets and draft validation, the
 * sensitivity and capacity-threshold helpers, the data-request templates (sensitivity and national
 * finding), the saved-scenario library and the single Planning Brief composer. The prototype adds a
 * presentation layer on top and never re-implements any of this.
 */
export { loadReviewedMepsArtifact, REVIEWED_MEPS_ARTIFACT_VERSION } from "../../../../apps/web/src/data/reviewedArtifact.ts";
export { loadReviewedWvLocalContextArtifact } from "../../../../apps/web/src/data/reviewedLocalContext.ts";
export {
  formatEstimateInterval,
  formatEstimateRange,
  formatEstimateValue,
  formatIntervalLabel,
  formatNativeValue
} from "../../../../apps/web/src/data/formatEstimateValue.ts";
export { formatLocalContextValue } from "../../../../apps/web/src/data/formatLocalContextValue.ts";
export { formatPlanningCurrency, formatPlanningNumber, formatPlanningPercent } from "../../../../apps/web/src/data/planningNumberFormatting.ts";
export {
  createPlanningScenarioDefaults,
  PILOT_STRATEGY_PRESETS,
  PLANNING_DEFAULTS_DESCRIPTION,
  PLANNING_DEFAULTS_LABEL,
  type PilotStrategyPreset
} from "../../../../apps/web/src/data/planningScenarioDefaults.ts";
export {
  createPilotInputDraft,
  evaluatePilotInputDraft,
  formatPilotInputHelper,
  pilotInputFields,
  type PilotDraftErrors,
  type PilotInputDraft,
  type PilotNumericField
} from "../../../../apps/web/src/data/pilotInputDraft.ts";
export { buildSensitivityValues, evaluateScenarioSensitivity, type SensitivityField } from "../../../../apps/web/src/data/decisionVisuals.ts";
export { buildCapacityThresholdCurveResult, effectiveCapacitySlots } from "../../../../apps/web/src/data/capacityThresholdCurve.ts";
export {
  createSensitivityDataRequest,
  getSensitivityDataRequestStatus,
  isDataRequestCurrentForScenario
} from "../../../../apps/web/src/data/dataRequestTemplates.ts";
export {
  buildNationalFindingRequestView,
  createNationalFindingDataRequest,
  describeNationalFindingCitation,
  getNationalFindingTemplate,
  isNationalFindingRequestCurrent,
  listEligibleNationalFindings,
  NATIONAL_FINDING_NO_SCALING_SENTENCE,
  nationalFindingEstimateIdFromDataRequestId,
  type NationalFindingTemplate
} from "../../../../apps/web/src/data/nationalFindingRequests.ts";
export {
  clearLocalContextSelection,
  createEmptyLocalContextSelection,
  createLocalContextSelectionForArtifact,
  isSelectableLocalContextRecord,
  resolveSelectedLocalContext,
  updateLocalContextSelection,
  type LocalContextSelectionState
} from "../../../../apps/web/src/data/localContextSelection.ts";
export {
  clearPilotLocalContextSelection,
  createEmptyPilotLocalContextSelection,
  createPilotLocalContextSelectionForArtifact,
  resolvePilotLocalContext,
  selectPilotLocalContext,
  type PilotLocalContextSelectionState
} from "../../../../apps/web/src/data/pilotLocalContextSelection.ts";
export { composePlanningBrief, type PlanningBriefSources } from "../../../../apps/web/src/data/planningBriefComposition.ts";
export {
  createEmptyCatalog,
  planRestore,
  saveAsNewScenario,
  saveNewVersion,
  matchesSnapshot,
  type PilotContextReference,
  type SaveContext,
  type ScenarioCatalogV1,
  type ScenarioVersion
} from "../../../../apps/web/src/data/scenarioLibrary.ts";
export { loadLibrary, persistLibrary, storageForScope, type LoadedLibrary } from "../../../../apps/web/src/data/scenarioLibraryStorage.ts";
