import type { ConditionAdapter } from "@diagnostic-odyssey/condition-adapters";

/**
 * What a condition adapter can honestly claim (issue #27).
 *
 * `carries_over`  the module is condition-independent and works unchanged for this adapter;
 * `available`     reviewed, released estimates exist for this output;
 * `unavailable`   no reviewed estimate exists, and none may be borrowed from another condition.
 */
export type CompatibilityState = "carries_over" | "available" | "unavailable";

export interface CompatibilityRow {
  readonly id: string;
  readonly label: string;
  readonly state: CompatibilityState;
  readonly note: string;
}

export interface ConditionCompatibility {
  readonly conditionLabel: string;
  readonly reusableModules: readonly CompatibilityRow[];
  readonly burdenOutputs: readonly CompatibilityRow[];
}

const BURDEN_DOMAIN_LABELS: Readonly<Record<string, string>> = Object.freeze({
  "economic-healthcare": "Medical spending and service use",
  "healthcare-work-admin": "Administrative and paperwork time",
  "mental-human": "Mental health and distress",
  "work-function": "Work and function"
});

/** Outputs no edition has a reviewed estimate for; named so their absence is explicit, never implied. */
const UNBRIDGED_OUTPUTS: readonly { id: string; label: string }[] = Object.freeze([
  { id: "payer-composition", label: "Payer and source-of-payment composition" },
  { id: "delayed-recognition-cost", label: "Cost of delayed recognition" }
]);

const UNAVAILABLE_NOTE = "No reviewed estimate. Stays unavailable; nothing is borrowed from another condition.";

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/**
 * Describe module reuse and output availability for one adapter.
 *
 * @param releasedMeasuresByDomain reviewed-and-released measure counts keyed by burden domain id.
 *   Omit for an adapter with no reviewed bundle: every burden output is then unavailable.
 */
export function describeConditionCompatibility(
  adapter: ConditionAdapter,
  releasedMeasuresByDomain: Readonly<Record<string, number>> = {}
): ConditionCompatibility {
  const reusableModules: CompatibilityRow[] = [
    {
      id: "condition-context",
      label: "Condition context and pathway",
      state: "carries_over",
      note: `Adapter-defined: ${plural(adapter.pathway_steps.length, "pathway step")} (${adapter.pathway_steps.map(step => step.label).join(", ")}).`
    },
    {
      id: "evidence-ledger",
      label: "Evidence ledger",
      state: "carries_over",
      note: "Same review, admissibility and pathway-step gates; it starts empty until records are approved."
    },
    {
      id: "scenario-schema",
      label: "Scenario schema and planning arithmetic",
      state: "carries_over",
      note: "Deterministic reach, capacity and resource arithmetic takes no condition-specific input."
    },
    {
      id: "data-requests",
      label: "Data requests",
      state: "carries_over",
      note: "Structured operational requests are generated from scenario assumptions, not from burden estimates."
    },
    {
      id: "local-context",
      label: "Local context",
      state: "carries_over",
      note: "Shortage and access indicators describe a geography, not a condition, and never imply local prevalence."
    },
    {
      id: "planning-brief",
      label: "Planning Brief",
      state: "carries_over",
      note: "Assembles with an empty burden section; the Known · Assumed · Unknown structure is unchanged."
    }
  ];

  const domainRows: CompatibilityRow[] = adapter.burden_domain_ids.map(domainId => {
    const released = releasedMeasuresByDomain[domainId] ?? 0;
    return {
      id: domainId,
      label: BURDEN_DOMAIN_LABELS[domainId] ?? domainId,
      state: released > 0 ? "available" : "unavailable",
      note: released > 0 ? `${plural(released, "reviewed measure")} released.` : UNAVAILABLE_NOTE
    };
  });

  const unbridgedRows: CompatibilityRow[] = UNBRIDGED_OUTPUTS.map(output => ({
    id: output.id,
    label: output.label,
    state: "unavailable",
    note: UNAVAILABLE_NOTE
  }));

  return {
    conditionLabel: adapter.label,
    reusableModules,
    burdenOutputs: [...domainRows, ...unbridgedRows]
  };
}
