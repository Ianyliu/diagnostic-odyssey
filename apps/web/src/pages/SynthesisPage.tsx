import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { buildForestAxis, formatEffect, formatEffectInterval } from "../data/forestPlot";
import {
  describeHeterogeneity,
  MetaAnalysisInputError,
  runMetaAnalysis,
  toAnalysisStudy,
  type EffectScale,
  type MetaAnalysisResult
} from "../data/metaAnalysis";
import "./SynthesisPage.css";

interface StudyRow {
  id: string;
  label: string;
  estimate: string;
  low: string;
  high: string;
}

/**
 * Made-up values that only show how the workbench behaves. They are not studies, and the labels
 * say so wherever they appear.
 */
const ILLUSTRATIVE_ROWS: readonly Omit<StudyRow, "id">[] = [
  { label: "Example study A", estimate: "0.72", low: "0.55", high: "0.94" },
  { label: "Example study B", estimate: "0.91", low: "0.74", high: "1.12" },
  { label: "Example study C", estimate: "0.58", low: "0.36", high: "0.93" },
  { label: "Example study D", estimate: "1.04", low: "0.83", high: "1.30" },
  { label: "Example study E", estimate: "0.80", low: "0.62", high: "1.03" },
  { label: "Example study F", estimate: "0.66", low: "0.41", high: "1.06" }
];

let rowSequence = 0;
const newRow = (values: Omit<StudyRow, "id"> = { label: "", estimate: "", low: "", high: "" }): StudyRow => ({
  id: `study-${(rowSequence += 1)}`,
  ...values
});

type Analysis =
  | { status: "ready"; result: MetaAnalysisResult }
  | { status: "incomplete"; message: string }
  | { status: "error"; message: string };

function analyse(rows: readonly StudyRow[], scale: EffectScale): Analysis {
  // Keep each row's table position so a default label ("Study 2") names the same row as the table does.
  const filled = rows
    .map((row, index) => ({ row, number: index + 1 }))
    .filter(({ row }) => row.estimate.trim() !== "" || row.low.trim() !== "" || row.high.trim() !== "");
  if (filled.length < 2 || filled.some(({ row }) => [row.estimate, row.low, row.high].some(value => value.trim() === ""))) {
    return { status: "incomplete", message: "Enter at least two studies and complete the estimate and both 95% interval bounds for each row in use." };
  }
  try {
    const studies = filled.map(({ row, number }) => toAnalysisStudy({
      id: row.id,
      label: row.label.trim() || `Study ${number}`,
      estimate: Number(row.estimate),
      intervalLow: Number(row.low),
      intervalHigh: Number(row.high)
    }, scale));
    const result = runMetaAnalysis(studies);
    if (scale === "ratio") {
      const intervals = [result.fixed.interval, result.random.interval, result.predictionInterval, ...result.studies.map(study => study.interval)];
      if (intervals.some(interval => interval && (Math.exp(interval.low) === 0 || !Number.isFinite(Math.exp(interval.high))))) {
        return { status: "error", message: "A ratio interval is outside the numeric range this workbench supports." };
      }
    }
    return { status: "ready", result };
  } catch (cause) {
    if (cause instanceof MetaAnalysisInputError) return { status: "error", message: cause.message };
    throw cause;
  }
}

const ROW_HEIGHT = 50;
/** Study labels occupy the left of the 1000-unit canvas; the effect axis fills the rest. */
const PLOT_LEFT = 290;
const PLOT_WIDTH = 700;
const LABEL_LIMIT = 24;
const percent = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const precise = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });
/** τ² and τ are often far below 0.001 on the log scale; fixed decimals would show a nonzero value as "0". */
const heterogeneityScale = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 3 });

function ForestPlot({ result, scale, activeId, onActive }: {
  result: MetaAnalysisResult;
  scale: EffectScale;
  activeId: string | null;
  onActive: (id: string | null) => void;
}) {
  const axis = buildForestAxis(result, scale);
  const px = (analysisValue: number) => PLOT_LEFT + (axis.x(analysisValue) / 1000) * PLOT_WIDTH;
  const tickX = (x: number) => PLOT_LEFT + (x / 1000) * PLOT_WIDTH;
  const studyCount = result.studies.length;
  const pooledY = (studyCount + 1) * ROW_HEIGHT;
  const height = pooledY + ROW_HEIGHT * 1.3;
  const maxWeight = Math.max(...result.studies.map(study => study.randomWeightPercent));
  const active = result.studies.find(study => study.id === activeId) ?? null;
  const diamond = [
    `${px(result.random.interval.low)},${pooledY}`,
    `${px(result.random.effect)},${pooledY - 13}`,
    `${px(result.random.interval.high)},${pooledY}`,
    `${px(result.random.effect)},${pooledY + 13}`
  ].join(" ");
  const shorten = (label: string) => (Array.from(label).length > LABEL_LIMIT ? `${Array.from(label).slice(0, LABEL_LIMIT - 1).join("")}…` : label);
  return (
    <svg
      className="forest-plot"
      viewBox={`0 0 1000 ${height}`}
      role="img"
      aria-label={`Forest plot of ${studyCount} studies. Pooled random-effects estimate ${formatEffect(result.random.effect, scale)}, 95% interval ${formatEffectInterval(result.random.interval.low, result.random.interval.high, scale)}.`}
    >
      {axis.ticks.map(tick => (
        <g key={tick.label}>
          <line x1={tickX(tick.x)} x2={tickX(tick.x)} y1={ROW_HEIGHT * 0.45} y2={pooledY + 22} className="forest-grid" />
          <text x={tickX(tick.x)} y={height - 6} className="forest-tick">{tick.label}</text>
        </g>
      ))}
      <line x1={tickX(axis.nullX)} x2={tickX(axis.nullX)} y1={ROW_HEIGHT * 0.45} y2={pooledY + 22} className="forest-null" />
      {result.studies.map((study, index) => {
        const y = (index + 1) * ROW_HEIGHT;
        const size = 10 + 18 * Math.sqrt(study.randomWeightPercent / maxWeight);
        return (
          <g
            key={study.id}
            className={"forest-study" + (study.id === activeId ? " is-active" : activeId ? " is-dimmed" : "")}
            onMouseEnter={() => onActive(study.id)}
            onMouseLeave={() => onActive(null)}
          >
            <rect x="0" y={y - ROW_HEIGHT / 2} width="1000" height={ROW_HEIGHT} className="forest-hit" />
            <text x="8" y={y + 7} className="forest-label">{shorten(study.label)}</text>
            <line x1={px(study.interval.low)} x2={px(study.interval.high)} y1={y} y2={y} className="forest-ci" />
            <rect x={px(study.effect) - size / 2} y={y - size / 2} width={size} height={size} className="forest-square" />
          </g>
        );
      })}
      <text x="8" y={pooledY + 7} className="forest-label is-pooled">Pooled (random effects)</text>
      {result.predictionInterval && (
        <line
          x1={px(result.predictionInterval.low)}
          x2={px(result.predictionInterval.high)}
          y1={pooledY}
          y2={pooledY}
          className="forest-prediction"
        />
      )}
      <polygon points={diamond} className="forest-diamond" />
      {active && active.leaveOneOutEffect !== null && (
        <g className="forest-loo">
          <line x1={px(active.leaveOneOutEffect)} x2={px(active.leaveOneOutEffect)} y1={pooledY - 22} y2={pooledY + 22} />
          <circle cx={px(active.leaveOneOutEffect)} cy={pooledY - 22} r="6" />
        </g>
      )}
    </svg>
  );
}

export function SynthesisPage() {
  const [scale, setScale] = useState<EffectScale>("ratio");
  const [rows, setRows] = useState<StudyRow[]>(() => [newRow(), newRow(), newRow()]);
  const [illustrative, setIllustrative] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const analysis = useMemo(() => analyse(rows, scale), [rows, scale]);

  const update = (id: string, field: keyof Omit<StudyRow, "id">, value: string) => {
    setRows(current => current.map(row => (row.id === id ? { ...row, [field]: value } : row)));
  };
  const result = analysis.status === "ready" ? analysis.result : null;
  const active = result?.studies.find(study => study.id === activeId) ?? null;
  const nullLabel = scale === "ratio" ? "1 (no difference)" : "0 (no difference)";

  return (
    <section className="page page-stack synthesis-page">
      <header className="page-heading">
        <p className="eyebrow">EVIDENCE · SYNTHESIS WORKBENCH</p>
        <h1>Pool study results and see how much they disagree</h1>
        <p>
          Enter each study's reported effect and 95% interval. The workbench pools them, measures their disagreement,
          and shows the range to expect in a new setting.
        </p>
      </header>

      <div className="caution synthesis-boundary">
        <strong>Exploratory arithmetic, not admitted evidence.</strong>
        <span>
          Results here are computed from what you type. They are not a systematic review, are not checked for study
          quality or publication bias, and never enter Strategy Lab, the Planning Brief or any export. Reviewed
          intervention evidence is listed under <Link to="/evidence">Evidence limits</Link>.
        </span>
        <span>Use independent estimates for a comparable outcome, effect measure and follow-up. Enter 95% Wald intervals symmetric on the analysis scale.</span>
      </div>

      <div className="synthesis-grid">
        <section className="card synthesis-inputs" aria-labelledby="synthesis-inputs-title">
          <div className="synthesis-inputs-head">
            <h2 id="synthesis-inputs-title">Studies</h2>
            <fieldset className="synthesis-scale" disabled={illustrative}>
              <legend className="sr-only">Effect measure</legend>
              <label><input type="radio" name="synthesis-scale" checked={scale === "ratio"} onChange={() => setScale("ratio")} /> Ratio (OR, RR, HR)</label>
              <label><input type="radio" name="synthesis-scale" checked={scale === "difference"} onChange={() => setScale("difference")} /> Difference</label>
            </fieldset>
          </div>
          {illustrative && (
            <p className="status status-warning synthesis-illustrative">Illustrative example · made-up numbers, not real studies. Clear the example to enter study results.</p>
          )}
          <div className="synthesis-table-wrap" role="region" aria-label="Study inputs" tabIndex={0}>
            <table className="synthesis-table">
              <thead>
                <tr>
                  <th scope="col">Study</th>
                  <th scope="col">Estimate</th>
                  <th scope="col">95% low</th>
                  <th scope="col">95% high</th>
                  <th scope="col">Weight</th>
                  <th scope="col"><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  const weight = result?.studies.find(study => study.id === row.id)?.randomWeightPercent;
                  return (
                    <tr
                      key={row.id}
                      className={row.id === activeId ? "is-active" : undefined}
                      onMouseEnter={() => setActiveId(row.id)}
                      onMouseLeave={() => setActiveId(null)}
                      onFocus={() => setActiveId(row.id)}
                      onBlur={() => setActiveId(null)}
                    >
                      <td><input aria-label={`Study ${index + 1} name`} readOnly={illustrative} value={row.label} placeholder={`Study ${index + 1}`} onChange={event => update(row.id, "label", event.target.value)} /></td>
                      <td><input aria-label={`Study ${index + 1} estimate`} readOnly={illustrative} inputMode="decimal" value={row.estimate} onChange={event => update(row.id, "estimate", event.target.value)} /></td>
                      <td><input aria-label={`Study ${index + 1} interval lower bound`} readOnly={illustrative} inputMode="decimal" value={row.low} onChange={event => update(row.id, "low", event.target.value)} /></td>
                      <td><input aria-label={`Study ${index + 1} interval upper bound`} readOnly={illustrative} inputMode="decimal" value={row.high} onChange={event => update(row.id, "high", event.target.value)} /></td>
                      <td className="synthesis-weight">{weight === undefined ? "–" : `${percent.format(weight)}%`}</td>
                      <td>
                        <button
                          type="button"
                          className="text-button"
                          aria-label={`Remove study ${index + 1}`}
                          disabled={illustrative || rows.length <= 2}
                          onClick={() => setRows(current => current.filter(candidate => candidate.id !== row.id))}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="synthesis-actions">
            <button type="button" className="button secondary" disabled={illustrative} onClick={() => setRows(current => [...current, newRow()])}>Add study</button>
            <button
              type="button"
              className="button secondary"
              onClick={() => { setScale("ratio"); setRows(ILLUSTRATIVE_ROWS.map(values => newRow(values))); setIllustrative(true); }}
            >
              Load illustrative example
            </button>
            <button type="button" className="text-button" onClick={() => { setRows([newRow(), newRow(), newRow()]); setIllustrative(false); }}>Clear</button>
          </div>
          <p className="micro-caption">Nothing you enter is saved or sent anywhere. It is cleared when you leave this page.</p>
        </section>

        <section className="card synthesis-results" aria-labelledby="synthesis-results-title">
          <h2 id="synthesis-results-title">Pooled result</h2>
          {analysis.status !== "ready" ? (
            <p className={analysis.status === "error" ? "field-error" : "subtle"} role="status">{analysis.message}</p>
          ) : (
            <>
              <dl className="synthesis-kpis">
                <div className="is-primary">
                  <dt>Random-effects estimate</dt>
                  <dd>{formatEffect(analysis.result.random.effect, scale)}</dd>
                  <small>95% interval {formatEffectInterval(analysis.result.random.interval.low, analysis.result.random.interval.high, scale)}{analysis.result.hartungKnapp ? " · Hartung-Knapp" : ""}</small>
                </div>
                <div>
                  <dt>Prediction interval</dt>
                  <dd>{analysis.result.predictionInterval ? formatEffectInterval(analysis.result.predictionInterval.low, analysis.result.predictionInterval.high, scale) : "Needs 3+ studies"}</dd>
                  <small>Where the true effect in a new, comparable setting is expected to fall</small>
                </div>
                <div>
                  <dt>Disagreement (I²)</dt>
                  <dd>{percent.format(analysis.result.heterogeneity.iSquaredPercent)}%</dd>
                  <small>Heterogeneity {describeHeterogeneity(analysis.result.heterogeneity.iSquaredPercent)} · τ² {heterogeneityScale.format(analysis.result.heterogeneity.tauSquared)}</small>
                </div>
              </dl>

              <ForestPlot result={analysis.result} scale={scale} activeId={activeId} onActive={setActiveId} />
              <ul className="forest-key" aria-hidden="true">
                <li><i className="key-square" />Study (size = weight) with 95% interval</li>
                <li><i className="key-diamond" />Pooled estimate</li>
                <li><i className="key-prediction" />Prediction interval</li>
                <li><i className="key-loo" />Pooled estimate without the hovered study</li>
                <li><i className="key-null" />{nullLabel}</li>
              </ul>
              <p className="micro-caption synthesis-readout" role="status" aria-live="polite">
                {active
                  ? `${active.label}: ${formatEffect(active.effect, scale)} (${formatEffectInterval(active.interval.low, active.interval.high, scale)}), weight ${percent.format(active.randomWeightPercent)}%.` +
                    (active.leaveOneOutEffect !== null ? ` Without it the pooled estimate would be ${formatEffect(active.leaveOneOutEffect, scale)}.` : "")
                  : "Hover or focus a study to see its weight and what the pooled estimate would be without it."}
              </p>

              <details className="technical-disclosure">
                <summary>Method and all statistics</summary>
                <p>
                  Inverse-variance pooling on the {scale === "ratio" ? "log" : "raw"} scale. Standard errors are recovered
                  from each 95% interval. Between-study variance uses DerSimonian-Laird; with three or more studies the
                  interval uses the Hartung-Knapp adjustment, floored so it is never narrower than the standard interval.
                </p>
                <dl className="synthesis-stats">
                  <div><dt>Fixed-effect estimate</dt><dd>{formatEffect(analysis.result.fixed.effect, scale)} ({formatEffectInterval(analysis.result.fixed.interval.low, analysis.result.fixed.interval.high, scale)})</dd></div>
                  <div><dt>Cochran's Q</dt><dd>{precise.format(analysis.result.heterogeneity.q)} on {analysis.result.heterogeneity.degreesOfFreedom} df, p = {analysis.result.heterogeneity.pValue < 0.001 ? "< 0.001" : precise.format(analysis.result.heterogeneity.pValue)}</dd></div>
                  <div><dt>τ (between-study SD)</dt><dd>{heterogeneityScale.format(analysis.result.heterogeneity.tau)} on the analysis scale</dd></div>
                  <div><dt>Studies pooled</dt><dd>{analysis.result.studyCount}</dd></div>
                </dl>
              </details>
            </>
          )}
        </section>
      </div>
    </section>
  );
}

export default SynthesisPage;
