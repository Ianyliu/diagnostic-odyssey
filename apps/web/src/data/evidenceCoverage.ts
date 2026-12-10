import { canExportEstimate, type ArtifactBundle } from "@diagnostic-odyssey/contracts";
import type { ConditionAdapter } from "@diagnostic-odyssey/condition-adapters";
import { BURDEN_DOMAIN_ROUTES } from "./commandPalette.ts";

/**
 * Evidence coverage: what has been catalogued, by burden domain and by pathway step.
 * An empty cell means nothing reviewed is catalogued there. It never means nothing is known.
 */
export interface CoverageCell {
  readonly columnId: string;
  readonly count: number;
}

export interface CoverageRow {
  readonly id: string;
  readonly label: string;
  /** Where the analyst can inspect, or start filling, this row. */
  readonly to: string;
  readonly cells: readonly CoverageCell[];
}

export interface CoverageSection {
  readonly id: "burden" | "intervention";
  readonly title: string;
  readonly columns: readonly { readonly id: string; readonly label: string; readonly hint: string }[];
  readonly rows: readonly CoverageRow[];
}

const DOMAIN_LABELS: Readonly<Record<string, string>> = {
  "economic-healthcare": "Medical spending and service use",
  "healthcare-work-admin": "Administrative and paperwork time",
  "mental-human": "Mental health and distress",
  "work-function": "Work and function"
};

/** Domains the product has a place for, in display order, whether or not the bundle populates them. */
const DOMAIN_ORDER = ["economic-healthcare", "healthcare-work-admin", "mental-human", "work-function"] as const;

export function describeEvidenceCoverage(bundle: ArtifactBundle, adapter: ConditionAdapter): CoverageSection[] {
  const byDomain = new Map(bundle.burden_domains.map(domain => [domain.domain_id, domain]));
  const domainIds = [...DOMAIN_ORDER, ...bundle.burden_domains.map(domain => domain.domain_id).filter(id => !DOMAIN_ORDER.includes(id as never))];

  const burdenRows: CoverageRow[] = domainIds.map(id => {
    const released = (byDomain.get(id)?.measures ?? []).filter(canExportEstimate);
    return {
      id,
      label: DOMAIN_LABELS[id] ?? byDomain.get(id)?.label ?? id,
      to: BURDEN_DOMAIN_ROUTES[id] ?? "/burden",
      cells: [
        { columnId: "estimates", count: released.length },
        { columnId: "intervals", count: released.filter(estimate => estimate.interval_low !== null && estimate.interval_high !== null).length },
        { columnId: "ranges", count: released.filter(estimate => estimate.distribution_summary !== undefined).length }
      ]
    };
  });

  const approved = bundle.evidence.filter(record => record.reviewer_status === "approved");
  const interventionRows: CoverageRow[] = adapter.pathway_steps.map(step => ({
    id: step.id,
    label: step.label,
    to: "/synthesis",
    cells: [
      { columnId: "approved", count: approved.filter(record => record.pathway_step === step.id).length },
      { columnId: "pending", count: bundle.evidence.filter(record => record.reviewer_status !== "approved" && record.pathway_step === step.id).length }
    ]
  }));

  return [
    {
      id: "burden",
      title: "Descriptive burden, by domain",
      columns: [
        { id: "estimates", label: "Reviewed estimates", hint: "Released national estimates" },
        { id: "intervals", label: "With interval", hint: "Estimates published with a confidence interval" },
        { id: "ranges", label: "Typical range", hint: "Estimates with a reviewed distribution summary" }
      ],
      rows: burdenRows
    },
    {
      id: "intervention",
      title: "Intervention effects, by pathway step",
      columns: [
        { id: "approved", label: "Approved records", hint: "Reviewer-approved intervention-effect records" },
        { id: "pending", label: "Awaiting review", hint: "Loaded records not yet approved" }
      ],
      rows: interventionRows
    }
  ];
}
