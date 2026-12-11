import { buildPlanningBrief, type PlanningBrief } from "@diagnostic-odyssey/brief-core";
import type {
  ArtifactBundle,
  DataRequest,
  LocalContextArtifact,
  LocalContextRecord,
  Scenario,
  ScenarioResult
} from "@diagnostic-odyssey/contracts";
import { withNationalFindingStaleWarning, withStaleSelectedDataRequestWarning } from "./briefDataRequestWarnings.ts";
import { mergeBriefLocalContext } from "./briefLocalContext.ts";
import { getEvidenceFreshness } from "./evidenceFreshness.ts";
import { deriveBriefContextWithSelectedLocalContext } from "./localContextSelection.ts";
import { countStaleNationalFindingRequests } from "./nationalFindingRequests.ts";

/** The workspace state a Planning Brief is built from. */
export interface PlanningBriefSources {
  bundle: ArtifactBundle;
  localContext: LocalContextArtifact | null;
  localContextStatus: "loading" | "loaded" | "error";
  selectedLocalContext: LocalContextRecord[];
  pilotLocalContext: LocalContextRecord | null;
  scenario: Scenario | null;
  scenarioResult: ScenarioResult | null;
  briefDataRequestIds: readonly string[];
  selectedDataRequests: DataRequest[];
  /** Only for reproducible tests; the workspace always uses the current time. */
  generatedAt?: string;
}

/** Requests selected for the Brief that are no longer current for the applied scenario. */
export function countStaleSelectedDataRequests(
  briefDataRequestIds: readonly string[],
  selectedDataRequests: readonly DataRequest[]
): number {
  return Math.max(0, briefDataRequestIds.length - selectedDataRequests.length);
}

/**
 * The one composition of the Planning Brief from workspace state. The Brief page, its JSON
 * export and the boardroom view all read the object this returns, so they cannot disagree.
 */
export function composePlanningBrief(sources: PlanningBriefSources): PlanningBrief {
  const {
    bundle, localContext, localContextStatus, selectedLocalContext, pilotLocalContext,
    scenario, scenarioResult, briefDataRequestIds, selectedDataRequests
  } = sources;
  const estimates = bundle.burden_domains.flatMap(domain => domain.measures);
  const briefLocalContext = mergeBriefLocalContext(selectedLocalContext, pilotLocalContext);
  const briefContext = deriveBriefContextWithSelectedLocalContext(
    bundle.context, localContextStatus, localContext, briefLocalContext
  );
  const staleSelectedDataRequestCount = countStaleSelectedDataRequests(briefDataRequestIds, selectedDataRequests);
  // A stale national-finding request is reported by its own warning, never as stale for the scenario.
  const staleNationalFindingCount = countStaleNationalFindingRequests(briefDataRequestIds, selectedDataRequests);
  // Source timing is assessed on the day the Brief is generated, so both carry the same instant.
  const generatedAt = sources.generatedAt ?? new Date().toISOString();
  const baseBrief = buildPlanningBrief({
    context: briefContext,
    estimates,
    localContext: briefLocalContext,
    scenario: scenario && scenarioResult ? { input: scenario, result: scenarioResult } : null,
    evidence: bundle.evidence,
    dataRequests: selectedDataRequests,
    generatedAt,
    evidenceFreshness: getEvidenceFreshness(bundle, localContext, new Date(generatedAt))
  });
  return withNationalFindingStaleWarning(
    withStaleSelectedDataRequestWarning(baseBrief, staleSelectedDataRequestCount - staleNationalFindingCount),
    staleNationalFindingCount
  );
}

const SOURCE_KEYS = [
  "bundle", "localContext", "localContextStatus", "selectedLocalContext", "pilotLocalContext",
  "scenario", "scenarioResult", "briefDataRequestIds", "selectedDataRequests"
] as const satisfies readonly (keyof PlanningBriefSources)[];

/**
 * A composer that returns the same Brief object for as long as its workspace sources are the same
 * objects. The Brief page and the boardroom deck are separate routes that each compose the Brief;
 * sharing one composer means the deck shows the very object (and "Generated" instant) that the
 * Brief, its JSON and its print view carry, instead of a second Brief stamped a moment later.
 */
export function createSharedPlanningBriefComposer(
  compose: (sources: PlanningBriefSources) => PlanningBrief = composePlanningBrief
): (sources: PlanningBriefSources) => PlanningBrief {
  let last: { sources: PlanningBriefSources; brief: PlanningBrief } | null = null;
  return sources => {
    if (last && sources.generatedAt === undefined && SOURCE_KEYS.every(key => Object.is(last!.sources[key], sources[key]))) {
      return last.brief;
    }
    const brief = compose(sources);
    last = { sources: { ...sources }, brief };
    return brief;
  };
}
