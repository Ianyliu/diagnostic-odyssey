/**
 * Evidence access for the prototypes. Everything is read through the application's own loaders,
 * so the active reviewed-artifact selection stays authoritative. Nothing here changes a value.
 */
import type { ArtifactBundle, Estimate, LocalContextArtifact, LocalContextRecord } from "@diagnostic-odyssey/contracts";
import { loadReviewedMepsArtifact } from "../../apps/web/src/data/reviewedArtifact.ts";
import { loadReviewedWvLocalContextArtifact } from "../../apps/web/src/data/reviewedLocalContext.ts";
import { loadCountyCandidate, type CountyCandidate } from "../../apps/web/src/data/countyCandidate.ts";
import { selectHeadlineFindings } from "../../apps/web/src/data/headlineFindings.ts";
import { figureFromCountyValue, figureFromEstimate, figureFromLocalRecord, type FigureModel } from "./figure.ts";

export interface Evidence {
  readonly bundle: ArtifactBundle;
  readonly local: LocalContextArtifact;
}

/** The reviewed national bundle and the reviewed West Virginia context, validated by the application's loaders. */
export function loadEvidence(): Evidence {
  return { bundle: loadReviewedMepsArtifact(), local: loadReviewedWvLocalContextArtifact() };
}

export interface NationalFigure {
  readonly figure: FigureModel;
  readonly estimate: Estimate;
  readonly domainId: string;
  readonly domainLabel: string;
}

/** Every national estimate in the bundle, in the bundle's order, each as a figure. */
export function listNationalFigures(bundle: ArtifactBundle): NationalFigure[] {
  return bundle.burden_domains.flatMap(domain =>
    domain.measures.map(estimate => ({
      figure: figureFromEstimate(estimate, bundle.context.evidence_year),
      estimate,
      domainId: domain.domain_id,
      domainLabel: domain.label
    }))
  );
}

/** Plain names for the three burden domains in this edition; the bundle's own labels stay available. */
export const DOMAIN_PLAIN_NAMES: Readonly<Record<string, string>> = Object.freeze({
  "economic-healthcare": "Spending and use of care",
  "healthcare-work-admin": "Time spent on paperwork and visits",
  "mental-human": "Distress screens"
});

export interface HeadlineFigure {
  readonly figure: FigureModel;
  readonly estimate: Estimate;
  /** The application's reviewed plain-language label for this headline. */
  readonly plainLabel: string;
}

/** The application's four headline findings (same identity gate as the Burden page). */
export function listHeadlineFigures(bundle: ArtifactBundle): HeadlineFigure[] {
  return selectHeadlineFindings(bundle).map(({ spec, estimate }) => ({
    figure: figureFromEstimate(estimate, bundle.context.evidence_year),
    estimate,
    plainLabel: spec.label(estimate)
  }));
}

export interface LocalFigure {
  readonly figure: FigureModel;
  readonly record: LocalContextRecord;
  readonly group: "primary-care" | "mental-health" | "census";
  /** True for the handful of indicators worth showing before the full list. */
  readonly lead: boolean;
}

const LEAD_LOCAL = new Set([
  "wv.hrsa.primary-care.designated-distinct-count",
  "wv.hrsa.mental-health.designated-distinct-count",
  "wv.acs.uninsured_pct",
  "wv.acs.no_vehicle_pct",
  "wv.acs.broadband_pct",
  "wv.acs.poverty_pct"
]);

/** Every reviewed local indicator, each as a figure. */
export function listLocalFigures(local: LocalContextArtifact): LocalFigure[] {
  return local.indicators.map(record => ({
    figure: figureFromLocalRecord(record, local.manifest.artifact_version),
    record,
    group: record.indicator_id.includes(".primary-care.") ? "primary-care" : record.indicator_id.includes(".mental-health.") ? "mental-health" : "census",
    lead: LEAD_LOCAL.has(record.indicator_id)
  }));
}

export const LOCAL_GROUP_NAMES: Readonly<Record<LocalFigure["group"], string>> = Object.freeze({
  "primary-care": "Primary care shortage designations (HRSA)",
  "mental-health": "Mental health shortage designations (HRSA)",
  census: "Access conditions from the Census (ACS)"
});

export interface FlaggedCountyCandidate {
  readonly candidate: CountyCandidate;
  readonly reviewStatus: "candidate_unreviewed";
  /** The candidate's own limitation statements; the first says it is excluded from the brief and every export. */
  readonly limitations: readonly string[];
}

/** The county layer, always returned with its unreviewed status attached. */
export function loadCountyCandidateFlagged(): FlaggedCountyCandidate {
  const candidate = loadCountyCandidate();
  return { candidate, reviewStatus: candidate.manifest.release_status, limitations: candidate.limitations };
}

/** One indicator's county figures (class "candidate-unreviewed", never citable). */
export function listCountyFigures(flagged: FlaggedCountyCandidate, indicatorId: string): { fips: string; name: string; figure: FigureModel }[] {
  const indicator = flagged.candidate.indicators.find(candidate => candidate.indicator_id === indicatorId);
  if (!indicator) return [];
  return flagged.candidate.counties.map(county => {
    const value = county.values[indicatorId] ?? null;
    return {
      fips: county.fips,
      name: county.name,
      figure: figureFromCountyValue(
        indicator, county.name, county.fips,
        value?.value ?? null, value?.interval_low ?? null, value?.interval_high ?? null,
        flagged.candidate.manifest.artifact_version
      )
    };
  });
}

export type GapClosure = "reviewed-research" | "future-release" | "review-of-candidate";

/** Information that does not exist in this edition. Each entry is derived from the artifacts, not invented. */
export interface EvidenceGap {
  readonly id: string;
  readonly title: string;
  readonly statement: string;
  /** What could close the gap. No local data request closes any of these. */
  readonly closure: GapClosure;
  readonly closureText: string;
}

/** Scientific and coverage gaps. A local data request closes none of them. */
export function listEvidenceGaps(evidence: Evidence, flagged: FlaggedCountyCandidate | null): EvidenceGap[] {
  const gaps: EvidenceGap[] = [];
  if (evidence.bundle.evidence.length === 0) {
    gaps.push({
      id: "gap.intervention-effect",
      title: "Whether the program changes anything",
      statement: "No reviewed study in this edition estimates what navigation support changes. The plan's shorter window is an assumption.",
      closure: "reviewed-research",
      closureText: "Needs reviewed intervention research. Local operating data cannot show that a program works."
    });
  }
  if (!evidence.bundle.burden_domains.some(domain => domain.domain_id === "work-function")) {
    gaps.push({
      id: "gap.work-function",
      title: "Work and daily function",
      statement: "No national work or function measure has been released for this group. Missing does not mean zero.",
      closure: "future-release",
      closureText: "Needs a reviewed measure in a later release."
    });
  }
  if (evidence.local.indicators.some(record => record.prohibited_interpretation.some(text => /prevalence/i.test(text)))) {
    gaps.push({
      id: "gap.local-prevalence",
      title: `How many people in ${evidence.local.geography.geography_name} have Long COVID, and what their care costs`,
      statement: `No reviewed figure estimates Long COVID in ${evidence.local.geography.geography_name}. The national figures cannot be scaled down to the state.`,
      closure: "reviewed-research",
      closureText: "Needs a reviewed local estimate. Scaling a national figure is not one."
    });
  }
  if (evidence.local.indicators.every(record => record.geography_type === "state")) {
    gaps.push({
      id: "gap.county-context",
      title: "Reviewed county-level context",
      statement: flagged
        ? `County indicators exist as an unreviewed candidate (${flagged.candidate.geography.county_count} counties). They are not part of the reviewed release.`
        : "No reviewed county-level indicator is in this edition.",
      closure: flagged ? "review-of-candidate" : "future-release",
      closureText: flagged ? "Needs review of the candidate before any county value can be cited." : "Needs a reviewed county release."
    });
  }
  return gaps;
}
