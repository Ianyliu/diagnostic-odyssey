import type { InsightFinding, PlanningInsightsModelV1 } from "./planningInsights.ts";

/** Four reviewed estimate identities used in the always-on Brief synopsis.
 * Not a new scientific dataset and never a substitute for identity verification.
 * Each headline must pass the strict reviewed Brief/source equality gate. */
export const BRIEF_HEADLINE_IDS = {
  population: "meps24-current-long-covid-population",
  spending: "meps24-gross-all-cause-spending-total",
  paperwork: "meps24-healthcare-paperwork-time-mean",
  distress: "meps24-k6-serious-distress"
} as const;

export type BriefHeadlineKey = keyof typeof BRIEF_HEADLINE_IDS;

/** The heading the Planning Brief page shows; the boardroom title slide repeats it. */
export const PLANNING_BRIEF_HEADING = "Long COVID burden and pilot planning brief";

/** Title and interpretation sentence for each headline, shared by the Brief and the boardroom view. */
export const BRIEF_HEADLINES = [
  {
    key: "population",
    title: "U.S. population represented",
    meaning: "Survey-weighted adults ages 18–64 meeting the operational current Long COVID definition."
  },
  {
    key: "spending",
    title: "Total national all-cause spending",
    meaning: "2024 health care spending for the represented population—not spending attributable to Long COVID or potential savings."
  },
  {
    key: "paperwork",
    title: "Health care paperwork time",
    meaning: "Mean annualized paperwork/navigation time among eligible later ESAQ respondents; this is a different outcome sample."
  },
  {
    key: "distress",
    title: "Serious psychological distress",
    meaning: "Share with K6 score ≥ 13 among eligible later PSAQ respondents. Nonspecific screening, not a psychiatric diagnosis."
  }
] as const satisfies readonly { key: BriefHeadlineKey; title: string; meaning: string }[];

export type BriefHeadline = (typeof BRIEF_HEADLINES)[number];

/**
 * The headlines the reviewed identity gate verified, in fixed order, each with its finding. A
 * headline whose record was withheld or does not carry the expected identity is left out, never
 * imputed.
 */
export function selectVerifiedHeadlines(
  national: PlanningInsightsModelV1["national"]
): (BriefHeadline & { finding: InsightFinding })[] {
  const byKey: Record<BriefHeadlineKey, InsightFinding | null> = {
    population: national.context.population,
    spending: national.context.allCauseSpending,
    paperwork: national.context.paperwork,
    distress: national.context.seriousDistress
  };
  return BRIEF_HEADLINES.flatMap(item => {
    const finding = byKey[item.key];
    return finding && finding.estimate.estimate_id === BRIEF_HEADLINE_IDS[item.key]
      ? [{ ...item, finding }]
      : [];
  });
}

/** Shown with every headline figure. */
export const BRIEF_HEADLINE_BOUNDARY =
  "The national figures are descriptive, not attributable to Long COVID or diagnostic delay. ESAQ and PSAQ have their own outcome-specific respondent universes. Screening is not diagnosis; no causal intervention-effect, savings or ROI claim follows.";

/** Said in place of any headline the reviewed identity gate withholds. */
export const BRIEF_HEADLINE_WITHHELD =
  "One or more national headlines cannot be verified against this reviewed Brief and have been withheld, not imputed. Consult the original evidence records.";
