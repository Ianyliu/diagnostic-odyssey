import { canExportEstimate, type ArtifactBundle, type Estimate } from "@diagnostic-odyssey/contracts";

/**
 * Payer lens over what the reviewed release actually contains: total all-cause spending and its
 * nested out-of-pocket component. Every other source of payment is not broken out in this release
 * (issue #31), so the remainder is labelled as unsplit rather than attributed to any payer.
 */
export interface PayerLensPair {
  readonly id: "total" | "per-person";
  readonly label: string;
  readonly total: Estimate;
  readonly outOfPocket: Estimate;
  /**
   * Out-of-pocket point estimate divided by the total point estimate, for bar geometry and an
   * approximate share. It is a ratio of two reviewed point estimates with no interval of its own.
   */
  readonly pointShare: number;
}

export type PayerLens =
  | { readonly status: "available"; readonly pairs: readonly PayerLensPair[] }
  | { readonly status: "unavailable"; readonly reason: string };

const PAIRS = [
  { id: "total", label: "All adults in the cohort, per year", total: "gross-all-cause-spending-total", outOfPocket: "out-of-pocket-spending-total" },
  { id: "per-person", label: "Per person, per year", total: "gross-all-cause-spending-mean", outOfPocket: "out-of-pocket-spending-mean" }
] as const;

export function describePayerLens(bundle: ArtifactBundle): PayerLens {
  const measures = new Map(bundle.burden_domains.flatMap(domain => domain.measures).map(estimate => [estimate.measure_id, estimate]));
  const pairs: PayerLensPair[] = [];
  for (const spec of PAIRS) {
    const total = measures.get(spec.total);
    const outOfPocket = measures.get(spec.outOfPocket);
    if (!total || !outOfPocket || !canExportEstimate(total) || !canExportEstimate(outOfPocket)) continue;
    if (total.value === null || outOfPocket.value === null || !(total.value > 0)) continue;
    // Only a component the artifact itself declares as nested in this total may be drawn inside it.
    if (outOfPocket.component_of_measure_id !== total.measure_id) continue;
    if (outOfPocket.value < 0 || outOfPocket.value > total.value) continue;
    pairs.push({ id: spec.id, label: spec.label, total, outOfPocket, pointShare: outOfPocket.value / total.value });
  }
  return pairs.length > 0
    ? { status: "available", pairs }
    : { status: "unavailable", reason: "No reviewed spending total with a nested out-of-pocket component is released." };
}
