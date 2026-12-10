import { COVERAGE_CATALOG } from "../data/coverageCatalog";
import { useEditionDrawer } from "./EditionDrawerContext";
import "./LandingPlatformRoadmap.css";

/**
 * Chapter V, beat 4: the product as a platform. Edition 01 is the only live module; every other
 * card is a planned extension of the same evidence architecture and loads no data. Cards open the
 * Coverage & Roadmap drawer at their entry, where scope and limitations are stated in full.
 */
export function LandingPlatformRoadmap() {
  const { openEdition } = useEditionDrawer();
  const plannedCount = COVERAGE_CATALOG.filter(entry => entry.status !== "live").length;

  return (
    <div className="atlas-platform-beat" data-reveal="auto">
      <div className="atlas-section-head">
        <p className="eyebrow">04 · ONE METHOD, MANY EDITIONS</p>
        <h2 id="overview-platform-title">Built on one condition. <em>Designed for many.</em></h2>
        <p className="subtle">
          Edition 01 proves the method on Long COVID. The same architecture of reviewed burden, local
          context, explicit assumptions and open data requests is designed to carry other conditions,
          geographies and cost lenses. A planned edition shows no figures until an independent review
          releases them.
        </p>
      </div>

      <ul className="atlas-platform-grid" aria-label={`Platform editions: 1 live, ${plannedCount} planned`}>
        {COVERAGE_CATALOG.map((entry, index) => {
          const live = entry.status === "live";
          return (
            <li key={entry.id}>
              <button
                type="button"
                className={`atlas-platform-card ${live ? "is-live" : "is-planned"}`}
                aria-haspopup="dialog"
                onClick={() => openEdition(entry.id)}
              >
                <span className="atlas-platform-meta">
                  <span className="atlas-platform-ordinal" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  <span className={`status ${live ? "status-reviewed" : "status-gap"}`}>{entry.badgeLabel}</span>
                </span>
                <strong>{entry.title}</strong>
                <span className="atlas-platform-summary">{entry.summary}</span>
                {entry.sourceHighlights.length > 0 && (
                  <span className="atlas-platform-sources">
                    {entry.sourceHighlights.map(highlight => (
                      <span key={highlight}>{highlight}</span>
                    ))}
                  </span>
                )}
                <span className="atlas-platform-foot">
                  {live ? "Explore coverage and limits" : "No data loaded · view planned scope"}
                  <span aria-hidden="true"> →</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
