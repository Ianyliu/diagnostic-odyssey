/**
 * The Planning Brief for the prototypes: composed by the application's own `composePlanningBrief`
 * and serialised by `brief-core`. A prototype renders this object; it never assembles its own.
 */
import { serializeBriefJson, type PlanningBrief } from "@diagnostic-odyssey/brief-core";
import { composePlanningBrief } from "../../apps/web/src/data/planningBriefComposition.ts";
import { BRIEF_HEADLINE_BOUNDARY, PLANNING_BRIEF_HEADING } from "../../apps/web/src/data/briefExecutiveHeadlines.ts";
import type { Evidence } from "./evidence.ts";
import { evaluate } from "./scenario.ts";
import { citedLocalRecords, selectedRequests, type WorkspaceState } from "./workspace.ts";

export type { PlanningBrief };
export { BRIEF_HEADLINE_BOUNDARY, PLANNING_BRIEF_HEADING };

/** The three interpretation boundaries `buildPlanningBrief` always includes. A brief view must print `brief.warnings` in full. */
export const ALWAYS_PRESENT_WARNINGS: readonly string[] = Object.freeze([
  "Gross burden is not attributable burden.",
  "Local context informs implementation and does not modify national burden.",
  "Scenario outputs are deterministic planning quantities, not savings, ROI, causal benefit, or observed improvement."
]);

/**
 * Compose the brief from workspace state exactly as the application does. Pass `generatedAt` for
 * reproducible output; otherwise the current time is used.
 */
export function composeBrief(state: WorkspaceState, evidence: Evidence, generatedAt?: string): PlanningBrief {
  const evaluation = evaluate(state.scenario);
  return composePlanningBrief({
    bundle: evidence.bundle,
    localContext: evidence.local,
    localContextStatus: "loaded",
    selectedLocalContext: citedLocalRecords(state, evidence),
    pilotLocalContext: null,
    scenario: evaluation.ok ? state.scenario : null,
    scenarioResult: evaluation.ok ? evaluation.result : null,
    briefDataRequestIds: state.briefRequestIds,
    selectedDataRequests: selectedRequests(state, evidence),
    ...(generatedAt === undefined ? {} : { generatedAt })
  });
}

/** The JSON companion, byte-for-byte what the application exports for the same brief. */
export function briefJson(brief: PlanningBrief): string {
  return serializeBriefJson(brief);
}
