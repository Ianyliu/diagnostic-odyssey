import { Link } from "react-router-dom";
import { LandingJourney } from "../../components/LandingJourney";
import { StrategyTeaserSandbox } from "../../components/StrategyTeaserSandbox";
import { BriefFinale, HeadlineFigures, useReviewed } from "./shared";

/**
 * Restored: the Strategic Atlas homepage of 23–24 November 2026 (a839a6a, 706e56d), which never reached
 * production. Its order and first screen are kept. Its figures, route and calculator are today's.
 */
export function MidnightHome({ advisorAvailable }: { advisorAvailable: boolean }) {
  const { measureCount, localCount } = useReviewed();
  return (
    <div className="dh dh-midnight">
      <section className="dh-hero ink" aria-labelledby="overview-title">
        <div className="dh-inner">
          <p className="dh-eyebrow">Edition 01 · Long COVID (U.S.) · West Virginia</p>
          <h1 id="overview-title">See the burden. <em>Find the leverage.</em></h1>
          <p className="dh-sub">Understand the hidden burden of illness. Investigate local conditions and plan a feasible response, with reviewed evidence and assumptions kept apart.</p>
          <div className="dh-actions">
            <Link className="button" to="/burden">Explore the burden</Link>
            <Link className="dh-ghost" to="/pilot">Open Strategy Lab</Link>
            {advisorAvailable && <Link className="dh-ghost" to="/advisor">Strategy AI</Link>}
          </div>
          <LandingJourney />
          <p className="dh-sources"><span>Grounded in <strong>AHRQ MEPS</strong>, <strong>HRSA</strong> and <strong>Census ACS</strong></span><span>National burden, local access and pilot assumptions are never blended</span></p>
        </div>
      </section>

      <div className="dh-inner dh-sandbox"><StrategyTeaserSandbox /></div>

      <section className="dh-inner dh-section" aria-labelledby="dh-lenses">
        <h2 id="dh-lenses">National reality. Local ground.</h2>
        <div className="dh-lenses">
          <Link to="/burden">
            <span>AHRQ MEPS, U.S. national</span>
            <strong>{measureCount || "—"}</strong>
            <b>Reviewed burden measures</b>
            <p>Medical spending, healthcare use, administrative time and distress. Work-loss measures are not available.</p>
          </Link>
          <Link to="/local-context">
            <span>HRSA and Census ACS, West Virginia</span>
            <strong>{localCount || "—"}</strong>
            <b>Local access indicators</b>
            <p>Shortage designations, insurance, broadband, poverty and vehicle access. They are conditions, not Long COVID prevalence.</p>
          </Link>
        </div>
        <HeadlineFigures />
      </section>

      <BriefFinale title="Leave with a defensible brief.">Reviewed measures, selected local conditions, explicit pilot numbers and open requests, carried in one export.</BriefFinale>
    </div>
  );
}
