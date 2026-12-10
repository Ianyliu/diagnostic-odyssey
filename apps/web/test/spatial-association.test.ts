import assert from "node:assert/strict";
import test from "node:test";
import {
  bivariateAssociation,
  buildSpatialSamples,
  describeSpatialPattern,
  globalMoran,
  localMoran,
  type Adjacency
} from "../src/data/spatialAssociation.ts";

const close = (actual: number, expected: number, tolerance: number, label = "") =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label} expected ${expected}, got ${actual}`);

/** Rook-contiguity lattice with ids "r-c". */
function lattice(rows: number, columns: number): Adjacency {
  const adjacency: Record<string, string[]> = {};
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < columns; c += 1) {
      adjacency[`${r}-${c}`] = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]
        .filter(([nr, nc]) => nr! >= 0 && nr! < rows && nc! >= 0 && nc! < columns)
        .map(([nr, nc]) => `${nr}-${nc}`);
    }
  }
  return adjacency;
}

function valuesFor(adjacency: Adjacency, f: (row: number, column: number) => number): Record<string, number> {
  return Object.fromEntries(Object.keys(adjacency).map(id => {
    const [row, column] = id.split("-").map(Number);
    return [id, f(row!, column!)];
  }));
}

test("a checkerboard is perfectly dispersed: Moran's I is exactly -1", () => {
  const grid = lattice(4, 4);
  const { samples } = buildSpatialSamples(grid, valuesFor(grid, (r, c) => ((r + c) % 2 === 0 ? 1 : -1)));
  const moran = globalMoran(samples[0]!);
  close(moran.statistic, -1, 1e-12);
  close(moran.expected, -1 / 15, 1e-12);
  assert.ok(moran.pValue <= 0.01, `p ${moran.pValue}`);
  assert.match(describeSpatialPattern(moran), /^Dispersed/);
});

test("a four-area chain split into two halves has Moran's I of exactly 0.5", () => {
  // Values 1, 1, -1, -1 on a line: neighbour means are 1, 0, 0, -1, so mean(z * lag) = (1 + 0 + 0 + 1) / 4.
  const chain: Adjacency = { a: ["b"], b: ["a", "c"], c: ["b", "d"], d: ["c"] };
  const { samples } = buildSpatialSamples(chain, { a: 1, b: 1, c: -1, d: -1 });
  close(globalMoran(samples[0]!, 99).statistic, 0.5, 1e-12);
});

test("a smooth gradient is clustered and the same seed gives the same p-value", () => {
  const grid = lattice(6, 6);
  const { samples } = buildSpatialSamples(grid, valuesFor(grid, r => r));
  const first = globalMoran(samples[0]!, 999, 42);
  const second = globalMoran(samples[0]!, 999, 42);
  assert.deepEqual(first, second);
  assert.ok(first.statistic > 0.6, `I ${first.statistic}`);
  assert.equal(first.pValue, 1 / 1000, "no shuffle of a perfect gradient is as clustered");
  assert.ok(first.zScore > 5);
  assert.match(describeSpatialPattern(first), /^Clustered/);
  assert.equal(first.permutations, 999);
});

test("local Moran's I finds the high and low ends of a gradient and nothing in the middle", () => {
  const grid = lattice(6, 6);
  const { samples } = buildSpatialSamples(grid, valuesFor(grid, r => r));
  const local = localMoran(samples[0]!, 999, 7);
  const byId = new Map(local.map(row => [row.id, row]));
  assert.equal(byId.get("5-2")!.cluster, "high-high");
  assert.equal(byId.get("0-3")!.cluster, "low-low");
  assert.ok(local.filter(row => row.id.startsWith("2-") || row.id.startsWith("3-")).every(row => row.cluster === "not-significant"));
  // Local statistics average to the global one (a defining property of a LISA).
  const meanLocal = local.reduce((sum, row) => sum + row.statistic, 0) / local.length;
  close(meanLocal, globalMoran(samples[0]!, 99).statistic, 1e-12);
  assert.ok(local.every(row => row.pValue > 0 && row.pValue <= 1));
});

test("a single high value among low neighbours is a high-low outlier", () => {
  const grid = lattice(5, 5);
  const { samples } = buildSpatialSamples(grid, valuesFor(grid, (r, c) => (r === 2 && c === 2 ? 50 : (r * 5 + c) % 3)));
  const centre = localMoran(samples[0]!, 999, 3).find(row => row.id === "2-2")!;
  assert.ok(centre.z > 0 && centre.lag < 0);
  assert.ok(centre.statistic < 0);
});

test("bivariate statistics reduce to the univariate ones when the two variables are identical or opposite", () => {
  const chain: Adjacency = { a: ["b"], b: ["a", "c"], c: ["b", "d"], d: ["c"] };
  const x = { a: 1, b: 1, c: -1, d: -1 };
  const same = buildSpatialSamples(chain, x, x).samples;
  const identical = bivariateAssociation(same[0]!, same[1]!, 99);
  close(identical.pearson.r, 1, 1e-12);
  close(identical.bivariateMoran.statistic, 0.5, 1e-12);
  assert.equal(identical.bivariateMoran.expected, 0);
  assert.throws(() => bivariateAssociation(same[0]!, { ...same[1]!, ids: [...same[1]!.ids].reverse() }), /same order/);
  // Lee's L of a variable with itself is the mean squared neighbour mean: (1 + 0 + 0 + 1) / 4.
  close(identical.leesL.statistic, 0.5, 1e-12);

  const opposite = buildSpatialSamples(chain, x, { a: -1, b: -1, c: 1, d: 1 }).samples;
  const reversed = bivariateAssociation(opposite[0]!, opposite[1]!, 99);
  close(reversed.pearson.r, -1, 1e-12);
  close(reversed.bivariateMoran.statistic, -0.5, 1e-12);
  close(reversed.leesL.statistic, -0.5, 1e-12);
});

test("local permutation extremeness is measured on both sides of the conditional mean", () => {
  const chain: Adjacency = { a: ["b"], b: ["a", "c"], c: ["b", "d"], d: ["c"] };
  const { samples } = buildSpatialSamples(chain, { a: 0, b: 6, c: 5, d: 8 });
  const last = localMoran(samples[0]!, 99).find(row => row.id === "d")!;
  // With d held fixed, c is the closest of the three neighbours to their conditional mean.
  assert.equal(last.pValue, 1);
});

test("two co-located gradients are spatially associated; a gradient and a checkerboard are not", () => {
  const grid = lattice(6, 6);
  const gradient = valuesFor(grid, r => r);
  const shifted = valuesFor(grid, (r, c) => r * 2 + (c % 2) * 0.1);
  const paired = buildSpatialSamples(grid, gradient, shifted).samples;
  const associated = bivariateAssociation(paired[0]!, paired[1]!, 999, 11);
  assert.ok(associated.pearson.r > 0.99);
  assert.ok(associated.bivariateMoran.statistic > 0.6);
  assert.ok(associated.bivariateMoran.pValue <= 0.01);
  assert.ok(associated.leesL.statistic > 0.5);
  assert.ok(associated.leesL.pValue <= 0.01);
  assert.equal(associated.n, 36);

  const board = valuesFor(grid, (r, c) => ((r + c) % 2 === 0 ? 1 : -1));
  const mixed = buildSpatialSamples(grid, gradient, board).samples;
  const unrelated = bivariateAssociation(mixed[0]!, mixed[1]!, 999, 11);
  close(unrelated.pearson.r, 0, 1e-12);
  assert.ok(Math.abs(unrelated.bivariateMoran.statistic) < 0.05);
  assert.ok(unrelated.bivariateMoran.pValue > 0.2);
  assert.ok(unrelated.pearson.naivePValue > 0.99);
});

test("areas with missing values, and areas they leave without neighbours, are excluded and reported", () => {
  // d is missing; e only touches d, so e has no usable neighbour and must go too.
  const full: Adjacency = { a: ["b", "c", "f"], b: ["a", "c"], c: ["a", "b", "d"], d: ["c", "e"], e: ["d"], f: ["a"] };
  const { samples, excluded } = buildSpatialSamples(full, { a: 1, b: 2, c: 3, d: null, e: 5, f: 6 });
  assert.deepEqual(excluded, ["d", "e"]);
  assert.deepEqual(samples[0]!.ids, ["a", "b", "c", "f"]);
  assert.deepEqual(samples[0]!.neighbours, [[1, 2, 3], [0, 2], [0, 1], [0]]);
  assert.deepEqual(samples[0]!.values, [1, 2, 3, 6]);
});

test("degenerate inputs fail with a reason instead of returning a statistic", () => {
  const grid = lattice(3, 3);
  const flat = buildSpatialSamples(grid, valuesFor(grid, () => 4)).samples[0]!;
  assert.throws(() => globalMoran(flat, 9), /do not vary/);
  const tiny = buildSpatialSamples({ a: ["b"], b: ["a"] }, { a: 1, b: 2 }).samples[0]!;
  assert.throws(() => globalMoran(tiny, 9), /At least four/);
  assert.throws(() => localMoran(tiny, 9), /At least four/);
});
