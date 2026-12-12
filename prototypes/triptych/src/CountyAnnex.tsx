import { useMemo, useState } from "react";
import { classify, indicatorValues, listCountyFigures, quantileBreaks } from "@kit";
import { Figure } from "./Figure";
import { useStore } from "./store";

/**
 * The county layer: published by its source, not reviewed for this edition. It is drawn in outline
 * with grey hatching, its figures are hollow, and it never leaves this annex.
 */
export function CountyAnnex() {
  const { county } = useStore();
  const candidate = county.candidate;
  const [indicatorId, setIndicatorId] = useState(candidate.indicators[0]?.indicator_id ?? "");
  const [fips, setFips] = useState("");

  const classes = useMemo(() => {
    const values = indicatorValues(candidate, indicatorId);
    const present = Object.values(values).filter((value): value is number => value !== null);
    const breaks = quantileBreaks(present, 4);
    return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value === null ? -1 : classify(value, breaks)]));
  }, [candidate, indicatorId]);
  const figures = useMemo(() => listCountyFigures(county, indicatorId), [county, indicatorId]);
  const chosen = figures.find(entry => entry.fips === fips) ?? null;
  const indicator = candidate.indicators.find(entry => entry.indicator_id === indicatorId);
  const names = [...candidate.counties].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="county">
      <p className="annex-note">{county.limitations[0]}</p>
      <div className="county-controls">
        <label>
          Indicator
          <select value={indicatorId} onChange={event => setIndicatorId(event.target.value)}>
            {candidate.indicators.map(entry => <option key={entry.indicator_id} value={entry.indicator_id}>{entry.label}</option>)}
          </select>
        </label>
        <label>
          County
          <select value={fips} onChange={event => setFips(event.target.value)}>
            <option value="">Choose a county</option>
            {names.map(entry => <option key={entry.fips} value={entry.fips}>{entry.name}</option>)}
          </select>
        </label>
      </div>
      <div className="county-layout">
        <svg className="county-map" viewBox={candidate.view_box.join(" ")} role="img"
          aria-label={`Outline map of ${candidate.geography.county_count} counties in ${candidate.geography.state}, hatched by ${indicator?.label ?? "the chosen indicator"}. Not reviewed.`}>
          {candidate.counties.map(entry => {
            const level = classes[entry.fips] ?? -1;
            return (
              <path key={entry.fips} d={entry.path}
                className={`county-shape${entry.fips === fips ? " is-chosen" : ""}${level <= 0 ? " is-bare" : ""}`}
                {...(level > 0 ? { fill: `url(#tri-county-${level})` } : {})}
                onClick={() => setFips(entry.fips)}>
                <title>{entry.name}</title>
              </path>
            );
          })}
        </svg>
        <div className="county-readout">
          <p className="county-legend" aria-hidden="true">
            lower
            <svg viewBox="0 0 88 14">
              <rect className="county-shape is-bare" x="1" y="1" width="20" height="12" />
              <rect className="county-shape" x="23" y="1" width="20" height="12" fill="url(#tri-county-1)" />
              <rect className="county-shape" x="45" y="1" width="20" height="12" fill="url(#tri-county-2)" />
              <rect className="county-shape" x="67" y="1" width="20" height="12" fill="url(#tri-county-3)" />
            </svg>
            higher
          </p>
          <p className="county-legend-note">Four equal-count classes of the published values.</p>
          {chosen
            ? <Figure figure={chosen.figure} />
            : <p className="county-empty">Choose a county on the map or from the list to read its published value.</p>}
          {indicator && <p className="county-source">{indicator.definition}. {indicator.estimate_type}; {indicator.source_release_vintage}.</p>}
        </div>
      </div>
    </div>
  );
}
