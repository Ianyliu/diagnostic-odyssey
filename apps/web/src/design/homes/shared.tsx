import { Link } from "react-router-dom";
import { canExportEstimate, type Estimate } from "@diagnostic-odyssey/contracts";
import { useArtifact } from "../../data/ArtifactContext";
import { LAB_ROUTE, labConceptsEnabled } from "../../data/labConcepts";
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

/** Who it is for, as the October site said it. Nothing since has said it as plainly. */
export const AUDIENCE = "For state health departments and Medicaid programs planning Long COVID care navigation.";

/** The label that follows says "hours per person", so the figure is the number alone. */
export function figureOf(estimate: Estimate): string {
  return estimate.unit === "hours/person/year" && typeof estimate.value === "number"
    ? estimate.value.toLocaleString("en-US", { maximumFractionDigits: 1 })
    : formatEstimateValue(estimate);
}

/** A share needs to say of whom. */
export const labelOf = (label: string, estimate: Estimate): string => (estimate.unit === "proportion" ? `of survey respondents in this group ${label}` : label);

export const measureLink = (estimate: Estimate): string => `/burden#burden-measure-${estimate.estimate_id}`;

export function KnownLines() {
  const { headlines } = useReviewed();
  return (
    <section aria-labelledby="dh-known">
      <h2 id="dh-known">What is known</h2>
      <ul className="dh-lines is-known">
        {headlines.map(({ spec, estimate }) => (
          <li key={spec.estimateId}><Link to={measureLink(estimate)}>{figureOf(estimate)}</Link> {labelOf(spec.label(estimate), estimate)}. <small>{formatEstimateInterval(estimate)}</small></li>
        ))}
      </ul>
      <p className="dh-note">Reviewed national survey estimates, AHRQ MEPS 2024. Spending is for all causes, so it is not what Long COVID itself costs. None of these are figures for West Virginia. <Link to="/burden">Every measure</Link></p>
    </section>
  );
}

/** What no loaded record can answer. Each line leads to the page that says why. */
export function MissingLines() {
  return (
    <section aria-labelledby="dh-missing">
      <h2 id="dh-missing">What is still missing</h2>
      <ul className="dh-lines is-missing">
        <li><Link to="/burden/work">How much work it costs people.</Link> No measure of lost work has been released here.</li>
        <li><Link to="/local-context">How many people in West Virginia have it.</Link> No local estimate has been reviewed here, and the national one cannot be scaled down into one.</li>
        <li><Link to="/evidence">Whether care navigation changes any of this.</Link> No reviewed evidence of an effect is loaded.</li>
        <li><Link to={labConceptsEnabled ? LAB_ROUTE.to : "/pilot"}>How many people would come forward.</Link> Only running a pilot settles that, so agree beforehand what you will do about it.</li>
      </ul>
    </section>
  );
}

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
            <span>{labelOf(spec.label(estimate), estimate)}</span>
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
