import { useState } from "react";
import { Link } from "react-router-dom";
import {
  canDisplayDistributionSummary,
  canExportEstimate,
  type Estimate
} from "@diagnostic-odyssey/contracts";
import {
  formatEstimateInterval,
  formatEstimateValue,
  formatIntervalLabel
} from "../data/formatEstimateValue";
import { formatReleaseStatusLabel } from "../data/presentationLabels";
import { getBurdenScaleDomain } from "../data/metricGeometry";
import { flagTargetForEstimate } from "../data/mismatchFlags";
import { isEligibleNationalFinding } from "../data/nationalFindingRequests";
import { DetailDrawer } from "./DetailDrawer";
import { DistributionSummaryFigure } from "./DistributionSummaryText";
import { FlagMismatchDisclosure } from "./FlagMismatch";
import { MetricVisual } from "./MetricVisual";
import { ProvenanceGraph } from "./ProvenanceGraph";
import { EstimateFigure, useUncertaintyLens } from "./UncertaintyLens";

function EstimateIntervalText({ estimate }: { estimate: Estimate }) {
  if (!canExportEstimate(estimate)) return null;

  const interval = formatEstimateInterval(estimate);
  const accessibleInterval = interval
    .replace(/^(\d+(?:\.\d+)?)% CI\s*/, "$1% confidence interval: ")
    .replace(/^CI\s*/, "Confidence interval: ");

  return (
    <small className="measure-interval">
      <span aria-hidden="true">{interval}</span>
      <span className="sr-only">{accessibleInterval}</span>
    </small>
  );
}

export function EstimateProvenanceDetails({ estimate: activeEstimate }: { estimate: Estimate }) {
  const released = canExportEstimate(activeEstimate);
  return (
    <>
      <div className="atlas-drawer-stat">
        <strong>
          {canDisplayDistributionSummary(activeEstimate)
            ? <DistributionSummaryFigure estimate={activeEstimate} />
            : released || activeEstimate.value === null ? formatEstimateValue(activeEstimate) : "Not released"}
        </strong>
        {released && <span>{formatEstimateInterval(activeEstimate)}</span>}
      </div>

      <ProvenanceGraph estimate={activeEstimate} />

      <dl className="atlas-drawer-list">
        <div>
          <dt>Allowed interpretation</dt>
          <dd>{activeEstimate.allowed_interpretation}</dd>
        </div>
        {activeEstimate.prohibited_interpretation.length > 0 && (
          <div>
            <dt>Not supported</dt>
            <dd>
              <ul className="atlas-compact-list">
                {activeEstimate.prohibited_interpretation.map(item => <li key={item}>{item}</li>)}
              </ul>
            </dd>
          </div>
        )}
        <div>
          <dt>Population / universe</dt>
          <dd>{activeEstimate.universe}</dd>
        </div>
        <div>
          <dt>Denominator</dt>
          <dd>{activeEstimate.denominator}</dd>
        </div>
        <div>
          <dt>System boundary</dt>
          <dd>{activeEstimate.system_boundary}</dd>
        </div>
        <div>
          <dt>Source</dt>
          <dd>{activeEstimate.source_ref}</dd>
        </div>
        {activeEstimate.source_locator && (
          <div>
            <dt>Source locator</dt>
            <dd>{activeEstimate.source_locator}</dd>
          </div>
        )}
        <div>
          <dt>Release status</dt>
          <dd>{formatReleaseStatusLabel(activeEstimate.release_status)}</dd>
        </div>
        {activeEstimate.statistics_method && (
          <div>
            <dt>Statistical method</dt>
            <dd>{activeEstimate.statistics_method}</dd>
          </div>
        )}
        {activeEstimate.weight_variable && (
          <div>
            <dt>Weight variable</dt>
            <dd>{activeEstimate.weight_variable}</dd>
          </div>
        )}
        {activeEstimate.limitations.length > 0 && (
          <div>
            <dt>Limitations</dt>
            <dd>{activeEstimate.limitations.join(" ")}</dd>
          </div>
        )}
      </dl>
    </>
  );
}

/**
 * With the uncertainty lens on, the band is the confidence interval of the mean, as for every other
 * measure; otherwise a skewed measure shows its descriptive 25th–75th range.
 */
function IntervalBar({ estimate, estimates, lensOn }: { estimate: Estimate; estimates: Estimate[]; lensOn: boolean }) {
  if (!canExportEstimate(estimate) || typeof estimate.value !== "number") return null;
  const iqrBand = estimate.distribution_summary !== undefined && !lensOn;
  return (
    <MetricVisual
      label={estimate.label}
      value={estimate.value}
      unit={estimate.unit}
      low={iqrBand ? estimate.distribution_summary?.p25 ?? null : estimate.interval_low}
      high={iqrBand ? estimate.distribution_summary?.p75 ?? null : estimate.interval_high}
      intervalLabel={iqrBand ? "IQR (25th–75th percentile)" : formatIntervalLabel(estimate.interval_type)}
      intervalStyle={iqrBand ? "range" : "confidence"}
      pointLabel={estimate.distribution_summary ? "Survey mean" : "Point estimate"}
      scaleDomain={getBurdenScaleDomain(estimate, estimates)}
      standaloneNote={`Standalone ${estimate.unit} measure · no cross-row comparison bar`}
      compact
    />
  );
}

export function BurdenMeasureList({
  estimates,
  focusedId,
  onFocus
}: {
  estimates: Estimate[];
  focusedId?: string | null;
  onFocus?: (estimateId: string) => void;
}) {
  const [activeEstimate, setActiveEstimate] = useState<Estimate | null>(null);
  const { on: lensOn } = useUncertaintyLens();
  const parentLabels = new Map(estimates.map(estimate => [estimate.measure_id, estimate.label]));

  const openProvenance = (estimate: Estimate, trigger: HTMLButtonElement) => {
    trigger.focus({ preventScroll: true });
    setActiveEstimate(estimate);
  };

  return (
    <>
      <div className="measure-list burden-measure-list">
        {estimates.map(estimate => {
          const reviewed = canExportEstimate(estimate);
          const parentLabel = estimate.component_of_measure_id
            ? parentLabels.get(estimate.component_of_measure_id)
            : null;
          const focused = focusedId === estimate.estimate_id;
          const showDetail = !onFocus || focused;
          // On the ledger the bar stays in its row, so intervals can be compared without opening anything.
          const barInRow = onFocus !== undefined && reviewed && getBurdenScaleDomain(estimate, estimates) !== null;
          const titleId = `burden-measure-${estimate.estimate_id}`;
          const detailId = `${titleId}-details`;

          return (
            <article
              className={`measure burden-measure-row atlas-metric-row${onFocus ? " is-compact" : ""}${focused ? " is-inspected" : ""}`}
              aria-labelledby={titleId}
              key={estimate.estimate_id}
            >
              <div className="burden-measure-summary">
                <h3 id={titleId}>{estimate.label}</h3>
                {estimate.component_of_measure_id && (
                  <span className="component-note">
                    Nested inside {parentLabel ?? "parent total"} · do not add.
                  </span>
                )}
                {onFocus ? (
                  <button
                    type="button"
                    className="atlas-detail-trigger"
                    aria-expanded={focused}
                    aria-controls={detailId}
                    aria-label={`${focused ? "Hide" : "Show"} details for ${estimate.label}`}
                    onClick={() => onFocus(estimate.estimate_id)}
                  >
                    {focused ? "Hide details −" : "Details +"}
                  </button>
                ) : (
                  <button type="button" className="atlas-detail-trigger" onClick={event => openProvenance(estimate, event.currentTarget)}>
                    Provenance &amp; 95% CI ↗
                  </button>
                )}
              </div>

              <div className="measure-value">
                <div className="atlas-measure-figure">
                  {canDisplayDistributionSummary(estimate)
                    ? <DistributionSummaryFigure estimate={estimate} />
                    : reviewed
                      ? <EstimateFigure estimate={estimate} point={formatEstimateValue(estimate)} />
                      : estimate.value === null ? formatEstimateValue(estimate) : "Not released"}
                </div>
                <EstimateIntervalText estimate={estimate} />
                {barInRow && <IntervalBar estimate={estimate} estimates={estimates} lensOn={lensOn} />}
                {!reviewed && (
                  <small className="measure-release-status">
                    {formatReleaseStatusLabel(estimate.release_status)}
                  </small>
                )}
              </div>
              <div className="burden-measure-detail" id={detailId} hidden={!showDetail}>
                {showDetail && (
                  <>
                    {onFocus && <p>{estimate.allowed_interpretation}</p>}
                    {!barInRow && <IntervalBar estimate={estimate} estimates={estimates} lensOn={lensOn} />}
                    {reviewed && estimate.distribution_summary && (
                      <small className="metric-skew-note">
                        {estimate.value !== null && estimate.value >= estimate.distribution_summary.p25 && estimate.value <= estimate.distribution_summary.p75
                          ? "The survey mean falls within the interquartile range."
                          : "The survey mean falls outside the interquartile range."}{" "}
                        The 25th–75th percentile range describes the middle half of responses. The confidence interval describes sampling uncertainty in the mean.
                      </small>
                    )}
                    {onFocus && (
                      <button type="button" className="atlas-detail-trigger" onClick={event => openProvenance(estimate, event.currentTarget)}>
                        Provenance &amp; 95% CI ↗
                      </button>
                    )}
                    {isEligibleNationalFinding(estimate) && (
                      // Quiet contextual link to the feature's one home; it preselects and never creates.
                      <Link
                        className="text-button national-finding-request-link"
                        to={`/data-requests?finding=${encodeURIComponent(estimate.estimate_id)}#national-finding-picker`}
                      >
                        Plan a local data request from this finding
                      </Link>
                    )}
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <DetailDrawer
        open={activeEstimate !== null}
        eyebrow="Where this measure comes from"
        title={activeEstimate?.label ?? ""}
        onClose={() => setActiveEstimate(null)}
      >
        {activeEstimate && (
          <>
            <EstimateProvenanceDetails estimate={activeEstimate} />
            <FlagMismatchDisclosure target={flagTargetForEstimate(activeEstimate)} />
          </>
        )}
      </DetailDrawer>
    </>
  );
}
