import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  classify,
  indicatorValues,
  loadCountyCandidate,
  quantileBreaks,
  type CountyCandidate,
  type CountyRecord
} from "../data/countyCandidate";
import {
  bivariateAssociation,
  buildSpatialSamples,
  describeSpatialPattern,
  globalMoran,
  localMoran,
  type LocalCluster,
  type LocalMoran,
  type PermutationTest
} from "../data/spatialAssociation";
import "./CountyMapPage.css";

type MapView = "values" | "clusters";

const CLASS_COUNT = 5;
const one = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const stat = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const CLUSTER_LABELS: Record<LocalCluster, string> = {
  "high-high": "High among high neighbours",
  "low-low": "Low among low neighbours",
  "high-low": "High among low neighbours",
  "low-high": "Low among high neighbours",
  "not-significant": "No significant local pattern"
};

const NOT_ANALYSED = "Not analysed";
const pFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/** A permutation p-value cannot be smaller than 1 / (permutations + 1), so the floor is shown as "≤". */
function formatP(test: PermutationTest): string {
  const floor = 1 / (test.permutations + 1);
  return test.pValue <= floor + 1e-12 ? `≤ ${pFormat.format(floor)}` : pFormat.format(test.pValue);
}

function describeCountyValue(county: CountyRecord, indicatorId: string): string {
  const entry = county.values[indicatorId];
  if (!entry) return "No value published";
  const interval = entry.interval_low !== null && entry.interval_high !== null
    ? ` (${one.format(entry.interval_low)}–${one.format(entry.interval_high)})`
    : "";
  return `${one.format(entry.value)}%${interval}`;
}

function strengthOf(r: number): string {
  const size = Math.abs(r);
  const word = size < 0.2 ? "little or no" : size < 0.4 ? "a weak" : size < 0.6 ? "a moderate" : size < 0.8 ? "a strong" : "a very strong";
  return size < 0.2 ? word : `${word} ${r > 0 ? "positive" : "negative"}`;
}

interface Analysis {
  readonly breaks: readonly number[];
  readonly classCounts: readonly number[];
  readonly moran: PermutationTest | null;
  readonly local: ReadonlyMap<string, LocalMoran>;
  readonly excluded: readonly string[];
  readonly error: string | null;
}

function analyse(candidate: CountyCandidate, indicatorId: string): Analysis {
  const values = indicatorValues(candidate, indicatorId);
  const present = Object.values(values).filter((value): value is number => value !== null);
  const breaks = quantileBreaks(present, CLASS_COUNT);
  const classCounts = Array.from({ length: CLASS_COUNT }, (_, index) => present.filter(value => classify(value, breaks) === index).length);
  try {
    const { samples, excluded } = buildSpatialSamples(candidate.adjacency, values);
    const sample = samples[0]!;
    return {
      breaks,
      classCounts,
      moran: globalMoran(sample),
      local: new Map(localMoran(sample).map(row => [row.id, row])),
      excluded,
      error: null
    };
  } catch (cause) {
    return { breaks, classCounts, moran: null, local: new Map(), excluded: [], error: cause instanceof Error ? cause.message : String(cause) };
  }
}

export function CountyMapPage() {
  const candidate = useMemo(loadCountyCandidate, []);
  const [indicatorId, setIndicatorId] = useState(candidate.indicators[0]!.indicator_id);
  const [compareId, setCompareId] = useState("");
  const [view, setView] = useState<MapView>("values");
  const [activeFips, setActiveFips] = useState<string | null>(null);
  const [pinnedFips, setPinnedFips] = useState<string | null>(null);

  const indicator = candidate.indicators.find(item => item.indicator_id === indicatorId)!;
  const compare = candidate.indicators.find(item => item.indicator_id === compareId) ?? null;
  const analysis = useMemo(() => analyse(candidate, indicatorId), [candidate, indicatorId]);
  const pair = useMemo(() => {
    if (!compare) return null;
    try {
      const { samples } = buildSpatialSamples(candidate.adjacency, indicatorValues(candidate, indicatorId), indicatorValues(candidate, compare.indicator_id));
      return { result: bivariateAssociation(samples[0]!, samples[1]!), ids: samples[0]!.ids, x: samples[0]!.values, y: samples[1]!.values, error: null as string | null };
    } catch (cause) {
      return { result: null, ids: [], x: [], y: [], error: cause instanceof Error ? cause.message : String(cause) };
    }
  }, [candidate, indicatorId, compare]);

  const shownFips = activeFips ?? pinnedFips;
  const shown = candidate.counties.find(county => county.fips === shownFips) ?? null;
  const shownLocal = shown ? analysis.local.get(shown.fips) ?? null : null;
  const neighbourNames = shown
    ? (candidate.adjacency[shown.fips] ?? []).map(fips => candidate.counties.find(county => county.fips === fips)?.name ?? fips)
    : [];
  const [, , viewWidth, viewHeight] = candidate.view_box;

  const countyClass = (county: CountyRecord): string => {
    const entry = county.values[indicatorId];
    if (!entry) return "is-missing";
    // A county the local test did not cover (no usable neighbour, or the analysis failed) is "not analysed",
    // never "no significant pattern".
    if (view === "clusters") return `is-${analysis.local.get(county.fips)?.cluster ?? "missing"}`;
    return `is-class-${classify(entry.value, analysis.breaks)}`;
  };

  const scatter = pair?.result ? (() => {
    const xMin = Math.min(...pair.x), xMax = Math.max(...pair.x), yMin = Math.min(...pair.y), yMax = Math.max(...pair.y);
    const px = (value: number) => 46 + ((value - xMin) / (xMax - xMin || 1)) * 430;
    const py = (value: number) => 250 - ((value - yMin) / (yMax - yMin || 1)) * 228;
    return { xMin, xMax, yMin, yMax, points: pair.ids.map((fips, index) => ({ fips, cx: px(pair.x[index]!), cy: py(pair.y[index]!) })) };
  })() : null;

  return (
    <section className="page page-stack county-map-page">
      <header className="page-heading">
        <p className="eyebrow">LOCAL CONTEXT · COUNTY MAP PREVIEW</p>
        <h1>{candidate.geography.state} by county: where conditions cluster</h1>
        <p>
          Map one county indicator, test whether its pattern is more than chance, and measure how closely two
          indicators travel together across the map.
        </p>
      </header>

      <div className="caution county-map-boundary" role="note">
        <strong>Unreviewed candidate preview.</strong>
        <span>
          These CDC PLACES model-based estimates use the population stated in each indicator definition and include their published limits. They are not
          Long COVID prevalence, burden or cost, are not part of the reviewed release, and never enter the Planning
          Brief or any export. The reviewed statewide indicators are on <Link to="/local-context">02 Local context</Link>.
        </span>
      </div>

      <div className="county-map-controls">
        <label>
          <span>Indicator</span>
          <select value={indicatorId} onChange={event => { setIndicatorId(event.target.value); if (event.target.value === compareId) setCompareId(""); }}>
            {candidate.indicators.map(item => <option key={item.indicator_id} value={item.indicator_id}>{item.label}</option>)}
          </select>
        </label>
        <label>
          <span>Compare with</span>
          <select value={compareId} onChange={event => setCompareId(event.target.value)}>
            <option value="">None</option>
            {candidate.indicators.filter(item => item.indicator_id !== indicatorId).map(item => <option key={item.indicator_id} value={item.indicator_id}>{item.label}</option>)}
          </select>
        </label>
        <div className="county-map-view" role="group" aria-label="Map view">
          <button type="button" className={view === "values" ? "is-active" : ""} aria-pressed={view === "values"} onClick={() => setView("values")}>Values</button>
          <button type="button" className={view === "clusters" ? "is-active" : ""} aria-pressed={view === "clusters"} onClick={() => setView("clusters")}>Clusters</button>
        </div>
        <label>
          <span>Inspect county</span>
          <select value={pinnedFips ?? ""} onChange={event => setPinnedFips(event.target.value || null)}>
            <option value="">Hover the map, or choose</option>
            {candidate.counties.map(county => <option key={county.fips} value={county.fips}>{county.name}</option>)}
          </select>
        </label>
      </div>

      <div className="county-map-grid">
        <figure className="card county-map-figure">
          <figcaption>
            <strong>{indicator.definition}</strong>
            <span>{indicator.estimate_type} · {indicator.source_release_vintage} · {indicator.unit}</span>
          </figcaption>
          <svg
            className={`county-map is-${view}`}
            viewBox={`0 0 ${viewWidth} ${viewHeight}`}
            role="img"
            aria-label={`${candidate.geography.state} counties shaded by ${indicator.label}${view === "clusters" ? ", local clusters" : ""}. A table of values follows.`}
            onMouseLeave={() => setActiveFips(null)}
          >
            {candidate.counties.map(county => (
              <path
                key={county.fips}
                d={county.path}
                className={`county-shape ${countyClass(county)}${county.fips === shownFips ? " is-active" : ""}${shown && neighbourNames.length > 0 && (candidate.adjacency[shown.fips] ?? []).includes(county.fips) ? " is-neighbour" : ""}`}
                onMouseEnter={() => setActiveFips(county.fips)}
                onClick={() => setPinnedFips(current => (current === county.fips ? null : county.fips))}
              />
            ))}
            {shown && <path d={shown.path} className="county-outline" />}
          </svg>
          {view === "values" ? (
            <ol className="county-legend" aria-label={`${indicator.label}: five classes with equal county counts`}>
              {Array.from({ length: CLASS_COUNT }, (_, index) => {
                const low = index === 0 ? null : analysis.breaks[index - 1]!;
                const high = index === CLASS_COUNT - 1 ? null : analysis.breaks[index]!;
                return (
                  <li key={index}>
                    <i className={`county-swatch is-class-${index}`} aria-hidden="true" />
                    {low === null ? `≤ ${one.format(high!)}%` : high === null ? `> ${one.format(low)}%` : `${one.format(low)}–${one.format(high)}%`}
                    <small>{analysis.classCounts[index]} counties</small>
                  </li>
                );
              })}
            </ol>
          ) : (
            <ol className="county-legend" aria-label="Local cluster types">
              {(Object.keys(CLUSTER_LABELS) as LocalCluster[]).map(cluster => (
                <li key={cluster}>
                  <i className={`county-swatch is-${cluster}`} aria-hidden="true" />
                  {CLUSTER_LABELS[cluster]}
                  <small>{[...analysis.local.values()].filter(row => row.cluster === cluster).length} counties</small>
                </li>
              ))}
            </ol>
          )}
        </figure>

        <div className="county-map-side">
          <section className="card county-readout" aria-live="polite" aria-labelledby="county-readout-title">
            <p className="visual-kicker">COUNTY</p>
            <h2 id="county-readout-title">{shown ? `${shown.name} County` : "Hover or choose a county"}</h2>
            {shown ? (
              <dl>
                <div><dt>{indicator.label}</dt><dd>{describeCountyValue(shown, indicatorId)}</dd></div>
                {compare && <div><dt>{compare.label}</dt><dd>{describeCountyValue(shown, compare.indicator_id)}</dd></div>}
                {shownLocal && (
                  <div>
                    <dt>Local pattern</dt>
                    <dd>{CLUSTER_LABELS[shownLocal.cluster]} (p = {pFormat.format(shownLocal.pValue)})</dd>
                  </div>
                )}
                <div><dt>Neighbours</dt><dd>{neighbourNames.join(", ") || "None within the state"}</dd></div>
              </dl>
            ) : (
              <p className="subtle">Values show the published estimate with its {indicator.interval_label.toLowerCase()}. Click a county to keep it selected.</p>
            )}
          </section>

          <section className="card county-stats" aria-labelledby="county-stats-title">
            <p className="visual-kicker">IS THE PATTERN MORE THAN CHANCE?</p>
            <h2 id="county-stats-title">Spatial clustering of {indicator.label.toLowerCase()}</h2>
            {analysis.moran ? (
              <>
                <dl className="county-stat-row">
                  <div><dt>Moran's I</dt><dd>{stat.format(analysis.moran.statistic)}</dd></div>
                  <div><dt>Expected if random</dt><dd>{stat.format(analysis.moran.expected)}</dd></div>
                  <div><dt>p (permutation)</dt><dd>{formatP(analysis.moran)}</dd></div>
                </dl>
                <p>{describeSpatialPattern(analysis.moran)}</p>
                <p className="micro-caption">
                  Moran's I compares each county with the average of its neighbours. The expected value and p-value
                  help interpret the observed statistic using {analysis.moran.permutations} random reshuffles on this map.
                </p>
              </>
            ) : (
              <p className="field-error">{analysis.error}</p>
            )}
          </section>
        </div>
      </div>

      {compare && pair && (
        <section className="card county-association" aria-labelledby="county-association-title">
          <p className="visual-kicker">DO THE TWO TRAVEL TOGETHER?</p>
          <h2 id="county-association-title">{indicator.label} and {compare.label}</h2>
          {pair.result && scatter ? (
            <div className="county-association-grid">
              <figure className="county-scatter-figure">
                <svg
                  className="county-scatter"
                  viewBox="0 0 500 290"
                  role="img"
                  aria-label={`Scatter plot of ${compare.label} against ${indicator.label} for ${pair.result.n} counties. Pearson correlation ${stat.format(pair.result.pearson.r)}.`}
                  onMouseLeave={() => setActiveFips(null)}
                >
                  <line x1="46" y1="250" x2="476" y2="250" className="scatter-axis" />
                  <line x1="46" y1="22" x2="46" y2="250" className="scatter-axis" />
                  <text x="46" y="270" className="scatter-tick is-start">{one.format(scatter.xMin)}%</text>
                  <text x="476" y="270" className="scatter-tick is-end">{one.format(scatter.xMax)}%</text>
                  <text x="261" y="286" className="scatter-label">{indicator.label}</text>
                  <text x="12" y="136" transform="rotate(-90 12 136)" className="scatter-label">{compare.label}</text>
                  <text x="40" y="250" className="scatter-tick is-end">{one.format(scatter.yMin)}%</text>
                  <text x="40" y="28" className="scatter-tick is-end">{one.format(scatter.yMax)}%</text>
                  {scatter.points.map(point => (
                    <circle
                      key={point.fips}
                      cx={point.cx}
                      cy={point.cy}
                      r={point.fips === shownFips ? 7 : 4.5}
                      className={"scatter-point" + (point.fips === shownFips ? " is-active" : "")}
                      onMouseEnter={() => setActiveFips(point.fips)}
                      onClick={() => setPinnedFips(current => (current === point.fips ? null : point.fips))}
                    />
                  ))}
                </svg>
                <figcaption className="micro-caption">Each dot is a county. Hover a dot to find it on the map, or a county to find its dot.</figcaption>
              </figure>
              <div className="county-association-stats">
                <dl className="county-stat-table">
                  <div>
                    <dt>Pearson r</dt>
                    <dd>{stat.format(pair.result.pearson.r)}</dd>
                    <small>Ignores the map. Shows {strengthOf(pair.result.pearson.r)} county-to-county association.</small>
                  </div>
                  <div>
                    <dt>Bivariate Moran's I</dt>
                    <dd>{stat.format(pair.result.bivariateMoran.statistic)} <span>p {formatP(pair.result.bivariateMoran)}</span></dd>
                    <small>Is a county's {indicator.label.toLowerCase()} related to its neighbours' {compare.label.toLowerCase()}?</small>
                  </div>
                  <div>
                    <dt>Lee's L</dt>
                    <dd>{stat.format(pair.result.leesL.statistic)} <span>p {formatP(pair.result.leesL)}</span></dd>
                    <small>Do the two smoothed surfaces rise and fall in the same places?</small>
                  </div>
                </dl>
                <p className="micro-caption">
                  Read these as geographic co-occurrence, not cause. The usual p-value for Pearson's r assumes counties are
                  independent, which neighbouring counties are not, so it is not shown; the two spatial statistics are tested by
                  reshuffling counties {pair.result.leesL.permutations} times. County averages cannot show what is true of individuals.
                </p>
              </div>
            </div>
          ) : (
            <p className="field-error">{pair.error}</p>
          )}
        </section>
      )}

      <details className="technical-disclosure county-table-disclosure">
        <summary>View county values as a table</summary>
        <div className="county-table-wrap" role="region" aria-label="County values table" tabIndex={0}>
          <table className="visual-data-table">
            <caption>{indicator.definition}, percent of adults, with {indicator.interval_label.toLowerCase()}; unreviewed candidate.</caption>
            <thead>
              <tr>
                <th scope="col">County</th>
                <th scope="col">{indicator.label}</th>
                {compare && <th scope="col">{compare.label}</th>}
                <th scope="col">Local pattern</th>
              </tr>
            </thead>
            <tbody>
              {candidate.counties.map(county => (
                <tr key={county.fips}>
                  <th scope="row">{county.name}</th>
                  <td>{describeCountyValue(county, indicatorId)}</td>
                  {compare && <td>{describeCountyValue(county, compare.indicator_id)}</td>}
                  <td>{(() => { const local = analysis.local.get(county.fips); return local ? CLUSTER_LABELS[local.cluster] : NOT_ANALYSED; })()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <details className="technical-disclosure">
        <summary>Sources, method and limits</summary>
        <ul className="atlas-compact-list">
          {candidate.limitations.map(item => <li key={item}>{item}</li>)}
          <li>The Census County Adjacency File defines neighbours within West Virginia. Each county is compared with the average of its neighbours.</li>
          <li>Local clusters use a two-sided conditional permutation test at p ≤ 0.05. The tests across {candidate.geography.county_count} counties are unadjusted, so some flags can occur by chance.</li>
        </ul>
        <p>Candidate <code>{candidate.manifest.artifact_version}</code>, retrieved {candidate.manifest.generated_at}.</p>
        <ul className="atlas-compact-list">
          {candidate.sources.map(source => <li key={source.source_locator}>{source.source_name}</li>)}
        </ul>
      </details>
    </section>
  );
}

export default CountyMapPage;
