import {
  canExportEstimate,
  type ArtifactBundle,
  type DataRequest,
  type Estimate
} from "@diagnostic-odyssey/contracts";
import { dataRequestsMatch } from "./dataRequestTemplates.ts";
import { formatEstimateInterval, formatEstimateValue } from "./formatEstimateValue.ts";

/**
 * National finding → local data request (#145 item 5; docs/specs/national-finding-data-request.md).
 * A short allow-list of reviewed national estimates can seed one fixed operational request each.
 * The national estimate is cited as context in `rationale` only: no field carries a local value,
 * nothing scales the national figure, and no template asserts that a source exists or what it costs.
 */
export interface NationalFindingTemplate {
  estimateId: string;
  measureId: string;
  unit: string;
  pathwayStep: string;
  shortLabel: string;
  decisionQuestion: string;
  targetQuestion: string;
  fieldsNeeded: readonly string[];
  likelySourceOwner: string;
  granularityTimeWindow: string;
  whyLocal: string;
  feasibilityPrivacyNotes: string;
}

export const NATIONAL_FINDING_REQUEST_PREFIX = "session.national-finding.";

export const NATIONAL_FINDING_NO_SCALING_SENTENCE =
  "This national figure is not a West Virginia or local value, does not scale to any state or locality, and does not show that a local data source exists or what collecting it would cost.";

export const NATIONAL_FINDING_TEMPLATES: readonly NationalFindingTemplate[] = Object.freeze([
  {
    estimateId: "meps24-prior-approval-denied-delayed",
    measureId: "prior-approval-denied-delayed",
    unit: "proportion",
    pathwayStep: "referral-completion",
    shortLabel: "Prior approval",
    decisionQuestion: "Does prior approval hold up referred care for the people this pilot would serve?",
    targetQuestion: "How often are prior-approval requests for the referred services in this pilot's pathway denied or delayed locally, and how long do determinations take?",
    fieldsNeeded: [
      "prior-approval requests submitted for the referred services (count)",
      "requests approved, denied, and pended or delayed (counts)",
      "median days from request to determination",
      "denials later overturned on appeal (count)",
      "service category of the referred care",
      "payer type (aggregate category only)",
      "reporting period"
    ],
    likelySourceOwner: "Payer utilization-management team, Medicaid managed-care plan, or the participating health system's authorization office",
    granularityTimeWindow: "Aggregate counts by month or quarter for the most recent 12 months the owner can report, by service category",
    whyLocal: "Whether prior approval delays the pilot's referrals depends on the local payer and service mix, which only local data can show.",
    feasibilityPrivacyNotes: "Aggregate counts only, with the owner's small-cell suppression applied before anything is shared. No member or patient identifiers, claim lines, or row-level dates. If the owner cannot report pathway-specific figures, record that as the answer and ask which broader service category they can report. Do not substitute the national figure."
  },
  {
    estimateId: "meps24-healthcare-paperwork-time-mean",
    measureId: "healthcare-paperwork-time",
    unit: "hours/person/year",
    pathwayStep: "recognition-to-referral",
    shortLabel: "Navigation and paperwork help",
    decisionQuestion: "How much navigation and paperwork help would participants need, and who provides it locally today?",
    targetQuestion: "What navigation and paperwork support (forms, finding clinicians, plan information, approvals) is available locally to people in this pilot's pathway, and how much of it is used?",
    fieldsNeeded: [
      "navigation or patient-access programs serving the catchment area",
      "staffed navigator or patient-access FTE",
      "people assisted per month (count)",
      "assistance contacts per person assisted (median)",
      "assistance type (forms, scheduling, insurance, finding a clinician)",
      "wait time for a first navigation contact",
      "reporting period"
    ],
    likelySourceOwner: "Navigation or community health worker program, or the health system's patient-access or care-management team",
    granularityTimeWindow: "Program-level aggregate counts by month or quarter for the most recent 12 months available",
    whyLocal: "The national estimate describes self-reported time on paperwork and navigation; how much help local participants would need, and who already provides it, can only be answered locally.",
    feasibilityPrivacyNotes: "Program-level aggregates only. No client names, case notes, or row-level contact logs leave the program. If no program tracks this, record that gap and ask the owner to describe the service qualitatively. Do not convert the national hours figure into a local workload."
  },
  {
    estimateId: "meps24-emergency-room-visits-any",
    measureId: "emergency-room-visits-any",
    unit: "proportion",
    pathwayStep: "recognition",
    shortLabel: "Emergency department as a recognition point",
    decisionQuestion: "Is the emergency department a practical place to recognize persistent post-COVID symptoms and start a referral locally?",
    targetQuestion: "How many emergency-department encounters at participating sites record a post-COVID condition, and how many are followed by a referral or follow-up appointment?",
    fieldsNeeded: [
      "emergency-department encounters with a recorded post-COVID condition code, such as ICD-10-CM U09.9 (count)",
      "of these, encounters with a referral or follow-up order (count)",
      "of these, referrals completed within 30 and within 90 days (counts)",
      "participating site",
      "reporting period"
    ],
    likelySourceOwner: "Participating health system's clinical analytics team or the regional health information exchange",
    granularityTimeWindow: "Site-level aggregate counts by quarter for the most recent 12 months available",
    whyLocal: "A national share with an emergency-room visit does not show whether local emergency departments recognize or refer these patients; local encounter and referral counts would.",
    feasibilityPrivacyNotes: "Aggregate counts only, with small-cell suppression by the steward. No patient identifiers or encounter-level dates leave the steward. Coded encounters undercount people with persistent symptoms and are not a local prevalence estimate. If coding is too sparse to report, record that as the finding."
  }
]);

const templatesById = new Map(NATIONAL_FINDING_TEMPLATES.map(template => [template.estimateId, template]));

export function nationalFindingDataRequestId(estimateId: string): string {
  return `${NATIONAL_FINDING_REQUEST_PREFIX}${estimateId}`;
}

/** The cited estimate id, or null when the request did not start from a national finding. */
export function nationalFindingEstimateIdFromDataRequestId(requestId: string): string | null {
  if (!requestId.startsWith(NATIONAL_FINDING_REQUEST_PREFIX)) return null;
  const estimateId = requestId.slice(NATIONAL_FINDING_REQUEST_PREFIX.length);
  return estimateId.length > 0 ? estimateId : null;
}

export function getNationalFindingTemplate(estimateId: string): NationalFindingTemplate | null {
  return templatesById.get(estimateId) ?? null;
}

function findEstimate(bundle: ArtifactBundle, estimateId: string): Estimate | null {
  for (const domain of bundle.burden_domains) {
    const estimate = domain.measures.find(measure => measure.estimate_id === estimateId);
    if (estimate) return estimate;
  }
  return null;
}

const finite = (value: number | null): value is number => typeof value === "number" && Number.isFinite(value);

/** An allow-listed, reviewed, exportable estimate whose identity and unit match its template. */
export function isEligibleNationalFinding(estimate: Estimate): boolean {
  const template = templatesById.get(estimate.estimate_id);
  return template !== undefined &&
    canExportEstimate(estimate) &&
    estimate.measure_id === template.measureId &&
    estimate.unit === template.unit &&
    finite(estimate.value) && finite(estimate.interval_low) && finite(estimate.interval_high);
}

export interface EligibleNationalFinding {
  template: NationalFindingTemplate;
  estimate: Estimate;
}

/** Eligible findings in allow-list order; never more than the allow-list. */
export function listEligibleNationalFindings(bundle: ArtifactBundle): EligibleNationalFinding[] {
  return NATIONAL_FINDING_TEMPLATES.flatMap(template => {
    const estimate = findEstimate(bundle, template.estimateId);
    return estimate && isEligibleNationalFinding(estimate) ? [{template, estimate}] : [];
  });
}

/** The national figure exactly as the Burden page formats it, for context only. */
export function formatNationalCitationFigure(estimate: Estimate): string {
  return `${formatEstimateValue(estimate)}, ${formatEstimateInterval(estimate)}`;
}

export function buildNationalFindingCitation(bundle: ArtifactBundle, estimate: Estimate): string {
  return `National context only (${bundle.context.geography_scope}, ${bundle.context.evidence_year}): ` +
    `${estimate.label}: ${formatNationalCitationFigure(estimate)}. ` +
    `Universe: ${estimate.universe}. ` +
    `Estimate ${estimate.estimate_id}; reviewed artifact ${estimate.artifact_version}.`;
}

/** One fixed request per eligible finding; null when the finding is not eligible in this bundle. */
export function createNationalFindingDataRequest(bundle: ArtifactBundle, estimateId: string): DataRequest | null {
  const template = templatesById.get(estimateId);
  const estimate = findEstimate(bundle, estimateId);
  if (!template || !estimate || !isEligibleNationalFinding(estimate)) return null;
  return {
    request_id: nationalFindingDataRequestId(estimateId),
    target_question: template.targetQuestion,
    pathway_step: template.pathwayStep,
    target_mechanism: null,
    fields_needed: [...template.fieldsNeeded],
    likely_source_owner: template.likelySourceOwner,
    granularity_time_window: template.granularityTimeWindow,
    rationale: `${buildNationalFindingCitation(bundle, estimate)} ${template.whyLocal} ${NATIONAL_FINDING_NO_SCALING_SENTENCE}`,
    feasibility_privacy_notes: template.feasibilityPrivacyNotes
  };
}

/**
 * Current when the request equals what its template would generate from the loaded reviewed
 * bundle now. A changed, removed or no-longer-eligible cited estimate makes it stale. Requests
 * that did not start from a national finding are not judged here.
 */
export function isNationalFindingRequestCurrent(request: DataRequest, bundle: ArtifactBundle | null): boolean {
  const estimateId = nationalFindingEstimateIdFromDataRequestId(request.request_id);
  if (!estimateId) return true;
  if (!bundle) return false;
  const expected = createNationalFindingDataRequest(bundle, estimateId);
  return expected !== null && dataRequestsMatch(request, expected);
}

/** Selected request ids that started from a national finding but are not currently exportable. */
export function countStaleNationalFindingRequests(
  briefDataRequestIds: readonly string[],
  selectedDataRequests: readonly DataRequest[]
): number {
  const exported = new Set(selectedDataRequests.map(request => request.request_id));
  return briefDataRequestIds.filter(id =>
    nationalFindingEstimateIdFromDataRequestId(id) !== null && !exported.has(id)
  ).length;
}

export function nationalFindingStaleWarning(count: number): string | null {
  if (count <= 0) return null;
  return count === 1
    ? "1 selected data request cites a national estimate that is not in the loaded reviewed release and has been excluded from this Planning Brief until refreshed."
    : `${count} selected data requests cite a national estimate that is not in the loaded reviewed release and have been excluded from this Planning Brief until refreshed.`;
}

/** Presentation only, for a request card: never enriches the canonical request. */
export function buildNationalFindingRequestView(request: DataRequest, bundle: ArtifactBundle | null) {
  const estimateId = nationalFindingEstimateIdFromDataRequestId(request.request_id);
  if (!estimateId) return null;
  const template = templatesById.get(estimateId) ?? null;
  const current = isNationalFindingRequestCurrent(request, bundle);
  const estimate = bundle ? findEstimate(bundle, estimateId) : null;
  const refreshable = bundle !== null && createNationalFindingDataRequest(bundle, estimateId) !== null;
  return {
    estimateId,
    decisionQuestion: template?.decisionQuestion ?? null,
    current,
    refreshable,
    findingLabel: estimate?.label ?? estimateId
  };
}

/** Brief trace text naming the cited finding, without any number. */
export function describeNationalFindingCitation(
  request: DataRequest,
  findings: readonly Pick<Estimate, "estimate_id" | "label">[]
): string | null {
  const estimateId = nationalFindingEstimateIdFromDataRequestId(request.request_id);
  if (!estimateId) return null;
  const label = findings.find(finding => finding.estimate_id === estimateId)?.label ?? estimateId;
  return `Cites national finding: ${label} (national context, not a local value)`;
}
