import type { ConditionAdapter } from "@diagnostic-odyssey/condition-adapters";
import type { ConditionCompatibility } from "./conditionCompatibility.ts";

/**
 * Edition onboarding checklist: the gates a condition must pass to become a live edition, each
 * answered from the adapter and the released data. It is a list of gates, not a score.
 */
export interface ReadinessStep {
  readonly id: string;
  readonly label: string;
  readonly done: boolean;
  /** Optional steps never block going live. */
  readonly required: boolean;
  readonly detail: string;
}

export interface EditionReadiness {
  readonly steps: readonly ReadinessStep[];
  readonly requiredDone: number;
  readonly requiredTotal: number;
}

export function describeEditionReadiness(
  adapter: ConditionAdapter,
  compatibility: ConditionCompatibility,
  approvedEvidenceCount = 0
): EditionReadiness {
  const domainRows = compatibility.burdenOutputs.filter(row => adapter.burden_domain_ids.includes(row.id));
  const availableDomains = domainRows.filter(row => row.state === "available").length;
  const steps: ReadinessStep[] = [
    {
      id: "cohort",
      label: "Cohort definition reviewed",
      done: adapter.supported_age_ranges.length > 0,
      required: true,
      detail: adapter.supported_age_ranges.length > 0
        ? `Reference cohort covers ages ${adapter.supported_age_ranges.join(", ")}.`
        : "No reviewed population or age range yet. A public survey source with a defensible case definition is needed."
    },
    {
      id: "pathway",
      label: "Care pathway steps defined",
      done: adapter.pathway_steps.length >= 2,
      required: true,
      detail: adapter.pathway_steps.length >= 2
        ? `${adapter.pathway_steps.length} steps: ${adapter.pathway_steps.map(step => step.label).join(", ")}.`
        : `Only ${adapter.pathway_steps.length} placeholder step so far; scenarios need a named step and mechanism to target.`
    },
    {
      id: "burden",
      label: "National burden estimates released",
      done: availableDomains > 0,
      required: true,
      detail: `${availableDomains} of ${domainRows.length} burden domains have reviewed, released estimates.`
    },
    {
      id: "local",
      label: "Local context available",
      done: true,
      required: true,
      detail: "Reused as is: shortage and access indicators describe a geography, not a condition."
    },
    {
      id: "review",
      label: "Independent scientific review and promotion",
      done: adapter.compatibility_status === "reference_implementation",
      required: true,
      detail: adapter.compatibility_status === "reference_implementation"
        ? "Promoted through the candidate, review and promotion workflow."
        : "Not started. Candidates stay outside the app's reviewed release until promoted."
    },
    {
      id: "evidence",
      label: "Approved intervention-effect evidence",
      done: approvedEvidenceCount > 0,
      required: false,
      detail: approvedEvidenceCount > 0
        ? `${approvedEvidenceCount} approved record${approvedEvidenceCount === 1 ? "" : "s"}.`
        : "Optional. Without it, scenarios stay assumption-based, as in the live edition."
    }
  ];
  const required = steps.filter(step => step.required);
  return { steps, requiredDone: required.filter(step => step.done).length, requiredTotal: required.length };
}
