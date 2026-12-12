/**
 * The figure contract: the one evidence unit both prototypes render.
 *
 * A figure never travels without the things a reader needs to interpret it: its evidence class,
 * its uncertainty, the population and period it describes, and the short qualifications that must
 * stay next to the number. Values and intervals are formatted by the application's own formatters;
 * nothing is recomputed here.
 */
import { canExportEstimate, type Estimate, type LocalContextRecord, type Scenario, type ScenarioResult } from "@diagnostic-odyssey/contracts";
import {
  formatEstimateInterval,
  formatEstimateRange,
  formatEstimateValue,
  formatIntervalLabel
} from "../../apps/web/src/data/formatEstimateValue.ts";
import { formatLocalContextValue } from "../../apps/web/src/data/formatLocalContextValue.ts";
import { pilotInputFields, type PilotNumericField } from "../../apps/web/src/data/pilotInputDraft.ts";
import type { CountyIndicator } from "../../apps/web/src/data/countyCandidate.ts";

/** Six classes, never merged. "Missing" is information that does not exist; it is not a review status. */
export const FIGURE_CLASSES = [
  "reviewed-national",
  "reviewed-local",
  "candidate-unreviewed",
  "assumption",
  "scenario-result",
  "missing"
] as const;
export type FigureClass = (typeof FIGURE_CLASSES)[number];

export const FIGURE_CLASS_COPY: Readonly<Record<FigureClass, { name: string; meaning: string }>> = Object.freeze({
  "reviewed-national": {
    name: "Reviewed national evidence",
    meaning: "A national survey estimate released after review. It is always shown with its interval."
  },
  "reviewed-local": {
    name: "Reviewed local context",
    meaning: "A published indicator for the place. It describes access conditions, not Long COVID."
  },
  "candidate-unreviewed": {
    name: "Unreviewed candidate",
    meaning: "Published by its source but not reviewed for this edition. It cannot be cited in a brief."
  },
  assumption: {
    name: "Your assumption",
    meaning: "A planning input you entered. It is not a finding."
  },
  "scenario-result": {
    name: "Calculated from your assumptions",
    meaning: "Arithmetic on the planning inputs. It is not a forecast, an effect or a saving."
  },
  missing: {
    name: "Not measured",
    meaning: "No reviewed value exists in this edition. Missing does not mean zero."
  }
});

export interface FigureUncertainty {
  /** For example "95% CI" or "90% margin of error". */
  readonly label: string;
  /** The published range or margin as text, for example "$72.0B–$122.5B" or "±0.2 percentage points". */
  readonly text: string;
  /** The same range worded for a sentence, for example "$72.0 billion to $122.5 billion". */
  readonly proseText: string;
  readonly low: number | null;
  readonly high: number | null;
}

/**
 * Reword a formatted value for running text. Only the unit wording changes ("B" to "billion",
 * "hours/person/year" to "hours a year per person"); the digits are the formatter's own.
 */
export function toProse(valueText: string): string {
  return valueText
    .replace(/^(\$?[\d.,]+)B$/, "$1 billion")
    .replace(/^(\$?[\d.,]+)M$/, "$1 million")
    .replace(/^(\$?[\d.,]+)K$/, "$1 thousand")
    .replace(" hours/person/year", " hours a year per person")
    .replace(" visits/person/year", " visits a year per person")
    .replace(" discharges/person/year", " discharges a year per person")
    .replace(" score (0-24)", " on the 0 to 24 scale")
    .replace(" score (0-6)", " on the 0 to 6 scale");
}

/** Reword a formatted range ("low–high unit") for running text ("low to high unit"). */
export function toProseRange(rangeText: string): string {
  const parts = rangeText.split("–");
  if (parts.length !== 2) return toProse(rangeText);
  return `${toProse(parts[0]!)} to ${toProse(parts[1]!)}`;
}

export interface FigureModel {
  readonly id: string;
  readonly figureClass: FigureClass;
  readonly label: string;
  /** Formatted by the application's formatter; display this string, do not re-format `raw`. */
  readonly valueText: string;
  /** `valueText` worded for a sentence (same digits). A figure may show either string, nothing else. */
  readonly proseText: string;
  readonly raw: number | string | null;
  readonly unit: string;
  readonly uncertainty: FigureUncertainty | null;
  /** Who or what the figure describes. */
  readonly population: string;
  /** The year or source vintage. */
  readonly period: string;
  /** What the source says the figure covers (the artifact's own system boundary), when it has one. */
  readonly boundary: string | null;
  /** Short qualifications that must be visible next to the number. */
  readonly qualifiers: readonly string[];
  /** Parent figure id when this value is already counted inside another. */
  readonly nestedIn: string | null;
  readonly sourceRef: string;
  readonly sourceLocator: string | null;
  readonly artifactVersion: string;
  readonly allowed: string;
  readonly prohibited: readonly string[];
  readonly limitations: readonly string[];
  /** Whether the figure may appear in a brief or export. */
  readonly citable: boolean;
}

function estimateQualifiers(estimate: Estimate): string[] {
  const qualifiers: string[] = [];
  const id = estimate.measure_id;
  if (/spending/.test(id)) qualifiers.push("all causes, not the cost of Long COVID");
  if (estimate.component_of_measure_id) qualifiers.push("already inside total spending; do not add");
  if (/visits|discharges/.test(id)) qualifiers.push("all causes, not visits caused by Long COVID");
  if (estimate.unit === "hours/person/year") qualifiers.push("annualized hours; time, not dollars");
  if (id === "prior-approval-denied-delayed") qualifiers.push("among respondents who answered yes or no");
  if (/k6|phq2/.test(id)) qualifiers.push("a screening measure, not a diagnosis");
  if (id === "represented-population") qualifiers.push("survey-weighted national estimate, not a local count");
  return qualifiers;
}

/** A reviewed national estimate. A value that is not export-eligible is returned as "missing" with no number. */
export function figureFromEstimate(estimate: Estimate, evidenceYear: number): FigureModel {
  const released = canExportEstimate(estimate) && typeof estimate.value === "number";
  const range = released ? formatEstimateRange(estimate) : null;
  return {
    id: estimate.estimate_id,
    figureClass: released ? "reviewed-national" : "missing",
    label: estimate.label,
    valueText: formatEstimateValue(estimate),
    proseText: toProse(formatEstimateValue(estimate)),
    raw: released ? estimate.value : null,
    unit: estimate.unit,
    uncertainty: released && range !== null
      ? { label: formatIntervalLabel(estimate.interval_type), text: range, proseText: toProseRange(range), low: estimate.interval_low, high: estimate.interval_high }
      : null,
    population: estimate.universe,
    period: String(evidenceYear),
    boundary: estimate.system_boundary,
    qualifiers: released ? estimateQualifiers(estimate) : ["not released; missing does not mean zero"],
    nestedIn: estimate.component_of_measure_id ?? null,
    sourceRef: estimate.source_ref,
    sourceLocator: estimate.source_locator ?? null,
    artifactVersion: estimate.artifact_version,
    allowed: estimate.allowed_interpretation,
    prohibited: estimate.prohibited_interpretation,
    limitations: estimate.limitations,
    citable: released
  };
}

/** The interval line exactly as the application prints it, for example "95% CI $72.0B–$122.5B". */
export function estimateIntervalLine(estimate: Estimate): string {
  return formatEstimateInterval(estimate);
}

function localQualifiers(record: LocalContextRecord): string[] {
  const qualifiers: string[] = [];
  if (record.unit === "designations") qualifiers.push("designations, not people");
  if (record.unit === "HPSA score points") qualifiers.push("a designation priority score, not a severity scale");
  if (record.unit === "percent") qualifiers.push("share of the state's population, not of people with Long COVID");
  qualifiers.push("access context, not Long COVID prevalence or cost");
  return qualifiers;
}

/** A reviewed local indicator. A record that is not released and loaded is returned as "missing". */
export function figureFromLocalRecord(record: LocalContextRecord, artifactVersion: string): FigureModel {
  const released = record.release_status === "reviewed_released" && (record.state === "loaded" || record.state === "partial") && record.value !== null;
  const hasMargin = record.margin_of_error !== null && typeof record.value === "number";
  const localValue = released ? formatLocalContextValue({ value: record.value, unit: record.unit, margin_of_error: null }) : "Not available";
  const marginText = hasMargin ? `±${(record.margin_of_error as number).toFixed(1)} percentage points` : "";
  return {
    id: record.indicator_id,
    figureClass: released ? "reviewed-local" : "missing",
    label: record.label,
    valueText: localValue,
    proseText: localValue,
    raw: released ? record.value : null,
    unit: record.unit,
    uncertainty: released && hasMargin
      ? {
          label: `${Math.round((record.confidence_level ?? 0) * 100)}% margin of error`,
          text: marginText,
          proseText: `plus or minus ${(record.margin_of_error as number).toFixed(1)} percentage points`,
          low: (record.value as number) - (record.margin_of_error as number),
          high: (record.value as number) + (record.margin_of_error as number)
        }
      : null,
    population: record.universe,
    period: record.source_release_vintage,
    boundary: `${record.geography_name}, ${record.geography_type} level`,
    qualifiers: released ? localQualifiers(record) : ["not available; missing does not mean zero or no shortage"],
    nestedIn: null,
    sourceRef: record.source_ref,
    sourceLocator: record.source_locator,
    artifactVersion,
    allowed: record.allowed_interpretation,
    prohibited: record.prohibited_interpretation,
    limitations: record.limitations,
    citable: released
  };
}

/** One county value from the unreviewed candidate. Never citable; never part of a brief. */
export function figureFromCountyValue(
  indicator: CountyIndicator,
  countyName: string,
  fips: string,
  value: number | null,
  low: number | null,
  high: number | null,
  candidateVersion: string
): FigureModel {
  return {
    id: `${indicator.indicator_id}:${fips}`,
    figureClass: value === null ? "missing" : "candidate-unreviewed",
    label: `${indicator.label}, ${countyName} County`,
    valueText: value === null ? "Not published" : `${value.toFixed(1)}%`,
    proseText: value === null ? "not published" : `${value.toFixed(1)}%`,
    raw: value,
    unit: "percent",
    uncertainty: value !== null && low !== null && high !== null
      ? { label: indicator.interval_label, text: `${low.toFixed(1)}%–${high.toFixed(1)}%`, proseText: `${low.toFixed(1)}% to ${high.toFixed(1)}%`, low, high }
      : null,
    population: indicator.definition,
    period: indicator.source_release_vintage,
    boundary: "County-level model-based estimate",
    qualifiers: ["not reviewed for this edition", "model-based estimate; not Long COVID prevalence, burden or cost"],
    nestedIn: null,
    sourceRef: indicator.source_ref,
    sourceLocator: null,
    artifactVersion: candidateVersion,
    allowed: "Exploratory look at a published county indicator while it awaits review.",
    prohibited: ["county Long COVID prevalence", "county Long COVID cost", "a reviewed local finding", "content of a Planning Brief or export"],
    limitations: [],
    citable: false
  };
}

const assumptionFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 10 });
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** Plain-language names for the eight planning inputs (the application's own labels are kept as `label`). */
export const ASSUMPTION_COPY: Readonly<Record<PilotNumericField, { noun: string; unitWord: string }>> = Object.freeze({
  eligible_population: { noun: "people who could be eligible", unitWord: "people" },
  reach: { noun: "share the program intends to reach", unitWord: "%" },
  capacity: { noun: "participants the program can take", unitWord: "participants" },
  baseline_window_months: { noun: "months from recognition to referral today, as assumed", unitWord: "months" },
  alternative_window_months: { noun: "months from recognition to referral the plan aims for", unitWord: "months" },
  horizon_months: { noun: "months the plan covers", unitWord: "months" },
  fixed_cost: { noun: "fixed cost of running the program", unitWord: "USD" },
  per_participant_cost: { noun: "cost for each participant served", unitWord: "USD" }
});

export function formatAssumption(field: PilotNumericField, scenario: Scenario): string {
  const value = scenario[field];
  if (field === "reach") return `${assumptionFormat.format(Number((value * 100).toFixed(8)))}%`;
  if (field === "fixed_cost" || field === "per_participant_cost") return currency.format(value);
  return assumptionFormat.format(value);
}

/** One analyst-entered planning input. */
export function figureFromAssumption(field: PilotNumericField, scenario: Scenario): FigureModel {
  const definition = pilotInputFields.find(candidate => candidate.key === field);
  return {
    id: field,
    figureClass: "assumption",
    label: definition?.label ?? field,
    valueText: formatAssumption(field, scenario),
    proseText: formatAssumption(field, scenario),
    raw: scenario[field],
    unit: ASSUMPTION_COPY[field].unitWord,
    uncertainty: null,
    population: "The program you are planning",
    period: `${scenario.horizon_months}-month planning horizon`,
    boundary: null,
    qualifiers: ["your assumption, not a finding"],
    nestedIn: null,
    sourceRef: scenario.assumption_refs.join(", "),
    sourceLocator: null,
    artifactVersion: scenario.artifact_version,
    allowed: "A planning input supplied by the analyst.",
    prohibited: ["a reviewed finding", "a local prevalence estimate", "an evidence-derived effect", "a predicted outcome"],
    limitations: [],
    citable: true
  };
}

export type ResultKey =
  | "intended_reach"
  | "reached_participants"
  | "capacity_gap"
  | "baseline_person_months"
  | "alternative_person_months"
  | "difference_person_months"
  | "fixed_program_cost"
  | "variable_program_cost"
  | "program_resource_requirement";

interface ResultCopy { label: string; formula: string; qualifiers: string[]; money: boolean }
export const RESULT_COPY: Readonly<Record<ResultKey, ResultCopy>> = Object.freeze({
  intended_reach: { label: "People the plan intends to reach", formula: "eligible people × intended reach", qualifiers: ["arithmetic on your assumptions"], money: false },
  reached_participants: { label: "Participants served", formula: "the smaller of intended reach and capacity", qualifiers: ["arithmetic on your assumptions"], money: false },
  capacity_gap: { label: "People over capacity", formula: "intended reach − capacity, never below zero", qualifiers: ["arithmetic on your assumptions"], money: false },
  baseline_person_months: { label: "Person-months in the pathway step under the baseline window", formula: "participants served × the shorter of baseline window and horizon", qualifiers: ["follows from your assumed window; not observed"], money: false },
  alternative_person_months: { label: "Person-months in the pathway step under the planning window", formula: "participants served × the shorter of planning window and horizon", qualifiers: ["follows from your assumed window; not observed"], money: false },
  difference_person_months: { label: "Person-month difference between the two assumed windows", formula: "baseline person-months − planning person-months", qualifiers: ["follows from your assumed windows; not an observed effect"], money: false },
  fixed_program_cost: { label: "Fixed program cost", formula: "your fixed cost", qualifiers: ["a requirement, not a saving"], money: true },
  variable_program_cost: { label: "Cost that scales with participants", formula: "cost per participant × participants served", qualifiers: ["a requirement, not a saving"], money: true },
  program_resource_requirement: { label: "Program resource requirement", formula: "fixed cost + cost per participant × participants served", qualifiers: ["a requirement, not a saving or return"], money: true }
});

const wholeNumber = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export function formatResult(key: ResultKey, result: ScenarioResult): string {
  return RESULT_COPY[key].money ? currency.format(result[key]) : wholeNumber.format(result[key]);
}

/** One deterministic output of the scenario engine. */
export function figureFromResult(key: ResultKey, scenario: Scenario, result: ScenarioResult): FigureModel {
  const copy = RESULT_COPY[key];
  return {
    id: key,
    figureClass: "scenario-result",
    label: copy.label,
    valueText: formatResult(key, result),
    proseText: formatResult(key, result),
    raw: result[key],
    unit: copy.money ? "USD" : key.endsWith("person_months") ? "person-months" : "people",
    uncertainty: null,
    population: "The program you are planning",
    period: `${scenario.horizon_months}-month planning horizon`,
    boundary: copy.formula,
    qualifiers: copy.qualifiers,
    nestedIn: null,
    sourceRef: "scenario-engine",
    sourceLocator: null,
    artifactVersion: scenario.artifact_version,
    allowed: "A deterministic planning quantity calculated from the analyst's inputs.",
    prohibited: ["savings", "ROI", "causal benefit", "observed improvement", "a forecast"],
    limitations: [],
    citable: true
  };
}
