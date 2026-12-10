import candidateJson from "../../../../artifacts/candidates/local-context-wv-county-places-candidate-20261210T153639Z/county-context.candidate.json" with { type: "json" };
import type { Adjacency } from "./spatialAssociation.ts";

/**
 * County-level candidate for the map preview.
 *
 * This is NOT part of the reviewed release. It is loaded only by the county map, is labelled
 * unreviewed wherever it appears, and is never passed to the Planning Brief, the AI handoff or any
 * export. Promotion to a reviewed layer goes through docs/analytical-release-workflow.md.
 */
export const COUNTY_CANDIDATE_VERSION = "local-context-wv-county-places-candidate-20261210T153639Z";

export interface CountyIndicator {
  readonly indicator_id: string;
  readonly label: string;
  readonly definition: string;
  readonly unit: string;
  readonly category: string;
  readonly source_ref: string;
  readonly source_measure_id: string;
  readonly source_release_vintage: string;
  readonly estimate_type: string;
  readonly interval_label: string;
}

export interface CountyValue {
  readonly value: number;
  readonly interval_low: number | null;
  readonly interval_high: number | null;
}

export interface CountyRecord {
  readonly fips: string;
  readonly name: string;
  /** SVG path data, already projected into the artifact's view box. */
  readonly path: string;
  readonly centroid: readonly [number, number];
  readonly values: Readonly<Record<string, CountyValue | null>>;
}

export interface CountyCandidate {
  readonly manifest: {
    readonly artifact_version: string;
    readonly release_status: "candidate_unreviewed";
    readonly generated_at: string;
    readonly code_commit: string | null;
    readonly generator: string;
  };
  readonly geography: { readonly state: string; readonly state_fips: string; readonly geography_type: "county"; readonly county_count: number };
  readonly indicators: readonly CountyIndicator[];
  readonly view_box: readonly [number, number, number, number];
  readonly counties: readonly CountyRecord[];
  readonly adjacency: Adjacency;
  readonly sources: readonly { readonly source_name: string; readonly source_locator: string; readonly sha256: string; readonly retrieved_at: string }[];
  readonly limitations: readonly string[];
}

/** Fail closed if the file is ever swapped for something that is not this unreviewed candidate. */
export function assertCountyCandidate(value: unknown): CountyCandidate {
  const candidate = value as CountyCandidate;
  if (candidate?.manifest?.artifact_version !== COUNTY_CANDIDATE_VERSION) {
    throw new Error("County candidate version does not match the version this build expects.");
  }
  if (candidate.manifest.release_status !== "candidate_unreviewed") {
    throw new Error("County layer must be an unreviewed candidate; reviewed layers load through the reviewed-artifact path.");
  }
  if (!candidate.manifest.code_commit || !/^[0-9a-f]{40}$/.test(candidate.manifest.code_commit)) {
    throw new Error("County candidate is missing its verified generator revision.");
  }
  if (candidate.geography.geography_type !== "county" || candidate.counties.length !== candidate.geography.county_count) {
    throw new Error("County candidate geography is inconsistent.");
  }
  const ids = new Set(candidate.counties.map(county => county.fips));
  if (ids.size !== candidate.counties.length || Object.keys(candidate.adjacency).length !== ids.size) {
    throw new Error("County candidate adjacency does not match its counties.");
  }
  for (const county of candidate.counties) {
    const neighbours = candidate.adjacency[county.fips];
    if (!neighbours?.length || new Set(neighbours).size !== neighbours.length || neighbours.some(fips =>
      fips === county.fips || !ids.has(fips) || !candidate.adjacency[fips]?.includes(county.fips)
    )) {
      throw new Error(`County ${county.fips} has invalid adjacency.`);
    }
    if (!/^[ML0-9.,\-Z]+$/.test(county.path)) throw new Error(`County ${county.fips} has an unexpected boundary path.`);
    for (const indicator of candidate.indicators) {
      const entry = county.values[indicator.indicator_id];
      if (entry !== null && (!entry || !Number.isFinite(entry.value) || entry.value < 0 || entry.value > 100 ||
        (entry.interval_low !== null && (!Number.isFinite(entry.interval_low) || entry.interval_low > entry.value)) ||
        (entry.interval_high !== null && (!Number.isFinite(entry.interval_high) || entry.interval_high < entry.value)))) {
        throw new Error(`County ${county.fips} has an invalid value for ${indicator.indicator_id}.`);
      }
    }
  }
  return candidate;
}

export function loadCountyCandidate(): CountyCandidate {
  return assertCountyCandidate(candidateJson);
}

/** Values of one indicator keyed by county FIPS, with missing values kept as null. */
export function indicatorValues(candidate: CountyCandidate, indicatorId: string): Record<string, number | null> {
  return Object.fromEntries(candidate.counties.map(county => [county.fips, county.values[indicatorId]?.value ?? null]));
}

/**
 * Class breaks at equal-count quantiles. Returns the upper bound of every class except the last,
 * so `classCount` classes give `classCount - 1` breaks. Ties can make classes uneven; that is
 * reported by the legend counts rather than hidden.
 */
export function quantileBreaks(values: readonly number[], classCount = 5): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return [];
  const breaks: number[] = [];
  for (let k = 1; k < classCount; k += 1) {
    const position = (k / classCount) * (sorted.length - 1);
    const lower = Math.floor(position);
    const upper = Math.ceil(position);
    breaks.push(sorted[lower]! + (sorted[upper]! - sorted[lower]!) * (position - lower));
  }
  return breaks;
}

/** Zero-based class of a value: the number of breaks it exceeds. */
export function classify(value: number, breaks: readonly number[]): number {
  return breaks.filter(limit => value > limit).length;
}
