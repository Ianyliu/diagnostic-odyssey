import {
  canDisplayDistributionSummary,
  type Estimate
} from "@diagnostic-odyssey/contracts";
import { formatEstimateValue, formatNativeValue } from "../data/formatEstimateValue";
import { EstimateFigure, useUncertaintyLens } from "./UncertaintyLens";

export function DistributionSummaryText({estimate}: {estimate: Estimate}) {
  if (!canDisplayDistributionSummary(estimate)) return null;

  const summary = estimate.distribution_summary;
  if (!summary) return null;

  return <span className="distribution-summary">
    <span className="distribution-mean"><strong>Mean:</strong> {formatNativeValue(estimate.value as number, estimate.unit)}</span>
    <span className="distribution-range">
      <strong>Typical Range (25th–75th percentile):</strong>{" "}
      {formatNativeValue(summary.p25, estimate.unit)}–{formatNativeValue(summary.p75, estimate.unit)}
    </span>
    <span className="distribution-median"><strong>Median:</strong> {formatNativeValue(summary.p50, estimate.unit)}</span>
  </span>;
}

/**
 * A skewed measure's headline figure. With the uncertainty lens off it is the mean, typical range and
 * median as before. With the lens on it leads, like every other reviewed estimate, with the published
 * confidence interval of the mean; the median and 25th–75th percentile stay on screen beneath it,
 * labelled as the descriptive spread of responses, which is not uncertainty in the mean. Emphasis only:
 * no value is recomputed.
 */
export function DistributionSummaryFigure({estimate}: {estimate: Estimate}) {
  const { on } = useUncertaintyLens();
  if (!on) return <DistributionSummaryText estimate={estimate} />;
  if (!canDisplayDistributionSummary(estimate)) return null;
  const summary = estimate.distribution_summary;
  if (!summary) return null;

  return <span className="lens-distribution">
    <EstimateFigure estimate={estimate} point={formatEstimateValue(estimate)} />
    <span className="distribution-descriptive">
      <strong>Spread of responses (descriptive, not uncertainty in the mean):</strong>{" "}
      median {formatNativeValue(summary.p50, estimate.unit)} · 25th–75th percentile{" "}
      {formatNativeValue(summary.p25, estimate.unit)}–{formatNativeValue(summary.p75, estimate.unit)}
    </span>
  </span>;
}
