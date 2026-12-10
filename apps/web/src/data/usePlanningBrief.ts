import { useMemo } from "react";
import type { PlanningBrief } from "@diagnostic-odyssey/brief-core";
import { useArtifact } from "./ArtifactContext";
import { composePlanningBrief, countStaleSelectedDataRequests } from "./planningBriefComposition";

export interface PlanningBriefState {
  /** Null until the reviewed artifact has loaded. */
  brief: PlanningBrief | null;
  staleSelectedDataRequestCount: number;
}

/**
 * The current workspace's Planning Brief, built once per change of the state it depends on.
 * Shared by the Brief page and the boardroom view so both show the same object.
 */
export function usePlanningBrief(): PlanningBriefState {
  const {
    bundle, localContext, localContextStatus, selectedLocalContext, pilotLocalContext,
    scenario, scenarioResult, briefDataRequestIds, selectedDataRequests
  } = useArtifact();

  const brief = useMemo(() => {
    if (!bundle) return null;
    return composePlanningBrief({
      bundle, localContext, localContextStatus, selectedLocalContext, pilotLocalContext,
      scenario, scenarioResult, briefDataRequestIds, selectedDataRequests
    });
  }, [
    bundle, selectedLocalContext, pilotLocalContext, localContextStatus, localContext,
    briefDataRequestIds, selectedDataRequests, scenario, scenarioResult
  ]);

  return {
    brief,
    staleSelectedDataRequestCount: countStaleSelectedDataRequests(briefDataRequestIds, selectedDataRequests)
  };
}
