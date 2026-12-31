import type { ArtifactBundle, LocalContextRecord } from "@diagnostic-odyssey/contracts";
import { formatEstimateInterval, formatEstimateValue } from "../data/formatEstimateValue.ts";
import { formatLocalContextValue } from "../data/formatLocalContextValue.ts";
import { selectHeadlineFindings } from "../data/headlineFindings.ts";

/**
 * What the commitment may cite as known: reviewed records only, quoted with their interval, source and
 * reading rule. They say why the question matters. No lab calculation reads them.
 */
export interface KnownFact {
  readonly id: string;
  readonly text: string;
  readonly source: string;
  readonly caution: string;
  readonly to: string;
}

const POPULATION = "meps24-current-long-covid-population";

export function knownFacts(bundle: ArtifactBundle | null, local: LocalContextRecord | null): KnownFact[] {
  const facts: KnownFact[] = [];
  const headline = bundle ? selectHeadlineFindings(bundle).find(item => item.estimate.estimate_id === POPULATION) : undefined;
  if (headline) {
    const { estimate, spec } = headline;
    facts.push({
      id: estimate.estimate_id,
      text: `${formatEstimateValue(estimate)} ${spec.label(estimate)} (${formatEstimateInterval(estimate)})`,
      source: `${estimate.source_ref}, ${estimate.artifact_version}`,
      caution: "A national estimate. It is not the number eligible here.",
      to: `/burden#burden-measure-${estimate.estimate_id}`
    });
  }
  // Only the record the analyst chose with "Use in Strategy Lab"; the application has already checked it.
  if (local && local.value !== null) {
    facts.push({
      id: local.indicator_id,
      text: `${local.label}, ${local.geography_name}: ${formatLocalContextValue(local)}`,
      source: `${local.source_ref}, ${local.observation_as_of_date ?? local.source_release_vintage}`,
      caution: local.allowed_interpretation,
      to: "/local-context"
    });
  }
  return facts;
}
