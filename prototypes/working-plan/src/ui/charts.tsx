import type { Scenario, ScenarioResult } from "@diagnostic-odyssey/contracts";
import type { NationalFigure } from "../model/evidence.ts";
import { months, people, personMonths, usd, type PeopleField, type ThresholdView } from "../model/planView.ts";

/*
 * Drawings. Each is decorative for assistive technology (aria-hidden) because every number it shows
 * is also printed as text next to it. Nothing moves along a line: no drawing implies a direction of cause.
 */

/** Interval whisker on a family scale; the Typical Range (25th–75th percentile) is drawn as a dashed band. */
export function Whisker({ figure, max, parent }: { figure: NationalFigure; max: number; parent?: NationalFigure | null }) {
  const { estimate } = figure;
  if (estimate.value === null || estimate.interval_low === null || estimate.interval_high === null || !(max > 0)) return null;
  const W = 340;
  const x = (value: number) => 10 + (Math.max(0, value) / max) * W;
  const typical = figure.typicalRange;
  const parentEstimate = parent?.estimate;
  return (
    <svg className="whisker" viewBox="0 0 360 34" aria-hidden="true" focusable="false">
      <line className="axis" x1={10} x2={10 + W} y1={17} y2={17} />
      <line className="axis" x1={10} x2={10} y1={12} y2={22} />
      {parentEstimate && parentEstimate.interval_low !== null && parentEstimate.interval_high !== null ? (
        <line className="parent-ci" x1={x(parentEstimate.interval_low)} x2={x(parentEstimate.interval_high)} y1={17} y2={17} />
      ) : null}
      {typical ? <rect className="iqr" x={x(typical.raw.p25)} y={9} width={Math.max(1.5, x(typical.raw.p75) - x(typical.raw.p25))} height={16} rx={2} /> : null}
      {typical ? <line className="median" x1={x(typical.raw.p50)} x2={x(typical.raw.p50)} y1={7} y2={27} /> : null}
      <line className="ci" x1={x(estimate.interval_low)} x2={x(estimate.interval_high)} y1={17} y2={17} />
      <circle className="point" cx={x(estimate.value)} cy={17} r={4.5} />
    </svg>
  );
}

/** 100 dots, one per percentage point; the dots inside the 95% interval but beyond the estimate are dashed. */
export function Pictogram({ figure }: { figure: NationalFigure }) {
  const { estimate } = figure;
  if (estimate.value === null || estimate.interval_low === null || estimate.interval_high === null) return null;
  const on = Math.round(estimate.value * 100);
  const low = Math.round(estimate.interval_low * 100);
  const high = Math.round(estimate.interval_high * 100);
  return (
    <svg className="picto" viewBox="0 0 200 50" aria-hidden="true" focusable="false">
      {Array.from({ length: 100 }, (_, index) => {
        const cx = 5 + (index % 20) * 10;
        const cy = 5 + Math.floor(index / 20) * 10;
        const kind = index < on ? "on" : index >= low && index < high ? "band" : "off";
        return <circle key={index} className={kind} cx={cx} cy={cy} r={kind === "on" ? 3.6 : 3.1} />;
      })}
    </svg>
  );
}

export function PeopleFieldView({ field, result }: { field: PeopleField; result: ScenarioResult }) {
  return (
    <div>
      <div className="field" aria-hidden="true">
        {Array.from({ length: field.total }, (_, index) => (
          <i key={index} className={index < field.served ? "d-served" : index < field.served + field.beyond ? "d-beyond" : "d-rest"} />
        ))}
      </div>
      <div className="field-key">
        <span><i className="d-served field-swatch-served" /> <span><b className="mono" data-fact="plan.reached_participants#key">{people(result.reached_participants)}</b> participants within modeled capacity</span></span>
        {result.capacity_gap > 0 ? <span><i className="d-beyond field-swatch-beyond" /> <span><b className="mono">{people(result.capacity_gap)}</b> intended participants beyond modeled capacity</span></span> : null}
        <span><i className="d-rest field-swatch-rest" /> <span>rest of the assumed eligible population</span></span>
        <span className="muted small">One dot ≈ {people(field.unit)} people, rounded. All of it is your assumption.</span>
      </div>
    </div>
  );
}

export function MonthsBars({ scenario, result }: { scenario: Scenario; result: ScenarioResult }) {
  const H = Math.max(1, scenario.horizon_months);
  const W = 286;
  const L = 72;
  const x = (monthsValue: number) => L + (Math.min(Math.max(0, monthsValue), H) / H) * W;
  const ticks = Array.from({ length: Math.floor(H / 3) + 1 }, (_, index) => index * 3).filter(value => value <= H);
  return (
    <div className="months">
      <svg viewBox="0 0 370 104" aria-hidden="true" focusable="false">
        <rect className="track" x={L} y={10} width={W} height={20} rx={3} />
        <rect className="base" x={L} y={10} width={x(scenario.baseline_window_months) - L} height={20} rx={3} />
        <text x={L - 10} y={24} textAnchor="end">today</text>
        <rect className="track" x={L} y={44} width={W} height={20} rx={3} />
        <rect className="diff" x={x(scenario.alternative_window_months)} y={44} width={Math.max(0, x(scenario.baseline_window_months) - x(scenario.alternative_window_months))} height={20} />
        <rect className="alt" x={L} y={44} width={x(scenario.alternative_window_months) - L} height={20} rx={3} />
        <text x={L - 10} y={58} textAnchor="end">planned</text>
        {ticks.map(value => (
          <g key={value}>
            <line className="tick" x1={x(value)} x2={x(value)} y1={70} y2={75} />
            <text x={x(value)} y={89} textAnchor="middle">{value}</text>
          </g>
        ))}
        <text x={L + W} y={102} textAnchor="end">months · {H}-month horizon</text>
      </svg>
      <p className="small">
        Assumed windows: <b className="mono">{months(scenario.baseline_window_months)}</b> today, <b className="mono">{months(scenario.alternative_window_months)}</b> planned.
        For {people(result.reached_participants)} participants that is <b className="mono" data-fact="plan.difference_person_months#picture">{personMonths(result.difference_person_months)}</b> of assumed difference in unresolved recognition time.
      </p>
    </div>
  );
}

export function ResourceBar({ result }: { result: ScenarioResult }) {
  const total = result.program_resource_requirement;
  const fixedShare = total > 0 ? (result.fixed_program_cost / total) * 100 : 0;
  return (
    <div className="resources">
      <div className="res-bar" aria-hidden="true">
        <b className="fixed" style={{ width: `${fixedShare}%` }} />
        <b className="variable" style={{ width: `${100 - fixedShare}%` }} />
      </div>
      <div className="res-legend">
        <span>Fixed <b className="mono">{usd(result.fixed_program_cost)}</b></span>
        <span>Per-participant total <b className="mono">{usd(result.variable_program_cost)}</b></span>
        <span>Total <b className="mono">{usd(total)}</b></span>
      </div>
    </div>
  );
}

export function ThresholdChart({ view }: { view: ThresholdView }) {
  const W = 260;
  const Hh = 110;
  const px = (capacity: number) => 30 + (capacity / Math.max(1, view.maxCapacity)) * W;
  const py = (reached: number) => 10 + Hh - (reached / Math.max(1, view.maxY)) * Hh;
  const sorted = [...view.points].sort((a, b) => a.capacity - b.capacity);
  const current = sorted.find(point => point.current);
  return (
    <svg viewBox="0 0 300 150" aria-hidden="true" focusable="false">
      <line className="axis" x1={30} x2={30 + W} y1={10 + Hh} y2={10 + Hh} />
      <line className="axis" x1={30} x2={30} y1={10} y2={10 + Hh} />
      <line className="be" x1={px(view.breakEven)} x2={px(view.breakEven)} y1={10} y2={10 + Hh} />
      <polyline className="curve" points={sorted.map(point => `${px(point.capacity)},${py(point.reached)}`).join(" ")} />
      {current ? <circle className="now" cx={px(current.capacity)} cy={py(current.reached)} r={5} /> : null}
      <text x={30} y={136}>0</text>
      <text x={30 + W} y={136} textAnchor="end">modeled capacity →</text>
      <text x={px(view.breakEven) - 4} y={10 + Hh - 6} textAnchor="end">intended reach</text>
      <text x={26} y={16} textAnchor="end">served</text>
    </svg>
  );
}
