import { chiSquareUpperTail, normalQuantile, studentTQuantile } from "./statDistributions.ts";

/**
 * Inverse-variance meta-analysis for the evidence synthesis workbench.
 *
 * Everything is computed on the analysis scale: the natural log for ratio measures (odds, risk and
 * hazard ratios) and the raw scale for differences. Pooling is exploratory arithmetic over
 * analyst-entered study results. It does not review, admit or weight evidence quality, and its
 * output is never an approved evidence record.
 */

export type EffectScale = "ratio" | "difference";

export interface StudyInput {
  readonly id: string;
  readonly label: string;
  /** Point estimate on the reporting scale (a ratio such as 0.82, or a difference such as -1.4). */
  readonly estimate: number;
  /** Reported interval bounds on the reporting scale. */
  readonly intervalLow: number;
  readonly intervalHigh: number;
}

export interface AnalysisStudy {
  readonly id: string;
  readonly label: string;
  /** Effect on the analysis scale. */
  readonly effect: number;
  readonly standardError: number;
}

export interface Interval {
  readonly low: number;
  readonly high: number;
}

export interface PooledEstimate {
  readonly effect: number;
  readonly standardError: number;
  readonly interval: Interval;
}

export interface StudyWeight {
  readonly id: string;
  readonly label: string;
  readonly effect: number;
  readonly interval: Interval;
  readonly fixedWeightPercent: number;
  readonly randomWeightPercent: number;
  /** Random-effects pooled effect with this study left out; null when fewer than two remain. */
  readonly leaveOneOutEffect: number | null;
}

export interface MetaAnalysisResult {
  readonly studyCount: number;
  readonly confidenceLevel: number;
  readonly fixed: PooledEstimate;
  readonly random: PooledEstimate;
  /** True when the random-effects interval uses the Hartung-Knapp adjustment (three or more studies). */
  readonly hartungKnapp: boolean;
  readonly heterogeneity: {
    readonly q: number;
    readonly degreesOfFreedom: number;
    readonly pValue: number;
    readonly tauSquared: number;
    readonly tau: number;
    readonly iSquaredPercent: number;
    readonly hSquared: number;
  };
  /** Range expected for the true effect in a new, comparable setting; null below three studies. */
  readonly predictionInterval: Interval | null;
  readonly studies: readonly StudyWeight[];
}

export class MetaAnalysisInputError extends Error {}

/**
 * Convert a reported estimate and its interval to the analysis scale.
 * The standard error is recovered from the interval width, assuming the interval is symmetric on
 * the analysis scale at the stated confidence level.
 */
export function toAnalysisStudy(study: StudyInput, scale: EffectScale, confidenceLevel = 0.95): AnalysisStudy {
  const { estimate, intervalLow, intervalHigh } = study;
  if (![estimate, intervalLow, intervalHigh].every(Number.isFinite)) {
    throw new MetaAnalysisInputError(`${study.label || "Study"}: estimate and interval must be numbers.`);
  }
  if (!(intervalLow < intervalHigh)) {
    throw new MetaAnalysisInputError(`${study.label || "Study"}: the interval's lower bound must be below its upper bound.`);
  }
  if (!(intervalLow <= estimate && estimate <= intervalHigh)) {
    throw new MetaAnalysisInputError(`${study.label || "Study"}: the estimate must lie inside its interval.`);
  }
  if (scale === "ratio" && !(intervalLow > 0)) {
    throw new MetaAnalysisInputError(`${study.label || "Study"}: ratio measures and their bounds must be above zero.`);
  }
  const transform = scale === "ratio" ? Math.log : (value: number) => value;
  const z = normalQuantile(1 - (1 - confidenceLevel) / 2);
  const standardError = (transform(intervalHigh) - transform(intervalLow)) / (2 * z);
  return { id: study.id, label: study.label, effect: transform(estimate), standardError };
}

/** Back-transform a value from the analysis scale to the reporting scale. */
export function toReportingScale(value: number, scale: EffectScale): number {
  return scale === "ratio" ? Math.exp(value) : value;
}

function pooled(studies: readonly AnalysisStudy[], tauSquared: number): { effect: number; variance: number; weights: number[] } {
  const weights = studies.map(study => 1 / (study.standardError ** 2 + tauSquared));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (!Number.isFinite(total) || total <= 0 || weights.some(weight => weight <= 0)) {
    throw new MetaAnalysisInputError("Study precision is outside the numeric range this workbench supports.");
  }
  const effect = studies.reduce((sum, study, index) => sum + (weights[index]! / total) * study.effect, 0);
  return { effect, variance: 1 / total, weights };
}

function dersimonianLairdTauSquared(studies: readonly AnalysisStudy[]): { q: number; tauSquared: number } {
  const fixed = pooled(studies, 0);
  const q = studies.reduce((sum, study, index) => sum + fixed.weights[index]! * (study.effect - fixed.effect) ** 2, 0);
  const sumWeights = fixed.weights.reduce((sum, weight) => sum + weight, 0);
  const c = fixed.weights.reduce((sum, weight) => sum + weight * (1 - weight / sumWeights), 0);
  const tauSquared = c > 0 ? Math.max(0, (q - (studies.length - 1)) / c) : 0;
  if (!Number.isFinite(q) || !Number.isFinite(tauSquared)) {
    throw new MetaAnalysisInputError("Differences between study effects are outside the numeric range this workbench supports.");
  }
  return { q, tauSquared };
}

function randomEffect(studies: readonly AnalysisStudy[]): number {
  return pooled(studies, dersimonianLairdTauSquared(studies).tauSquared).effect;
}

/**
 * Fixed-effect and DerSimonian-Laird random-effects pooling with Cochran's Q, I-squared, tau-squared,
 * a Hartung-Knapp interval (never narrower than the Wald interval) and a prediction interval.
 */
export function runMetaAnalysis(studies: readonly AnalysisStudy[], confidenceLevel = 0.95): MetaAnalysisResult {
  if (studies.length < 2) throw new MetaAnalysisInputError("Enter at least two studies to pool.");
  for (const study of studies) {
    if (!Number.isFinite(study.effect) || !(study.standardError > 0) || !Number.isFinite(study.standardError)) {
      throw new MetaAnalysisInputError(`${study.label || "Study"}: needs a finite effect and a standard error above zero.`);
    }
  }
  if (!(confidenceLevel > 0.5 && confidenceLevel < 1)) throw new MetaAnalysisInputError("Confidence level must be between 0.5 and 1.");

  const k = studies.length;
  const df = k - 1;
  const upper = 1 - (1 - confidenceLevel) / 2;
  const z = normalQuantile(upper);
  if (!Number.isFinite(z)) throw new MetaAnalysisInputError("Confidence level is too close to one.");
  const { q, tauSquared } = dersimonianLairdTauSquared(studies);
  const fixed = pooled(studies, 0);
  const random = pooled(studies, tauSquared);
  const fixedSe = Math.sqrt(fixed.variance);
  const waldSe = Math.sqrt(random.variance);

  // Hartung-Knapp: rescale the variance by the weighted residual mean square and use a t reference.
  // The scale factor is floored at 1 so the adjusted interval is never narrower than the Wald one.
  const hartungKnapp = k >= 3;
  const residual = studies.reduce((sum, study, index) => sum + random.weights[index]! * (study.effect - random.effect) ** 2, 0) / df;
  const randomSe = hartungKnapp ? waldSe * Math.sqrt(Math.max(1, residual)) : waldSe;
  const randomCritical = hartungKnapp ? studentTQuantile(upper, df) : z;

  const fixedTotal = fixed.weights.reduce((sum, weight) => sum + weight, 0);
  const randomTotal = random.weights.reduce((sum, weight) => sum + weight, 0);

  const result: MetaAnalysisResult = {
    studyCount: k,
    confidenceLevel,
    fixed: { effect: fixed.effect, standardError: fixedSe, interval: { low: fixed.effect - z * fixedSe, high: fixed.effect + z * fixedSe } },
    random: {
      effect: random.effect,
      standardError: randomSe,
      interval: { low: random.effect - randomCritical * randomSe, high: random.effect + randomCritical * randomSe }
    },
    hartungKnapp,
    heterogeneity: {
      q,
      degreesOfFreedom: df,
      pValue: chiSquareUpperTail(q, df),
      tauSquared,
      tau: Math.sqrt(tauSquared),
      iSquaredPercent: q > 0 ? Math.max(0, ((q - df) / q) * 100) : 0,
      hSquared: q / df
    },
    predictionInterval: k >= 3
      ? (() => {
          const spread = studentTQuantile(upper, k - 2) * Math.sqrt(tauSquared + randomSe ** 2);
          return { low: random.effect - spread, high: random.effect + spread };
        })()
      : null,
    studies: studies.map((study, index) => ({
      id: study.id,
      label: study.label,
      effect: study.effect,
      interval: { low: study.effect - z * study.standardError, high: study.effect + z * study.standardError },
      fixedWeightPercent: (fixed.weights[index]! / fixedTotal) * 100,
      randomWeightPercent: (random.weights[index]! / randomTotal) * 100,
      leaveOneOutEffect: k > 2 ? randomEffect(studies.filter((_, other) => other !== index)) : null
    }))
  };
  const intervals = [result.fixed.interval, result.random.interval, result.predictionInterval, ...result.studies.map(study => study.interval)];
  if (intervals.some(interval => interval && (!Number.isFinite(interval.low) || !Number.isFinite(interval.high)))) {
    throw new MetaAnalysisInputError("An interval is outside the numeric range this workbench supports.");
  }
  return result;
}

/** Plain-language reading of I-squared, following the Cochrane Handbook's overlapping bands. */
export function describeHeterogeneity(iSquaredPercent: number): string {
  if (iSquaredPercent < 30) return "might not be important";
  if (iSquaredPercent < 50) return "may be moderate";
  if (iSquaredPercent < 75) return "may be substantial";
  return "is considerable";
}
