import { useMemo, useSyncExternalStore } from "react";
import type { Scenario } from "@diagnostic-odyssey/contracts";
import { useArtifact } from "../data/ArtifactContext";
import { createSensitivityDataRequest, getSensitivityDataRequestStatus } from "../data/dataRequestTemplates";
import { createPilotInputDraft } from "../data/pilotInputDraft";
import { knownFacts, type KnownFact } from "./evidence";
import { UNKNOWN_REQUEST_FIELD } from "./format";
import { labInputs, labStore, scenarioFromLab, scenarioKey, type LabInputs, type LabState, type PlanChoices } from "./labStore";
import { withPlaces, type Range, type UnknownKey, type World } from "./model/plan";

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

/** Every edit pins the whole plan, together with the scenario it started from. */
export function editPlan(lab: Lab, patch: { readonly plan?: Partial<PlanChoices>; readonly world?: Partial<World> }): void {
  const { places, fixedCost, costPerPerson, months, grows } = lab.plan;
  labStore.set({
    edit: {
      plan: { places, fixedCost, costPerPerson, months, grows, ...patch.plan },
      world: { ...lab.world, ...patch.world },
      base: lab.state.edit?.base ?? scenarioKey(lab.scenario)
    }
  });
}

/** Changing the number of places carries the running cost with it when the plan says it grows. */
export function choosePlaces(lab: Lab, places: number): void {
  editPlan(lab, { plan: { places, fixedCost: withPlaces(lab.plan, places).fixedCost } });
}

/** A range changed by hand is a guess again, whatever answer it came from. */
export function setRange(lab: Lab, key: UnknownKey, range: Range): void {
  labStore.set({ ranges: { ...lab.state.ranges, [key]: range }, answers: lab.state.answers.filter(answer => answer.key !== key) });
}

/** The two explicit ways out of the lab: the applied scenario, and the existing data requests. */
export function useLabHandoff(lab: Lab) {
  const { setScenario, setPilotInputDraft, analystDataRequests, upsertAnalystDataRequest } = useArtifact();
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
    createRequest(key: UnknownKey) {
      const field = UNKNOWN_REQUEST_FIELD[key];
      if (field) upsertAnalystDataRequest(createSensitivityDataRequest(lab.scenario, field));
    }
  };
}
