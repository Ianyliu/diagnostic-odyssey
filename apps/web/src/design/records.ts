import { canDisplayDistributionSummary, canExportEstimate, type ArtifactBundle, type Estimate, type LocalContextArtifact, type LocalContextRecord, type Scenario } from "@diagnostic-odyssey/contracts";
import { formatEstimateInterval, formatNativeValue } from "../data/formatEstimateValue.ts";
import { formatLocalContextValue } from "../data/formatLocalContextValue.ts";
import { formatPublishedLocalContextUncertainty } from "../data/localContextPresentation.ts";
import { PRIMARY_TIME_ID } from "../data/headlineFindings.ts";
import { pilotInputFields, type PilotNumericField } from "../data/pilotInputDraft.ts";
import { formatPlanningCurrency, formatPlanningNumber } from "../data/planningNumberFormatting.ts";

/**
 * The loose pieces a decision is made from: everything the application has loaded, one record at a time.
 * The homepages draw one line for each, so the picture can never claim more, or less, than is there.
 */

export type RecordKind = "national" | "local" | "assumed" | "missing";
export const RECORD_KINDS: readonly RecordKind[] = ["national", "local", "assumed", "missing"];

export interface LooseRecord {
  readonly id: string;
  readonly kind: RecordKind;
  /** Short enough to be set large. */
  readonly figure: string;
  readonly text: string;
  /** What has to be said beside the figure: its interval, its median, its population. */
  readonly note: string;
  readonly to: string;
}

const oneDecimal = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: Math.abs(value) < 1 ? 2 : 1 });

/** "24.5 hours", "12.4 visits", "5.9 of 24": the unit in a word, because the text already says per person a year. */
export function recordFigure(estimate: Estimate): string {
  if (typeof estimate.value !== "number") return "Not released";
  const perPerson = /^(hours|visits|discharges)\/person\/year$/.exec(estimate.unit);
  if (perPerson) return `${oneDecimal(estimate.value)} ${perPerson[1]}`;
  const score = /^score \(0-(\d+)\)$/.exec(estimate.unit);
  return score ? `${oneDecimal(estimate.value)} of ${score[1]}` : formatNativeValue(estimate.value, estimate.unit);
}

function nationalRecord(estimate: Estimate): LooseRecord {
  const summary = canDisplayDistributionSummary(estimate) ? estimate.distribution_summary : undefined;
  const hours = estimate.unit === "hours/person/year";
  // Said with the figure and not under it: a mean far above what most people reported misleads on its own.
  const median = summary ? ` Half reported ${hours ? `${oneDecimal(summary.p50)} hours` : formatNativeValue(summary.p50, estimate.unit)} or less.` : "";
  return {
    id: estimate.estimate_id,
    kind: "national",
    figure: recordFigure(estimate),
    text: `${hours ? `${estimate.label}, mean per person a year` : estimate.label}${median && `.${median}`}`,
    note: `${formatEstimateInterval(estimate)}. Survey estimate for U.S. adults 18–64 with Long COVID, MEPS 2024.`,
    to: `/burden#burden-measure-${estimate.estimate_id}`
  };
}

function localRecord(record: LocalContextRecord): LooseRecord {
  const census = record.margin_of_error !== null;
  return {
    id: record.indicator_id,
    kind: "local",
    figure: formatLocalContextValue({ ...record, margin_of_error: null }),
    text: record.label,
    note: census
      ? `${formatPublishedLocalContextUncertainty(record)}. ${record.universe}, West Virginia, Census ACS.`
      : "HRSA, West Virginia. Designations count areas, groups and facilities, not people.",
    to: "/local-context"
  };
}

function assumedFigure(key: PilotNumericField, value: number): string {
  if (key === "reach") return `${formatPlanningNumber(value * 100)}%`;
  if (key === "fixed_cost" || key === "per_participant_cost") return formatPlanningCurrency(value);
  return /months$/.test(key) ? `${formatPlanningNumber(value)} months` : formatPlanningNumber(value);
}

export interface Gap { readonly id: string; readonly title: string; readonly text: string; readonly to: string }

/** What no loaded record can answer. Each leads to the page that says why. */
export const gaps = (routeTo: string): readonly Gap[] => [
  { id: "work", title: "How much work it costs people", text: "No measure of lost work has been released here.", to: "/burden/work" },
  { id: "local-cases", title: "How many people in West Virginia have it", text: "No local estimate has been reviewed here, and the national one cannot be scaled down into one.", to: "/local-context" },
  { id: "effect", title: "Whether care navigation changes any of this", text: "No reviewed evidence of an effect is loaded.", to: "/evidence" },
  { id: "turnout", title: "How many people would come forward", text: "Only running a pilot settles that, so agree beforehand what you will do about it.", to: routeTo }
];

/** Everything loaded, in the order the workflow meets it. Withheld estimates are not records. */
export function looseRecords(input: {
  readonly bundle: ArtifactBundle | null;
  readonly localContext: LocalContextArtifact | null;
  readonly scenario: Scenario | null;
  readonly routeTo: string;
}): LooseRecord[] {
  const { bundle, localContext, scenario, routeTo } = input;
  const national = bundle?.burden_domains.flatMap(domain => domain.measures).filter(canExportEstimate).filter(item => typeof item.value === "number").map(nationalRecord) ?? [];
  return [
    // The one the picture opens on comes first, so that reading on from it starts at the beginning.
    ...national.filter(record => record.id === PRIMARY_TIME_ID), ...national.filter(record => record.id !== PRIMARY_TIME_ID),
    ...(localContext?.indicators.filter(item => typeof item.value === "number").map(localRecord) ?? []),
    ...(scenario ? pilotInputFields.map((field): LooseRecord => ({
      id: field.key, kind: "assumed", figure: assumedFigure(field.key, scenario[field.key]), text: field.label,
      note: "An assumption for one pilot, yours to change. Nothing in the evidence sets it.", to: "/pilot"
    })) : []),
    ...gaps(routeTo).map((gap): LooseRecord => ({ id: gap.id, kind: "missing", figure: "Unknown", text: gap.title, note: gap.text, to: gap.to }))
  ];
}

/** The record the picture opens on: the one administrative-time headline, with its median beside it. */
export const openingRecord = (records: readonly LooseRecord[]): LooseRecord | undefined =>
  records.find(record => record.id === PRIMARY_TIME_ID) ?? records[0];

export const KIND_WORDS: Readonly<Record<RecordKind, { readonly role: string; readonly one: string; readonly many: string }>> = {
  national: { role: "Known", one: "national estimate", many: "national estimates" },
  local: { role: "Known here", one: "West Virginia indicator", many: "West Virginia indicators" },
  assumed: { role: "Assumed", one: "pilot assumption", many: "pilot assumptions" },
  missing: { role: "Missing", one: "open question", many: "open questions" }
};
