import { canExportEstimate, type ArtifactBundle, type Estimate } from "@diagnostic-odyssey/contracts";

/** Only reviewed, export-eligible values from the immutable national bundle appear here. */
export interface HeadlineFindingSpec { estimateId: string; label: (estimate: Estimate) => string; }

/** The administrative-time figure every page leads with: paperwork, finding doctors, plan information, approvals. */
export const PRIMARY_TIME_ID = "meps24-healthcare-paperwork-time-mean";
/** A different survey question with different respondents. Always shown under its own name, never added or swapped. */
export const SEPARATE_TIME_ID = "meps24-medical-bills-insurance-time-mean";

export const HEADLINE_FINDINGS: readonly HeadlineFindingSpec[] = Object.freeze([
  { estimateId: "meps24-current-long-covid-population", label: () => "U.S. adults ages 18–64 reported current Long COVID symptoms in 2024" },
  { estimateId: "meps24-gross-all-cause-spending-total", label: () => "in total 2024 health care spending for this group, across all payers and all causes" },
  { estimateId: PRIMARY_TIME_ID, label: () => "hours per person a year, on average, on health care paperwork and navigation; time on medical bills and insurance is a separate measure" },
  { estimateId: "meps24-k6-serious-distress", label: () => "met the K6 threshold for serious nonspecific psychological distress (a screen, not a diagnosis)" }
]);

/** The separately identified time measure, through the same release gate as the headlines. */
export function selectSeparateTime(bundle: ArtifactBundle): Estimate | null {
  const estimate = bundle.burden_domains.flatMap(d => d.measures).find(e => e.estimate_id === SEPARATE_TIME_ID);
  return estimate && canExportEstimate(estimate) && typeof estimate.value === "number" ? estimate : null;
}

export function selectHeadlineFindings(bundle: ArtifactBundle): { spec: HeadlineFindingSpec; estimate: Estimate }[] {
  const byId = new Map(bundle.burden_domains.flatMap(d => d.measures).map(e => [e.estimate_id, e]));
  return HEADLINE_FINDINGS.flatMap(spec => {
    const estimate = byId.get(spec.estimateId);
    return estimate && canExportEstimate(estimate) && typeof estimate.value === "number" ? [{spec,estimate}] : [];
  });
}
