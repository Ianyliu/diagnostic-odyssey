import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { canDisplayDistributionSummary, canExportEstimate, type Estimate } from "@diagnostic-odyssey/contracts";
import { useEditionDrawer } from "../../components/EditionDrawerContext";
import { MetricVisual } from "../../components/MetricVisual";
import { useArtifact } from "../../data/ArtifactContext";
import { COVERAGE_CATALOG } from "../../data/coverageCatalog";
import { formatEstimateInterval } from "../../data/formatEstimateValue";
import { formatLocalContextValue } from "../../data/formatLocalContextValue";
import { SEPARATE_TIME_ID } from "../../data/headlineFindings";
import { LAB_ROUTE, labConceptsEnabled } from "../../data/labConcepts";
import type { RecordKind } from "../records";
import { LiveChannel } from "./ChannelHome";
import { MarkedPage } from "./MarkedPage";
import { LineKey } from "./StrandsFigure";
import { BriefFinale, GapList, figureOf, labelOf, measureLink, useReviewed } from "./shared";

/**
 * What the platform does, in the order a decision needs it. Each chapter opens with the line that stands
 * for its kind of information, so the first screen and the page below it speak the same language. The pilot
 * is one chapter of five: the product is the whole path.
 */
export function PlatformStory({ advisorAvailable, arrival = false }: { advisorAvailable: boolean; arrival?: boolean }) {
  const { scenario } = useArtifact();
  const { measureCount, localCount } = useReviewed();
  return (
    <div className={arrival ? "dh-story has-arrival" : "dh-story"} id="dh-story">
      {/* The picture's lines end at a page. This is the page. */}
      {arrival && scenario && (
        <section className="dh-arrival" aria-labelledby="dh-arrival">
          <header className="dh-inner">
            <h2 id="dh-arrival">Where the lines arrive</h2>
            <p>One page, written from those records. Every claim is underlined by how well it is known. Cover the guesses, and see what is left.</p>
          </header>
          <MarkedPage scenario={scenario} />
        </section>
      )}

      <Chapter kind="national" title="What is known" to="/burden" link="See every measure"
        text={`${measureCount} reviewed national estimates describe a year with Long COVID for U.S. adults ages 18–64. Each keeps its interval, its population and a note on what it cannot say.`}>
        <KnownFigures />
      </Chapter>

      <Chapter kind="local" title="What is known here" to="/local-context" link="See local context"
        text={`${localCount} statewide indicators show how hard care is to reach in West Virginia. They are never used to scale the national figures down.`}>
        <LocalFigures />
      </Chapter>

      <Chapter kind="assumed" title="What you would have to assume" to={labConceptsEnabled ? LAB_ROUTE.to : "/pilot"} link="Open Strategy Lab"
        text="Strategy Lab tests a plan against the answers you don’t have yet, and says which one to get first.">
        {scenario && <LiveChannel scenario={scenario} />}
      </Chapter>

      <Chapter kind="missing" title="What is still missing" to="/data-requests" link="Write a data request"
        text="A blank is shown as a blank. Each of these can become a data request that travels with the Brief.">
        <GapList />
      </Chapter>

      <section className="dh-inner dh-beyond" aria-label="Where it goes next">
        <div>
          <h2>Ask an AI, and keep the source</h2>
          <p>A Planning Brief can be handed to an assistant with its evidence, its assumptions and its rules attached. You choose the tool, read what goes in, and send it yourself.</p>
          <div className="dh-actions">
            <Link className="dh-quiet" to="/brief">Prepare it from the Brief</Link>
            {advisorAvailable && <Link className="dh-quiet" to="/advisor">See Strategy AI Studio</Link>}
          </div>
        </div>
        <Editions />
      </section>

      <BriefFinale title="Bring a brief that shows its gaps.">What is known, what you assume and what is still missing, on paper and clearly marked.</BriefFinale>
    </div>
  );
}

function Chapter({ kind, title, text, to, link, children }: { kind: RecordKind; title: string; text: string; to: string; link: string; children: ReactNode }) {
  return (
    <section className={`dh-inner dh-chapter is-${kind}`} aria-labelledby={`dh-chapter-${kind}`}>
      <header>
        <LineKey kind={kind} />
        <h2 id={`dh-chapter-${kind}`}>{title}</h2>
        <p>{text}</p>
        <Link className="dh-quiet" to={to}>{link}</Link>
      </header>
      <div>{children}</div>
    </section>
  );
}

/** Who it is made for. The site of October said the first two; research partners are an ambition, for the owner to confirm. */
export const PARTNERS = "health departments, Medicaid programs and research partners";

/** A round end for one measure's own scale, a little beyond its interval. */
function ownScale(estimate: Estimate) {
  if (estimate.unit === "proportion") return { min: 0, max: 1, note: "" };
  const top = Math.max(estimate.interval_high ?? 0, estimate.value ?? 0), size = 10 ** Math.floor(Math.log10(Math.max(top, 1e-9)));
  const end = [1.5, 2, 3, 5, 10].find(step => step * size >= top * 1.05) ?? 10;
  return { min: 0, max: end * size, note: "" };
}

/** The four headline estimates, each with its interval drawn and, where a mean misleads, its median. */
function KnownFigures() {
  const { headlines, measure } = useReviewed();
  const separate = measure(SEPARATE_TIME_ID);
  return (
    <>
      <ul className="dh-known">
        {headlines.map(({ spec, estimate }) => {
          const median = canDisplayDistributionSummary(estimate) ? estimate.distribution_summary?.p50 : undefined;
          return (
            <li key={spec.estimateId}>
              <Link to={measureLink(estimate)}>{figureOf(estimate)}</Link>
              <p>{labelOf(spec.label(estimate), estimate).split(";")[0]}.{median !== undefined && estimate.unit === "hours/person/year" && <> <b>Half reported {median} hours or fewer.</b></>}</p>
              <div>
                <MetricVisual compact label={estimate.label} value={estimate.value ?? 0} unit={estimate.unit} low={estimate.interval_low} high={estimate.interval_high} intervalLabel="95% CI" scaleDomain={ownScale(estimate)} />
                <small>{formatEstimateInterval(estimate)}</small>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="dh-fine">
        AHRQ MEPS, 2024: estimates from a survey, weighted to the U.S. population. Each bar has its own scale. Spending covers all causes, so it is not what Long COVID itself costs.
        {separate && canExportEstimate(separate) && <> Time on medical bills and insurance is a separate measure: {figureOf(separate)} hours on average ({formatEstimateInterval(separate)}).</>}
      </p>
    </>
  );
}

const LOCAL_LABELS: Readonly<Record<string, string>> = {
  "wv.hrsa.primary-care.designated-distinct-count": "primary care shortage designations",
  "wv.hrsa.mental-health.designated-distinct-count": "mental health shortage designations",
  "wv.acs.uninsured_pct": "of people have no health insurance",
  "wv.acs.no_vehicle_pct": "of homes have no vehicle",
  "wv.acs.broadband_pct": "of homes have broadband",
  "wv.acs.poverty_pct": "of people live below the poverty level"
};

function LocalFigures() {
  const { localContext, localContextStatus } = useArtifact();
  const shown = localContextStatus === "loaded" ? Object.keys(LOCAL_LABELS).flatMap(id => localContext?.indicators.find(record => record.indicator_id === id && typeof record.value === "number") ?? []) : [];
  if (shown.length === 0) return <p className="dh-fine">Local indicators are not available right now.</p>;
  return (
    <>
      <ul className="dh-local">
        {shown.map(record => (
          <li key={record.indicator_id}>
            <strong>{formatLocalContextValue({ ...record, margin_of_error: null })}</strong>
            <span>{LOCAL_LABELS[record.indicator_id]}</span>
            {record.margin_of_error !== null && <small>±{record.margin_of_error.toFixed(1)} points</small>}
          </li>
        ))}
      </ul>
      <p className="dh-fine">HRSA designations count areas, groups and facilities, not people. Percentages are Census ACS 2020–2024, with 90% margins. None of these count Long COVID cases.</p>
    </>
  );
}

/** One live edition and the planned ones, which hold no figures until someone independent has reviewed them. */
function Editions() {
  const { openEdition } = useEditionDrawer();
  return (
    <div>
      <h2>Built on one condition, designed for many</h2>
      <p>A new condition, state or payer view uses the same rules. It shows no figures until an independent review releases them.</p>
      <ul className="dh-editions">
        {COVERAGE_CATALOG.map(entry => (
          <li key={entry.id}>
            <button type="button" aria-haspopup="dialog" onClick={() => openEdition(entry.id)}>{entry.title}</button>
            <span>{entry.status === "live" ? "Live" : "Planned, no data yet"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
