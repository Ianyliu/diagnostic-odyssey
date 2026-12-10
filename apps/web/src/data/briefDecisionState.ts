import type { PlanningBrief } from "@diagnostic-odyssey/brief-core";
import type { EvidenceRecord } from "@diagnostic-odyssey/contracts";
import { getEvidenceParameterReadiness, getNationalBurdenReadiness } from "./workspaceReadiness.ts";

export interface BriefDecisionStateRow {
  readonly label: string;
  readonly status: string;
}

/**
 * The five decision-state rows the Planning Brief prints above its body. The boardroom view
 * shows the same rows, so both read them from here.
 */
export function describeBriefDecisionState(input: {
  brief: PlanningBrief;
  evidence: readonly EvidenceRecord[];
  localContextAvailable: boolean;
  selectedDataRequestCount: number;
}): BriefDecisionStateRow[] {
  const { brief, localContextAvailable, selectedDataRequestCount } = input;
  const burdenReadiness = getNationalBurdenReadiness(brief.burden_findings.length);
  const evidenceReadiness = getEvidenceParameterReadiness(input.evidence, brief.scenario?.input ?? null);
  return [
    { label: "Burden estimates", status: burdenReadiness.briefStatus },
    { label: "Scenario arithmetic", status: brief.scenario ? "Planning assumptions" : "No applied scenario" },
    { label: "Evidence parameter", status: evidenceReadiness.status },
    {
      label: "Local context",
      status: brief.local_context.length > 0
        ? `${brief.local_context.length} included`
        : localContextAvailable ? "Available, not selected" : "Not selected"
    },
    {
      label: "Data requests",
      status: selectedDataRequestCount > 0 ? `${selectedDataRequestCount} selected` : "None selected"
    }
  ];
}
