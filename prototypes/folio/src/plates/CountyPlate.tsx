import { useMemo, useState } from "react";
import { classify, indicatorValues, listCountyFigures, quantileBreaks } from "@kit";
import { Figure } from "../Figure.tsx";
import { useWorkspace } from "../workspace.tsx";

const CLASS_NAMES = ["lowest fifth", "second fifth", "middle fifth", "fourth fifth", "highest fifth"] as const;

/**
 * The county layer, drawn in outline with grey hatching so it cannot be mistaken for printed evidence.
 * It is published but not reviewed; nothing here can be cited, and none of it reaches the brief.
 */
export function CountyPlate() {
  const { county } = useWorkspace();
  const candidate = county.candidate;
  const [indicatorId, setIndicatorId] = useState(candidate.indicators[0]?.indicator_id ?? "");
  const [fips, setFips] = useState("");
  const indicator = candidate.indicators.find(entry => entry.indicator_id === indicatorId);
  const classes = useMemo(() => {
    const values = indicatorValues(candidate, indicatorId);
    const present = Object.values(values).filter((value): value is number => value !== null);
    const breaks = quantileBreaks(present, CLASS_NAMES.length);
    return new Map(Object.entries(values).map(([key, value]) => [key, value === null ? null : classify(value, breaks)]));
  }, [candidate, indicatorId]);
  const figures = useMemo(() => listCountyFigures(county, indicatorId), [county, indicatorId]);
  const chosen = figures.find(entry => entry.fips === fips);
  const counties = useMemo(() => [...candidate.counties].sort((a, b) => a.name.localeCompare(b.name)), [candidate]);

  return (
    <div className="county">
      <div className="county-text">
        <p className="plate-lede">{county.limitations[0]}</p>
        <p className="county-caveat">{county.limitations[1]}</p>
        <div className="county-controls">
          <label className="field">
            <span className="field-label">Indicator</span>
            <select value={indicatorId} onChange={event => setIndicatorId(event.target.value)}>
              {candidate.indicators.map(entry => <option key={entry.indicator_id} value={entry.indicator_id}>{entry.label}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">County</span>
            <select value={fips} onChange={event => setFips(event.target.value)}>
              <option value="">Choose a county, or pick one on the map</option>
              {counties.map(entry => <option key={entry.fips} value={entry.fips}>{entry.name}</option>)}
            </select>
          </label>
        </div>
        <div className="county-readout" aria-live="polite">
          {chosen ? (
            <p className="county-figure">
              <span className="county-name">{chosen.name} County.</span> <Figure figure={chosen.figure} form="table" />
            </p>
          ) : (
            <p className="county-figure county-empty">No county chosen.</p>
          )}
          {indicator ? <p className="county-definition">{indicator.definition}. {indicator.estimate_type}. {indicator.source_release_vintage}.</p> : null}
        </div>
        <ul className="county-legend" aria-label="Hatching, from the lowest fifth of counties to the highest">
          {CLASS_NAMES.map((name, index) => (
            <li key={name}>
              <svg viewBox="0 0 28 14" aria-hidden="true" className="county-swatch">
                <rect x="0.5" y="0.5" width="27" height="13" fill={`url(#folio-hatch-${index})`} className="county-shape" />
              </svg>
              {name}
            </li>
          ))}
        </ul>
      </div>
      <svg className="county-map" viewBox={candidate.view_box.join(" ")} role="img" aria-label={`Counties of ${candidate.geography.state}, hatched by ${indicator?.label ?? "the chosen indicator"}. Not reviewed. Use the County list to read a value.`}>
        <defs>
          {CLASS_NAMES.map((name, index) => {
            const size = 26 - index * 5;
            return (
              <pattern key={name} id={`folio-hatch-${index}`} width={size} height={size} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2={size} className="county-hatch" />
              </pattern>
            );
          })}
        </defs>
        {candidate.counties.map(entry => {
          const level = classes.get(entry.fips);
          return (
            <path
              key={entry.fips}
              d={entry.path}
              className={`county-shape${entry.fips === fips ? " is-chosen" : ""}`}
              fill={level === null || level === undefined ? "none" : `url(#folio-hatch-${level})`}
              onClick={() => setFips(entry.fips)}
            >
              <title>{entry.name} County</title>
            </path>
          );
        })}
      </svg>
    </div>
  );
}
