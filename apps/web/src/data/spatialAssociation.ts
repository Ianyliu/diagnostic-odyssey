import { createSeededRandom, studentTCdf } from "./statDistributions.ts";

/**
 * Spatial association statistics for area data (for example, counties).
 *
 * Weights are first-order contiguity, row-standardized: each area's "lag" is the mean of its
 * neighbours. Significance comes from random permutation of values over areas, so no distribution
 * is assumed. These describe geographic pattern in the supplied values only. They are not evidence
 * of cause, and with modelled small-area estimates part of any clustering is produced by the model.
 */

export type Adjacency = Readonly<Record<string, readonly string[]>>;

export interface SpatialSample {
  /** Area ids with a usable value (and at least one usable neighbour), in analysis order. */
  readonly ids: readonly string[];
  readonly values: readonly number[];
  /** Neighbour positions into `ids` for each area. */
  readonly neighbours: readonly (readonly number[])[];
  /** Areas dropped because their value was missing or they had no usable neighbour. */
  readonly excluded: readonly string[];
}

export interface PermutationTest {
  readonly statistic: number;
  readonly expected: number;
  /** (statistic - permutation mean) / permutation sd. */
  readonly zScore: number;
  /** Two-sided pseudo p-value: (extreme + 1) / (permutations + 1). */
  readonly pValue: number;
  readonly permutations: number;
}

export type LocalCluster = "high-high" | "low-low" | "high-low" | "low-high" | "not-significant";

export interface LocalMoran {
  readonly id: string;
  readonly value: number;
  /** Standardized value and standardized mean of neighbours. */
  readonly z: number;
  readonly lag: number;
  readonly statistic: number;
  readonly pValue: number;
  readonly cluster: LocalCluster;
}

export interface BivariateAssociation {
  readonly n: number;
  readonly pearson: { readonly r: number; readonly naivePValue: number };
  /** Bivariate Moran's I: each area's x against its neighbours' mean y. */
  readonly bivariateMoran: PermutationTest;
  /** Lee's L: correlation of the two neighbour-smoothed surfaces, scaled by their smoothing. */
  readonly leesL: PermutationTest;
}

export const DEFAULT_PERMUTATIONS = 999;
const DEFAULT_SEED = 20261210;

function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Standardize with the population standard deviation (divide by n), as Moran's I does. */
function standardize(values: readonly number[]): number[] {
  const centre = mean(values);
  const sd = Math.sqrt(values.reduce((sum, value) => sum + (value - centre) ** 2, 0) / values.length);
  if (!(sd > 0)) throw new RangeError("Values do not vary across areas, so spatial association is undefined.");
  return values.map(value => (value - centre) / sd);
}

function lagOf(z: readonly number[], neighbours: readonly (readonly number[])[]): number[] {
  return neighbours.map(list => list.reduce((sum, index) => sum + z[index]!, 0) / list.length);
}

function shuffled(values: readonly number[], random: () => number): number[] {
  const copy = [...values];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap]!, copy[index]!];
  }
  return copy;
}

function permutationTest(observed: number, expected: number, draws: readonly number[]): PermutationTest {
  const centre = mean(draws);
  const sd = Math.sqrt(draws.reduce((sum, value) => sum + (value - centre) ** 2, 0) / draws.length);
  const extreme = draws.filter(value => Math.abs(value - centre) >= Math.abs(observed - centre) - 1e-12).length;
  return {
    statistic: observed,
    expected,
    zScore: sd > 0 ? (observed - centre) / sd : 0,
    pValue: (extreme + 1) / (draws.length + 1),
    permutations: draws.length
  };
}

/**
 * Align one or more value maps with the adjacency structure. An area is kept only if every supplied
 * variable has a finite value there; links to dropped areas are removed, and an area left with no
 * neighbour is dropped too (repeated until stable) because its lag would be undefined.
 */
export function buildSpatialSamples(
  adjacency: Adjacency,
  ...variables: readonly Readonly<Record<string, number | null | undefined>>[]
): { samples: SpatialSample[]; excluded: string[] } {
  const all = Object.keys(adjacency).sort();
  let kept = new Set(all.filter(id => variables.every(values => Number.isFinite(values[id] ?? Number.NaN))));
  for (;;) {
    const next = new Set([...kept].filter(id => adjacency[id]!.some(neighbour => kept.has(neighbour))));
    if (next.size === kept.size) break;
    kept = next;
  }
  const ids = all.filter(id => kept.has(id));
  const position = new Map(ids.map((id, index) => [id, index]));
  const neighbours = ids.map(id => adjacency[id]!.filter(neighbour => kept.has(neighbour)).map(neighbour => position.get(neighbour)!));
  const excluded = all.filter(id => !kept.has(id));
  return {
    samples: variables.map(values => ({ ids, values: ids.map(id => values[id] as number), neighbours, excluded })),
    excluded
  };
}

function moranStatistic(z: readonly number[], neighbours: readonly (readonly number[])[]): number {
  const lag = lagOf(z, neighbours);
  // With row-standardized weights the weight sum equals n and z has unit variance, so I is the mean of z * lag.
  return z.reduce((sum, value, index) => sum + value * lag[index]!, 0) / z.length;
}

/** Global Moran's I with a permutation test. Positive: similar values sit next to each other. */
export function globalMoran(sample: SpatialSample, permutations = DEFAULT_PERMUTATIONS, seed = DEFAULT_SEED): PermutationTest {
  if (sample.ids.length < 4) throw new RangeError("At least four connected areas are needed.");
  const z = standardize(sample.values);
  const random = createSeededRandom(seed);
  const draws = Array.from({ length: permutations }, () => moranStatistic(shuffled(z, random), sample.neighbours));
  return permutationTest(moranStatistic(z, sample.neighbours), -1 / (z.length - 1), draws);
}

/**
 * Local Moran's I (LISA) with conditional permutation: each area's value is held fixed while the
 * other values are reshuffled among its neighbours' positions.
 */
export function localMoran(
  sample: SpatialSample,
  permutations = DEFAULT_PERMUTATIONS,
  seed = DEFAULT_SEED,
  alpha = 0.05
): LocalMoran[] {
  if (sample.ids.length < 4) throw new RangeError("At least four connected areas are needed.");
  const z = standardize(sample.values);
  const lag = lagOf(z, sample.neighbours);
  const random = createSeededRandom(seed);
  return sample.ids.map((id, index) => {
    const others = z.filter((_, other) => other !== index);
    const degree = sample.neighbours[index]!.length;
    const observed = z[index]! * lag[index]!;
    // Holding this area fixed leaves a mean of -z[i]/(n-1) among the eligible neighbours.
    const expected = -(z[index]! ** 2) / (z.length - 1);
    let extreme = 0;
    for (let draw = 0; draw < permutations; draw += 1) {
      // Partial Fisher-Yates: only the first `degree` positions are needed.
      let sum = 0;
      for (let pick = 0; pick < degree; pick += 1) {
        const swap = pick + Math.floor(random() * (others.length - pick));
        [others[pick], others[swap]] = [others[swap]!, others[pick]!];
        sum += others[pick]!;
      }
      const simulated = z[index]! * (sum / degree);
      if (Math.abs(simulated - expected) >= Math.abs(observed - expected) - 1e-12) extreme += 1;
    }
    const pValue = (extreme + 1) / (permutations + 1);
    const significant = pValue <= alpha;
    const cluster: LocalCluster = !significant
      ? "not-significant"
      : z[index]! >= 0
        ? lag[index]! >= 0 ? "high-high" : "high-low"
        : lag[index]! < 0 ? "low-low" : "low-high";
    return { id, value: sample.values[index]!, z: z[index]!, lag: lag[index]!, statistic: observed, pValue, cluster };
  });
}

/**
 * Association between two variables measured on the same areas.
 *
 * Pearson's r ignores geography, and its p-value assumes independent areas, which neighbouring
 * counties are not. Bivariate Moran's I and Lee's L use the map: both are tested by permuting
 * areas, which keeps each variable's distribution but breaks the spatial arrangement.
 */
export function bivariateAssociation(
  x: SpatialSample,
  y: SpatialSample,
  permutations = DEFAULT_PERMUTATIONS,
  seed = DEFAULT_SEED
): BivariateAssociation {
  const n = x.ids.length;
  if (n < 4 || y.ids.length !== n || x.ids.some((id, index) => y.ids[index] !== id)) {
    throw new RangeError("Both variables need the same four or more connected areas in the same order.");
  }
  const zx = standardize(x.values);
  const zy = standardize(y.values);
  const r = zx.reduce((sum, value, index) => sum + value * zy[index]!, 0) / n;
  const t = r * Math.sqrt((n - 2) / Math.max(1e-300, 1 - r * r));
  const naivePValue = Math.abs(r) >= 1 ? 0 : 2 * (1 - studentTCdf(Math.abs(t), n - 2));

  const cross = (a: readonly number[], b: readonly number[]) => {
    const lagB = lagOf(b, x.neighbours);
    return a.reduce((sum, value, index) => sum + value * lagB[index]!, 0) / n;
  };
  const lee = (a: readonly number[], b: readonly number[]) => {
    const lagA = lagOf(a, x.neighbours);
    const lagB = lagOf(b, x.neighbours);
    return lagA.reduce((sum, value, index) => sum + value * lagB[index]!, 0) / n;
  };

  const random = createSeededRandom(seed);
  const order = zx.map((_, index) => index);
  const crossDraws: number[] = [];
  const leeDraws: number[] = [];
  for (let draw = 0; draw < permutations; draw += 1) {
    // Bivariate Moran: y is rearranged over the map while x stays put.
    crossDraws.push(cross(zx, shuffled(zy, random)));
    // Lee's L: the (x, y) pairs move together, so r is preserved and only arrangement changes.
    const arrangement = shuffled(order, random);
    leeDraws.push(lee(arrangement.map(index => zx[index]!), arrangement.map(index => zy[index]!)));
  }

  return {
    n,
    pearson: { r, naivePValue },
    bivariateMoran: permutationTest(cross(zx, zy), 0, crossDraws),
    leesL: permutationTest(lee(zx, zy), mean(leeDraws), leeDraws)
  };
}

/** One-sentence reading of a permutation result for non-specialists. */
export function describeSpatialPattern(test: PermutationTest): string {
  if (test.pValue > 0.05) return "No clear geographic pattern: an arrangement like this is common when values are shuffled at random.";
  return test.statistic > test.expected
    ? "Clustered: neighbouring areas tend to have similar values more than random shuffling produces."
    : "Dispersed: neighbouring areas tend to have dissimilar values more than random shuffling produces.";
}
