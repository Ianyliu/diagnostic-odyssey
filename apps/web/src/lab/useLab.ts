import { useMemo, useSyncExternalStore } from "react";
import type { Scenario } from "@diagnostic-odyssey/contracts";
import { useArtifact } from "../data/ArtifactContext";
import { createSensitivityDataRequest, getSensitivityDataRequestStatus, sensitivityDataRequestId } from "../data/dataRequestTemplates";
import { createPilotInputDraft } from "../data/pilotInputDraft";
import { knownFacts, type KnownFact } from "./evidence";
import { UNKNOWN_REQUEST_FIELD } from "./format";
import { labInputs, labStore, scenarioFromLab, scenarioKey, type LabInputs, type LabState } from "./labStore";
import type { UnknownKey } from "./model/plan";

export interface Lab extends LabInputs {
  readonly state: LabState;
  readonly scenario: Scenario;
  /** Reviewed records the commitment may quote. Nothing in the lab calculates with them. */
  readonly known: readonly KnownFact[];
}

/** Everything a concept page needs. Callers render only when a valid scenario is loaded. */
export function useLab(scenario: Scenario): Lab {
  const state = useSyncExternalStore(labStore.subscribe, labStore.get);
  const { bundle, pilotLocalContext } = useArtifact();
  const known = useMemo(() => knownFacts(bundle, pilotLocalContext), [bundle, pilotLocalContext]);
  return useMemo(() => ({ ...labInputs(state, scenario), state, scenario, known }), [state, scenario, known]);
}

/** The two explicit ways out of the lab: the applied scenario, and the existing data requests. */
export function useLabHandoff(lab: Lab) {
  const { setScenario, setPilotInputDraft, analystDataRequests, selectedDataRequests, upsertAnalystDataRequest } = useArtifact();
  return {
    applyPlan() {
      const next = scenarioFromLab(lab.scenario, lab);
      setPilotInputDraft(createPilotInputDraft(next));
      setScenario(next);
      if (lab.state.edit) labStore.set({ edit: { ...lab.state.edit, base: scenarioKey(next) } });
    },
    /** Null where the application has no ready-made request for this unknown. */
    requestStatus(key: UnknownKey) {
      const field = UNKNOWN_REQUEST_FIELD[key];
      return field ? getSensitivityDataRequestStatus(lab.scenario, field, analystDataRequests) : null;
    },
    /** Whether the Brief includes it: a request can exist and be left out. */
    requestInBrief(key: UnknownKey) {
      const field = UNKNOWN_REQUEST_FIELD[key];
      return field !== undefined && selectedDataRequests.some(request => request.request_id === sensitivityDataRequestId(field));
    },
    createRequest(key: UnknownKey) {
      const field = UNKNOWN_REQUEST_FIELD[key];
      if (field) upsertAnalystDataRequest(createSensitivityDataRequest(lab.scenario, field));
    }
  };
}
