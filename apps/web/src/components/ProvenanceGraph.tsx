import type { Estimate } from "@diagnostic-odyssey/contracts";
import { canExportEstimate } from "@diagnostic-odyssey/contracts";
import { useArtifact } from "../data/ArtifactContext";
import { formatEstimateInterval, formatEstimateValue } from "../data/formatEstimateValue";
import { formatReleaseStatusLabel } from "../data/presentationLabels";
import "./ProvenanceGraph.css";

interface LineageNode {
  readonly id: string;
  readonly kicker: string;
  readonly title: string;
  readonly facts: readonly (readonly [string, string])[];
  readonly href?: string;
}

const count = new Intl.NumberFormat("en-US");

function fact(label: string, value: string | number | null | undefined): readonly [string, string] | null {
  if (value === null || value === undefined || value === "") return null;
  return [label, typeof value === "number" ? count.format(value) : value];
}

/**
 * Lineage of one estimate, from where it is used back to the source release, read from fields the
 * reviewed artifact already carries. Nothing is inferred: a field the artifact does not record is
 * simply not shown.
 */
export function ProvenanceGraph({ estimate }: { estimate: Estimate }) {
  const { bundle } = useArtifact();
  if (!bundle) return null;
  const source = bundle.sources.find(candidate => candidate.source_ref === estimate.source_ref);
  const exportable = canExportEstimate(estimate);
  const compact = (rows: readonly (readonly [string, string] | null)[]) =>
    rows.filter((row): row is readonly [string, string] => row !== null);

  const nodes: LineageNode[] = [
    {
      id: "use",
      kicker: "Where it is used",
      title: exportable ? "Planning Brief · reviewed national finding" : "Not carried into the Planning Brief",
      facts: compact([
        fact("Release state", formatReleaseStatusLabel(estimate.release_status)),
        fact("Allowed reading", estimate.allowed_interpretation)
      ])
    },
    {
      id: "estimate",
      kicker: "Estimate",
      title: `${estimate.label}: ${exportable || estimate.value === null ? formatEstimateValue(estimate) : "Not released"}`,
      facts: compact([
        exportable ? fact("Interval", formatEstimateInterval(estimate)) : null,
        fact("Unit", estimate.unit),
        fact("Estimate id", estimate.estimate_id)
      ])
    },
    {
      id: "method",
      kicker: "Method",
      title: estimate.statistics_method ?? "Statistical method not recorded",
      facts: compact([
        fact("Interval method", estimate.interval_type),
        fact("Weight", estimate.weight_variable),
        fact("Variance strata", estimate.variance_stratum_variable),
        fact("Variance units", estimate.variance_psu_variable),
        fact("Degrees of freedom", estimate.ci_degrees_of_freedom)
      ])
    },
    {
      id: "sample",
      kicker: "Who was measured",
      title: estimate.universe,
      facts: compact([
        fact("Cohort", estimate.cohort_definition),
        fact("Denominator", estimate.denominator),
        fact("Respondents (unweighted)", estimate.unweighted_n),
        fact("Boundary", estimate.system_boundary)
      ])
    },
    {
      id: "source",
      kicker: "Source release",
      title: source ? `${source.source_name} (${source.release_year})` : estimate.source_ref,
      facts: compact([
        fact("Locator", estimate.source_locator ?? source?.locator),
        fact("Source reference", estimate.source_ref)
      ]),
      ...(source?.official_url ? { href: source.official_url } : {})
    },
    {
      id: "artifact",
      kicker: "Reviewed artifact",
      title: bundle.manifest.artifact_version,
      facts: compact([
        fact("Generated", bundle.manifest.generated_at),
        fact("Code commit", bundle.manifest.code_commit),
        fact("Run", bundle.manifest.run_id)
      ])
    }
  ];

  return (
    <section className="provenance-graph" aria-label={`Lineage of ${estimate.label}`}>
      <p className="visual-kicker">LINEAGE</p>
      <ol>
        {nodes.map(node => (
          <li key={node.id} className={`provenance-node is-${node.id}`}>
            <span className="provenance-node-mark" aria-hidden="true" />
            <details open={node.id === "estimate" || node.id === "source"}>
              <summary>
                <span className="provenance-node-kicker">{node.kicker}</span>
                <strong>{node.title}</strong>
              </summary>
              {node.facts.length > 0 && (
                <dl>
                  {node.facts.map(([label, value]) => (
                    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                  ))}
                </dl>
              )}
              {node.href && (
                <a className="text-button" href={node.href} target="_blank" rel="noopener noreferrer">Open the publisher's page ↗</a>
              )}
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}
