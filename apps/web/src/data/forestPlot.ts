import { toReportingScale, type EffectScale, type MetaAnalysisResult } from "./metaAnalysis.ts";

/** Horizontal geometry for a forest plot on a 0..1000 axis, computed on the analysis scale. */
export interface ForestAxis {
  readonly min: number;
  readonly max: number;
  /** Position of "no effect": 1 for ratios (0 on the log scale), 0 for differences. */
  readonly nullX: number;
  readonly ticks: readonly { readonly x: number; readonly label: string }[];
  readonly x: (analysisValue: number) => number;
}

const RATIO_TICKS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];

function niceStep(span: number, target: number): number {
  const raw = span / target;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalized = raw / magnitude;
  return (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * magnitude;
}

export function buildForestAxis(result: MetaAnalysisResult, scale: EffectScale): ForestAxis {
  // Study intervals, the pooled interval and "no effect" are always inside the axis; a very wide
  // prediction interval is allowed to run off it rather than squash every study into a sliver.
  const extremes = [0, result.random.interval.low, result.random.interval.high, ...result.studies.flatMap(study => [study.interval.low, study.interval.high])];
  let min = Math.min(...extremes);
  let max = Math.max(...extremes);
  const pad = (max - min || 1) * 0.06;
  min -= pad;
  max += pad;
  const x = (value: number) => ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 1000;

  const ticks = scale === "ratio"
    ? RATIO_TICKS.filter(tick => Math.log(tick) >= min && Math.log(tick) <= max).map(tick => ({ x: x(Math.log(tick)), label: String(tick) }))
    : (() => {
        const step = niceStep(max - min, 6);
        const out: { x: number; label: string }[] = [];
        const first = Math.ceil(min / step);
        const last = Math.floor(max / step);
        for (let tick = first; tick <= last; tick++) {
          const value = tick * step;
          out.push({ x: x(value), label: String(Number(value.toPrecision(6))) });
        }
        return out;
      })();
  return { min, max, nullX: x(0), ticks, x };
}

const twoDecimals = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Format an analysis-scale value on the reporting scale. */
export function formatEffect(analysisValue: number, scale: EffectScale): string {
  const value = toReportingScale(analysisValue, scale);
  return value !== 0 && (Math.abs(value) < 0.01 || Math.abs(value) >= 1e9)
    ? value.toExponential(2)
    : twoDecimals.format(value);
}

export function formatEffectInterval(low: number, high: number, scale: EffectScale): string {
  return `${formatEffect(low, scale)} to ${formatEffect(high, scale)}`;
}
