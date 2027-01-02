import { Link } from "react-router-dom";
import { useEditionDrawer } from "../../components/EditionDrawerContext";
import { OverviewPage } from "../../pages/OverviewPage";

/**
 * Restored: the two first screens visitors saw between 24 November and 29 December 2026. "Strategic Atlas"
 * (5b81f5f) and "Stage bar" (654c92f) share one composition: a centred question, its blue italic, and three
 * curves that cross on their way to a Planning Brief. The stage bar names the product instead of the
 * condition, and adds the edition.
 *
 * The words, curves and proportions are the originals, from those commits. Everything else is today's:
 * the header, the search, the sections below, their figures and their release gates.
 */
export function AtlasHome({ edition, advisorAvailable }: { edition: "atlas" | "stage"; advisorAvailable: boolean }) {
  return <OverviewPage advisorAvailable={advisorAvailable} firstScreen={<AtlasFirstScreen edition={edition} />} />;
}

function AtlasFirstScreen({ edition }: { edition: "atlas" | "stage" }) {
  const { openEdition } = useEditionDrawer();
  const stage = edition === "stage";
  return (
    <section className="atlas-hero-band" aria-labelledby="overview-title">
      <div className="atlas-hero-atmosphere" aria-hidden="true" />
      <div className="atlas-band-inner atlas-first-screen">
        <div className="atlas-hero-header">
          <p className="atlas-hero-eyebrow">{stage ? <>Decision intelligence for health-care burden &amp; cost</> : "Long COVID · U.S. Public-Health Planning"}</p>
          <h1 id="overview-title" className="atlas-hero-title">What does chronic illness <em>really cost us?</em></h1>
          <p className="atlas-hero-sub">
            {stage
              ? "Medical bills tell only part of the story. Diagnostic Odyssey brings reviewed evidence on spending, time and distress together with local access data, so a health system can plan a pilot it can defend."
              : "Medical bills tell part of the story. Paperwork takes time, and serious distress affects some adults living with Long COVID. Explore the national evidence, then use local access data to plan a pilot."}
          </p>
          <div className="atlas-hero-ctas">
            <a className="button" href="#story-burden">Read the story <span aria-hidden="true">↓</span></a>
            <Link className="atlas-quiet-cta" to="/burden">Enter workspace <span aria-hidden="true">→</span></Link>
          </div>
          {stage && (
            <button type="button" className="atlas-edition-chip" aria-haspopup="dialog" onClick={() => openEdition()}>
              <span className="atlas-edition-chip-tag">Edition 01 · Live</span>
              <span>Long COVID · U.S. national &amp; West Virginia</span>
              <span className="atlas-edition-chip-more">What comes next <span aria-hidden="true">▾</span></span>
            </button>
          )}
        </div>
        <NovemberCurves />
        <p className="atlas-hero-provenance">
          <span>Grounded in <strong>AHRQ MEPS</strong> · <strong>HRSA</strong> · <strong>Census ACS</strong></span>
          <span>National burden, local access, and pilot assumptions never blended</span>
        </p>
      </div>
    </section>
  );
}

/**
 * The curves of 24 November, point for point. One thing is corrected. The third was written to be dashed,
 * "visibly distinct", but its path length had been set to one, so a single dash covered the whole line and
 * an assumption looked as solid as evidence. Here it is dashed.
 */
function NovemberCurves() {
  return (
    <div className="nov-horizon" aria-hidden="true">
      <svg viewBox="12 17 934 160" preserveAspectRatio="xMidYMid meet" focusable="false">
        <defs>
          <pattern id="nov-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" className="nov-hatch-bg" />
            <line x1="0" y1="0" x2="0" y2="8" className="nov-hatch-stroke" strokeWidth="2.4" />
          </pattern>
        </defs>
        <line x1="24" y1="95" x2="834" y2="95" className="nov-axis" strokeWidth="1" strokeDasharray="3 8" />
        <path d="M 28 54 C 210 20, 390 132, 570 84 S 756 58, 842 74" pathLength={1} className="nov-ribbon is-evidence" strokeWidth="4.2" />
        <path d="M 28 100 C 228 134, 384 54, 574 96 S 756 102, 842 95" pathLength={1} className="nov-ribbon is-context" strokeWidth="3.3" />
        <path d="M 28 142 C 204 166, 400 76, 580 124 S 760 132, 842 116" className="nov-ribbon is-assumption" strokeWidth="3.3" strokeDasharray="9 7" />
        <circle cx="842" cy="74" r="4.5" className="nov-node is-evidence" />
        <circle cx="842" cy="95" r="4.5" className="nov-node is-context" />
        <circle cx="842" cy="116" r="4.5" className="nov-node is-assumption" fill="url(#nov-hatch)" />
        <g className="nov-brief">
          <path d="M 862 52 H 904 L 926 74 V 138 A 6 6 0 0 1 920 144 H 862 A 6 6 0 0 1 856 138 V 58 A 6 6 0 0 1 862 52 Z" className="nov-brief-outline" strokeWidth="2" strokeLinejoin="round" />
          <path d="M 904 52 V 74 H 926" className="nov-brief-fold" strokeWidth="1.6" strokeLinejoin="round" />
          <line x1="870" y1="84" x2="912" y2="84" className="nov-rule is-evidence" />
          <line x1="870" y1="98" x2="906" y2="98" className="nov-rule is-context" />
          <line x1="870" y1="112" x2="900" y2="112" className="nov-rule is-assumption" strokeDasharray="5 3" />
        </g>
      </svg>
      <div className="nov-legend">
        <span className="is-evidence"><i />Reviewed national evidence</span>
        <span className="is-context"><i />Local access conditions</span>
        <span className="is-assumption"><i />Editable pilot assumptions</span>
      </div>
    </div>
  );
}
