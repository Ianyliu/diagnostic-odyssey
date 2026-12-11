import type { PlanningBrief } from "@diagnostic-odyssey/brief-core";
import { staleSelectedDataRequestExclusionWarning } from "@diagnostic-odyssey/brief-core";
import { nationalFindingStaleWarning } from "./nationalFindingRequests.ts";
export { staleSelectedDataRequestExclusionWarning };

export function withStaleSelectedDataRequestWarning(
  brief: PlanningBrief,
  staleCount: number
): PlanningBrief {
  const warning = staleSelectedDataRequestExclusionWarning(staleCount);
  if (!warning || brief.warnings.includes(warning)) return brief;
  return {
    ...brief,
    warnings: [...brief.warnings, warning]
  };
}

/** Stale national-finding requests get their own warning: they are never "stale for the scenario". */
export function withNationalFindingStaleWarning(
  brief: PlanningBrief,
  staleCount: number
): PlanningBrief {
  const warning = nationalFindingStaleWarning(staleCount);
  if (!warning || brief.warnings.includes(warning)) return brief;
  return {
    ...brief,
    warnings: [...brief.warnings, warning]
  };
}
