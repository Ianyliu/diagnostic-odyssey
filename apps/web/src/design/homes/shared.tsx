import { Link } from "react-router-dom";
import { canExportEstimate, type Estimate } from "@diagnostic-odyssey/contracts";
import { useArtifact } from "../../data/ArtifactContext";
import { formatEstimateInterval, formatEstimateValue } from "../../data/formatEstimateValue";
import { selectHeadlineFindings } from "../../data/headlineFindings";

/** Every homepage quotes the same reviewed records, through the same release gate, with their intervals. */
export function useReviewed() {
  const { bundle, localContext, localContextStatus } = useArtifact();
  const measures = bundle?.burden_domains.flatMap(domain => domain.measures).filter(canExportEstimate) ?? [];
  return {
    headlines: bundle ? selectHeadlineFindings(bundle) : [],
    measureCount: measures.length,
    localCount: localContextStatus === "loaded" ? localContext?.indicators.length ?? 0 : 0,
    measure: (id: string): Estimate | undefined => measures.find(item => item.estimate_id === id)
  };
}

/** The label that follows says "hours per person", so the figure is the number alone. */
export function figureOf(estimate: Estimate): string {
  return estimate.unit === "hours/person/year" && typeof estimate.value === "number"
    ? estimate.value.toLocaleString("en-US", { maximumFractionDigits: 1 })
    : formatEstimateValue(estimate);
}

export const measureLink = (estimate: Estimate): string => `/burden#burden-measure-${estimate.estimate_id}`;

/** Four reviewed national figures, each with its interval and a way to its record. */
export function HeadlineFigures() {
  const { headlines } = useReviewed();
  if (headlines.length === 0) return null;
  return (
    <div className="dh-figures">
      <ul>
        {headlines.map(({ spec, estimate }) => (
          <li key={spec.estimateId}>
            <Link to={measureLink(estimate)}><strong>{figureOf(estimate)}</strong></Link>
            <span>{spec.label(estimate)}</span>
            <small>{formatEstimateInterval(estimate)}</small>
          </li>
        ))}
      </ul>
      <p>National survey estimates (AHRQ MEPS, 2024). They describe a group. They are not costs caused by Long COVID, and not figures for West Virginia.</p>
    </div>
  );
}

export function PaperFan() {
  return (
    <div className="dh-fan" aria-hidden="true">
      <span /><span />
      <span><i className="is-mark" /><i className="is-title" /><i /><i className="is-short" /><i className="is-solid" /><i className="is-dashed" /><i className="is-dotted" /></span>
    </div>
  );
}

export function BriefFinale({ title, children }: { title: string; children: string }) {
  return (
    <section className="dh-finale ink" aria-labelledby="dh-finale-title">
      <div className="dh-inner">
        <div>
          <h2 id="dh-finale-title">{title}</h2>
          <p>{children}</p>
          <div className="dh-actions">
            <Link className="button" to="/brief">Open the Planning Brief</Link>
            <Link className="dh-quiet" to="/evidence">What the evidence cannot say</Link>
          </div>
        </div>
        <PaperFan />
      </div>
    </section>
  );
}
