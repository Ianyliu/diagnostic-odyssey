import assert from "node:assert/strict";
import test from "node:test";
import {
  describeHeterogeneity,
  MetaAnalysisInputError,
  runMetaAnalysis,
  toAnalysisStudy,
  toReportingScale,
  type AnalysisStudy
} from "../src/data/metaAnalysis.ts";
import {
  chiSquareUpperTail,
  createSeededRandom,
  normalCdf,
  normalQuantile,
  studentTCdf,
  studentTQuantile
} from "../src/data/statDistributions.ts";

const close = (actual: number, expected: number, tolerance: number, label = "") =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label} expected ${expected}, got ${actual}`);

test("distribution functions reproduce standard table values", () => {
  close(normalQuantile(0.975), 1.959964, 1e-6, "z 0.975");
  close(normalQuantile(0.5), 0, 1e-9, "z 0.5");
  close(normalCdf(-1.959964), 0.025, 1e-7, "Phi(-1.96)");
  close(studentTQuantile(0.975, 1), 12.706205, 1e-5, "t 1");
  close(studentTQuantile(0.975, 2), 4.302653, 1e-6, "t 2");
  close(studentTQuantile(0.975, 10), 2.228139, 1e-6, "t 10");
  close(studentTQuantile(0.975, 12), 2.178813, 1e-6, "t 12");
  close(studentTCdf(2.228139, 10), 0.975, 1e-7, "T cdf");
  close(studentTCdf(-2.228139, 10), 0.025, 1e-7, "T cdf lower");
  close(chiSquareUpperTail(3.841459, 1), 0.05, 1e-7, "chi-square 1 df");
  close(chiSquareUpperTail(21.02607, 12), 0.05, 1e-6, "chi-square 12 df");
  assert.equal(chiSquareUpperTail(0, 3), 1);
});

test("seeded random numbers are reproducible and uniform in [0, 1)", () => {
  const a = createSeededRandom(7);
  const b = createSeededRandom(7);
  const drawsA = Array.from({ length: 2000 }, () => a());
  assert.deepEqual(drawsA, Array.from({ length: 2000 }, () => b()));
  assert.ok(drawsA.every(value => value >= 0 && value < 1));
  close(drawsA.reduce((sum, value) => sum + value, 0) / drawsA.length, 0.5, 0.03, "mean");
  assert.notDeepEqual(drawsA.slice(0, 5), Array.from({ length: 5 }, createSeededRandom(8)));
});

test("a hand-checkable three-study example gives the textbook quantities", () => {
  // Effects 0, 0, 3 with unit variance: mean 1, Q = 6 on 2 df, C = 2, so tau-squared = 2 and I-squared = 66.7%.
  const studies: AnalysisStudy[] = [0, 0, 3].map((effect, index) => ({ id: `s${index}`, label: `S${index}`, effect, standardError: 1 }));
  const result = runMetaAnalysis(studies);
  close(result.fixed.effect, 1, 1e-12);
  close(result.fixed.standardError, Math.sqrt(1 / 3), 1e-12);
  close(result.heterogeneity.q, 6, 1e-12);
  assert.equal(result.heterogeneity.degreesOfFreedom, 2);
  close(result.heterogeneity.tauSquared, 2, 1e-12);
  close(result.heterogeneity.iSquaredPercent, 200 / 3, 1e-9);
  close(result.heterogeneity.hSquared, 3, 1e-12);
  close(result.heterogeneity.pValue, Math.exp(-3), 1e-9, "chi-square 2 df upper tail is exp(-Q/2)");
  // Random-effects weights are equal (1/3 each), so the pooled effect stays 1 with standard error 1.
  close(result.random.effect, 1, 1e-12);
  close(result.random.standardError, 1, 1e-12);
  assert.equal(result.hartungKnapp, true);
  close(result.random.interval.high - result.random.effect, 4.302653, 1e-5, "t(2) half-width");
  // Prediction interval: t(1) * sqrt(tau-squared + se-squared) = 12.706 * sqrt(3).
  assert.ok(result.predictionInterval);
  close(result.predictionInterval.high - 1, 12.706205 * Math.sqrt(3), 1e-4);
  for (const study of result.studies) close(study.randomWeightPercent, 100 / 3, 1e-9);
  close(result.studies[2]!.leaveOneOutEffect!, 0, 1e-12, "dropping the outlier leaves two zero-effect studies");
});

test("the BCG vaccine trials reproduce the published DerSimonian-Laird analysis", () => {
  // Log risk ratios and variances of the 13 BCG trials (Colditz et al. 1994), the standard worked example.
  const effects = [-0.8893, -1.5854, -1.3481, -1.4416, -0.2175, -0.7861, -1.6209, 0.012, -0.4694, -1.3713, -0.3394, 0.4459, -0.0173];
  const variances = [0.3256, 0.1946, 0.4154, 0.02, 0.0512, 0.0069, 0.223, 0.004, 0.0564, 0.073, 0.0124, 0.5325, 0.0714];
  const studies = effects.map((effect, index) => ({ id: `t${index + 1}`, label: `Trial ${index + 1}`, effect, standardError: Math.sqrt(variances[index]!) }));
  const result = runMetaAnalysis(studies);
  close(result.fixed.effect, -0.432137, 1e-5, "fixed effect");
  close(result.fixed.standardError, 0.040571, 1e-5, "fixed se");
  close(result.heterogeneity.q, 151.8149, 1e-3, "Q");
  close(result.heterogeneity.tauSquared, 0.308396, 1e-5, "tau-squared");
  close(result.heterogeneity.iSquaredPercent, 92.0956, 1e-3, "I-squared");
  assert.ok(result.heterogeneity.pValue < 1e-20);
  close(result.random.effect, -0.714084, 1e-5, "random effect");
  close(result.random.standardError, 0.180691, 1e-5, "Hartung-Knapp se");
  close(result.random.interval.low, -1.10778, 1e-4);
  close(result.random.interval.high, -0.32039, 1e-4);
  assert.ok(result.predictionInterval);
  close(result.predictionInterval.low, -1.99943, 1e-3);
  close(result.predictionInterval.high, 0.57127, 1e-3);
  close(result.studies[0]!.randomWeightPercent, 5.034, 1e-3);
  close(result.studies[0]!.leaveOneOutEffect!, -0.705097, 1e-5);
  close(result.studies.reduce((sum, study) => sum + study.randomWeightPercent, 0), 100, 1e-9);
  close(result.studies.reduce((sum, study) => sum + study.fixedWeightPercent, 0), 100, 1e-9);
  // Pooled risk ratio about 0.49 on the reporting scale.
  close(toReportingScale(result.random.effect, "ratio"), 0.4896, 1e-3);
  assert.equal(describeHeterogeneity(result.heterogeneity.iSquaredPercent), "is considerable");
});

test("homogeneous studies give zero tau-squared and identical fixed and random estimates", () => {
  const studies: AnalysisStudy[] = [0.2, 0.2, 0.2, 0.2].map((effect, index) => ({ id: `h${index}`, label: `H${index}`, effect, standardError: 0.1 * (index + 1) }));
  const result = runMetaAnalysis(studies);
  assert.equal(result.heterogeneity.tauSquared, 0);
  assert.equal(result.heterogeneity.iSquaredPercent, 0);
  close(result.random.effect, result.fixed.effect, 1e-12);
  // Hartung-Knapp is floored at the Wald width: it can never be narrower.
  close(result.random.standardError, result.fixed.standardError, 1e-12);
  assert.equal(describeHeterogeneity(0), "might not be important");
});

test("two studies pool with a Wald interval and no prediction interval", () => {
  const result = runMetaAnalysis([
    { id: "a", label: "A", effect: 0, standardError: 1 },
    { id: "b", label: "B", effect: 1, standardError: 1 }
  ]);
  assert.equal(result.hartungKnapp, false);
  assert.equal(result.predictionInterval, null);
  close(result.random.effect, 0.5, 1e-12);
  assert.equal(result.studies[0]!.leaveOneOutEffect, null);
});

test("reported ratios are analysed on the log scale and round-trip to the reporting scale", () => {
  const study = toAnalysisStudy({ id: "r", label: "R", estimate: 0.8, intervalLow: 0.64, intervalHigh: 1 }, "ratio");
  close(study.effect, Math.log(0.8), 1e-12);
  close(study.standardError, (Math.log(1) - Math.log(0.64)) / (2 * 1.959964), 1e-6);
  close(toReportingScale(study.effect, "ratio"), 0.8, 1e-12);
  const difference = toAnalysisStudy({ id: "d", label: "D", estimate: -1.5, intervalLow: -3.46, intervalHigh: 0.46 }, "difference");
  close(difference.effect, -1.5, 1e-12);
  close(difference.standardError, 1, 1e-3);
});

test("invalid inputs are rejected with a reason instead of producing a number", () => {
  const base = { id: "x", label: "Study X" };
  assert.throws(() => toAnalysisStudy({ ...base, estimate: 1, intervalLow: 2, intervalHigh: 1.5 }, "difference"), /lower bound must be below/);
  assert.throws(() => toAnalysisStudy({ ...base, estimate: 5, intervalLow: 1, intervalHigh: 2 }, "difference"), /inside its interval/);
  assert.throws(() => toAnalysisStudy({ ...base, estimate: 0.5, intervalLow: 0, intervalHigh: 2 }, "ratio"), /above zero/);
  assert.throws(() => toAnalysisStudy({ ...base, estimate: Number.NaN, intervalLow: 0, intervalHigh: 1 }, "difference"), MetaAnalysisInputError);
  assert.throws(() => runMetaAnalysis([{ id: "a", label: "A", effect: 0, standardError: 1 }]), /at least two studies/);
  assert.throws(() => runMetaAnalysis([
    { id: "a", label: "A", effect: 0, standardError: 0 },
    { id: "b", label: "B", effect: 1, standardError: 1 }
  ]), /standard error above zero/);
});
