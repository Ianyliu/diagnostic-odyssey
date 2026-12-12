import {
  canDisplayDistributionSummary,
  canExportEstimate,
  type ArtifactBundle,
  type Estimate,
  type LocalContextArtifact,
  type LocalContextRecord
} from "@diagnostic-odyssey/contracts";
import {
  formatEstimateInterval,
  formatEstimateRange,
  formatEstimateValue,
  formatIntervalLabel,
  formatLocalContextValue,
  formatNativeValue,
  loadReviewedMepsArtifact,
  loadReviewedWvLocalContextArtifact
} from "./app.ts";

/* ------------------------------------------------------------------ loading (fails closed) -- */

export interface EvidenceState {
  bundle: ArtifactBundle;
  localContext: LocalContextArtifact | null;
  localContextStatus: "loaded" | "error";
  localContextError: string | null;
}

/**
 * Mirrors ArtifactContext: the national bundle is required (any failure is a whole-app error),
 * while a West Virginia failure leaves national evidence usable and marks local context "error".
 */
export function loadEvidence(): EvidenceState {
  const bundle = loadReviewedMepsArtifact();
  try {
    return { bundle, localContext: loadReviewedWvLocalContextArtifact(), localContextStatus: "loaded", localContextError: null };
  } catch (cause) {
    return { bundle, localContext: null, localContextStatus: "error", localContextError: cause instanceof Error ? cause.message : String(cause) };
  }
}

/* ------------------------------------------------------------------ national estimates ------- */

export type ShelfId = "who" | "spending" | "care" | "time" | "distress";

export interface Shelf {
  id: ShelfId;
  title: string;
  question: string;
  domainId: string;
}

/** Presentation groups inside the three reviewed domains. The domain id is kept for provenance. */
export const SHELVES: readonly Shelf[] = [
  { id: "who", title: "Who is counted", question: "How many adults does the national evidence describe?", domainId: "economic-healthcare" },
  { id: "spending", title: "Spending", question: "What was spent on their health care, from all causes?", domainId: "economic-healthcare" },
  { id: "care", title: "Care used", question: "How much care did they use, for any reason?", domainId: "economic-healthcare" },
  { id: "time", title: "Time and paperwork", question: "How much time went on visits, bills and paperwork?", domainId: "healthcare-work-admin" },
  { id: "distress", title: "Distress screens", question: "How many screened for distress or depressive symptoms?", domainId: "mental-human" }
];

interface MeasureCopy {
  shelf: ShelfId;
  /** Plain label. It keeps every qualifier of the reviewed label: all causes, mean, annualized, screen. */
  plain: string;
  /** Unit phrase shown beside the figure (the figure itself is production-formatted). */
  unitPhrase: string;
  /** A one-line caution that travels with the figure wherever it is shown large. */
  caution?: string;
}

const M: Record<string, MeasureCopy> = {
  "meps24-current-long-covid-population": { shelf: "who", plain: "U.S. adults aged 18–64 with current Long COVID", unitPhrase: "adults", caution: "A national count, not a West Virginia figure." },
  "meps24-gross-all-cause-spending-total": { shelf: "spending", plain: "Health care spending from all causes, total", unitPhrase: "in 2024", caution: "All causes and all payers, not the cost caused by Long COVID." },
  "meps24-gross-all-cause-spending-mean": { shelf: "spending", plain: "Health care spending from all causes, per person (mean)", unitPhrase: "per person in 2024", caution: "All causes, not the cost caused by Long COVID." },
  "meps24-out-of-pocket-spending-total": { shelf: "spending", plain: "Of which paid out of pocket, total", unitPhrase: "in 2024" },
  "meps24-out-of-pocket-spending-mean": { shelf: "spending", plain: "Of which paid out of pocket, per person (mean)", unitPhrase: "per person in 2024" },
  "meps24-office-based-provider-visits-mean": { shelf: "care", plain: "Office-based provider visits per person, all causes (mean)", unitPhrase: "visits per person per year" },
  "meps24-office-based-provider-visits-any": { shelf: "care", plain: "Had at least one office-based provider visit, any cause", unitPhrase: "of adults" },
  "meps24-outpatient-provider-visits-mean": { shelf: "care", plain: "Outpatient department visits per person, all causes (mean)", unitPhrase: "visits per person per year" },
  "meps24-outpatient-provider-visits-any": { shelf: "care", plain: "Had at least one outpatient department visit, any cause", unitPhrase: "of adults" },
  "meps24-emergency-room-visits-mean": { shelf: "care", plain: "Emergency-room visits per person, all causes (mean)", unitPhrase: "visits per person per year" },
  "meps24-emergency-room-visits-any": { shelf: "care", plain: "Had at least one emergency-room visit, any cause", unitPhrase: "of adults" },
  "meps24-hospital-discharges-mean": { shelf: "care", plain: "Hospital discharges per person, all causes (mean)", unitPhrase: "discharges per person per year" },
  "meps24-hospital-discharges-any": { shelf: "care", plain: "Had at least one hospital discharge, any cause", unitPhrase: "of adults" },
  "meps24-own-medical-visit-time-mean": { shelf: "time", plain: "Annualized hours on own medical visits and prescriptions (mean)", unitPhrase: "hours per person per year", caution: "Reported in a later survey; not time caused by Long COVID." },
  "meps24-medical-bills-insurance-time-mean": { shelf: "time", plain: "Annualized hours managing medical bills and insurance (mean)", unitPhrase: "hours per person per year", caution: "Reported in a later survey; not time caused by Long COVID." },
  "meps24-healthcare-paperwork-time-mean": { shelf: "time", plain: "Annualized hours on health care paperwork and navigation (mean)", unitPhrase: "hours per person per year", caution: "Reported in a later survey; not time caused by Long COVID." },
  "meps24-prior-approval-denied-delayed": { shelf: "time", plain: "Insurer denied or delayed a prior approval, among those who answered", unitPhrase: "of respondents" },
  "meps24-k6-score-mean": { shelf: "distress", plain: "Psychological distress score, K6 (mean)", unitPhrase: "on a 0–24 scale", caution: "A screen, not a diagnosis." },
  "meps24-k6-serious-distress": { shelf: "distress", plain: "Met the K6 serious-distress threshold (13 or more)", unitPhrase: "of respondents", caution: "A screen, not a diagnosis." },
  "meps24-phq2-score-mean": { shelf: "distress", plain: "Depressive-symptom screen score, PHQ-2 (mean)", unitPhrase: "on a 0–6 scale", caution: "A screen, not a diagnosis." },
  "meps24-phq2-screen-positive": { shelf: "distress", plain: "Screened positive on PHQ-2 (3 or more)", unitPhrase: "of respondents", caution: "A screen, not a diagnosis." }
};

/** Units the production formatter prints with their own symbol, so the figure needs no unit suffix. */
const SELF_DESCRIBING_UNITS = new Set(["proportion", "USD/year", "USD/person/year", "people"]);

/** Split a production-formatted string into the figure and its unit, without re-rounding anything. */
export function splitUnit(formatted: string, unit: string): string {
  if (SELF_DESCRIBING_UNITS.has(unit)) return formatted;
  const suffix = ` ${unit}`;
  return formatted.endsWith(suffix) ? formatted.slice(0, -suffix.length) : formatted;
}

export interface NationalFigure {
  estimate: Estimate;
  id: string;
  shelf: ShelfId;
  domainId: string;
  domainLabel: string;
  plain: string;
  official: string;
  unitPhrase: string;
  caution: string | null;
  /** Production-formatted value, e.g. "$14,238" or "24.5". */
  figure: string;
  /** Production-formatted value with its unit, e.g. "24.5 hours/person/year". */
  valueText: string;
  /** Production-formatted interval, e.g. "95% CI 12.8–36.2 hours/person/year". */
  intervalText: string;
  intervalLabel: string;
  /** Interval bounds without the unit suffix, e.g. "12.8–36.2". */
  range: string | null;
  parentId: string | null;
  typicalRange: { p25: string; p50: string; p75: string; raw: { p25: number; p50: number; p75: number } } | null;
}

export function nationalFigures(bundle: ArtifactBundle): NationalFigure[] {
  return bundle.burden_domains.flatMap(domain => domain.measures
    .filter(canExportEstimate)
    .map(estimate => {
      const copy = M[estimate.estimate_id];
      if (!copy) throw new Error(`No presentation copy for reviewed estimate ${estimate.estimate_id}`);
      const range = formatEstimateRange(estimate);
      const summary = canDisplayDistributionSummary(estimate) ? estimate.distribution_summary ?? null : null;
      const parent = estimate.component_of_measure_id
        ? domain.measures.find(candidate => candidate.measure_id === estimate.component_of_measure_id) ?? null
        : null;
      return {
        estimate,
        id: estimate.estimate_id,
        shelf: copy.shelf,
        domainId: domain.domain_id,
        domainLabel: domain.label,
        plain: copy.plain,
        official: estimate.label,
        unitPhrase: copy.unitPhrase,
        caution: copy.caution ?? null,
        figure: splitUnit(formatEstimateValue(estimate), estimate.unit),
        valueText: formatEstimateValue(estimate),
        intervalText: formatEstimateInterval(estimate),
        intervalLabel: formatIntervalLabel(estimate.interval_type),
        range: range === null ? null : splitUnit(range, estimate.unit),
        parentId: parent?.estimate_id ?? null,
        typicalRange: summary ? {
          p25: splitUnit(formatNativeValue(summary.p25, estimate.unit), estimate.unit),
          p50: splitUnit(formatNativeValue(summary.p50, estimate.unit), estimate.unit),
          p75: splitUnit(formatNativeValue(summary.p75, estimate.unit), estimate.unit),
          raw: { p25: summary.p25, p50: summary.p50, p75: summary.p75 }
        } : null
      };
    }));
}

export const figureById = (figures: readonly NationalFigure[], id: string): NationalFigure => {
  const found = figures.find(figure => figure.id === id);
  if (!found) throw new Error(`Reviewed estimate ${id} is not in the loaded release`);
  return found;
};

/**
 * "Say it like this": production-formatted value and interval, the cohort and the year. Nothing else.
 * Measures from MEPS's later self-administered questionnaires (ESAQ/PSAQ weights) name that narrower
 * cohort, as their reviewed limitations require.
 */
export function quoteSentence(figure: NationalFigure): string {
  const later = /SAQ/i.test(figure.estimate.weight_variable ?? "");
  const cohort = later
    ? "U.S. adults aged 18–64 classified with current Long COVID at an earlier 2024 interview who answered a later MEPS questionnaire"
    : "U.S. adults aged 18–64 with current Long COVID";
  return `${figure.plain}, ${cohort} (MEPS 2024): ${figure.valueText} (${figure.intervalText}).`;
}

/** The scale a figure's interval is drawn on: its family's largest upper bound (nested parts share the parent scale). */
export function familyScaleMax(figures: readonly NationalFigure[], figure: NationalFigure): number {
  if (figure.estimate.unit === "proportion") return 1;
  const anchorId = figure.parentId ?? figure.id;
  const family = figures.filter(candidate => candidate.id === anchorId || candidate.parentId === anchorId);
  const highs = family.map(candidate => Math.max(candidate.estimate.interval_high ?? 0, candidate.typicalRange?.raw.p75 ?? 0));
  return Math.max(...highs, 0);
}

/** Headline figures used on Home and featured by default on the Brief's first page (presentation only). */
export const DEFAULT_FEATURED = [
  "meps24-current-long-covid-population",
  "meps24-gross-all-cause-spending-total",
  "meps24-gross-all-cause-spending-mean",
  "meps24-healthcare-paperwork-time-mean",
  "meps24-k6-serious-distress"
] as const;

/* ------------------------------------------------------------------ West Virginia ground ----- */

export interface GroundGroup {
  id: string;
  title: string;
  note: string;
  records: LocalContextRecord[];
}

export const formatGroundValue = (record: LocalContextRecord): string => formatLocalContextValue(record);

/** The 34 statewide records in five readable groups; every record appears exactly once. */
export function groundGroups(artifact: LocalContextArtifact): GroundGroup[] {
  const by = (test: (id: string) => boolean) => artifact.indicators.filter(record => test(record.indicator_id));
  const groups: GroundGroup[] = [
    {
      id: "primary-care",
      title: "Primary care shortage designations",
      note: "Distinct HRSA Health Professional Shortage Area designations, by type. Counts are designations, not people.",
      records: by(id => id.startsWith("wv.hrsa.primary-care.") && !id.includes(".rural-status."))
    },
    {
      id: "mental-health",
      title: "Mental health shortage designations",
      note: "Distinct HRSA mental health designations, by type. Counts are designations, not people.",
      records: by(id => id.startsWith("wv.hrsa.mental-health.") && !id.includes(".rural-status."))
    },
    {
      id: "rural",
      title: "Where the designations are",
      note: "HRSA rural status of the designations above.",
      records: by(id => id.includes(".rural-status."))
    },
    {
      id: "access",
      title: "Access conditions",
      note: "2024 Census ACS 5-year estimates with their 90% margins of error.",
      records: by(id => id.startsWith("wv.acs."))
    }
  ];
  const placed = new Set(groups.flatMap(group => group.records.map(record => record.indicator_id)));
  const rest = artifact.indicators.filter(record => !placed.has(record.indicator_id));
  if (rest.length > 0) groups.push({ id: "other", title: "Other indicators", note: "", records: rest });
  return groups;
}

/** Short label for a designation-type or rural-status record, e.g. "Rural Health Clinic". */
export function shortGroundLabel(record: LocalContextRecord): string {
  const colon = record.label.lastIndexOf(": ");
  return colon >= 0 ? record.label.slice(colon + 2) : record.label;
}

export const isTotalRecord = (record: LocalContextRecord) =>
  record.indicator_id.endsWith(".designated-distinct-count") || record.indicator_id.endsWith(".max-score");
