import type { ArtifactBundle } from "@diagnostic-odyssey/contracts";

/**
 * Standing unknowns. They differ in kind, and the kinds are kept apart on screen:
 * - "not-admitted": evidence maturity. No reviewed, admitted record exists in the loaded release.
 * - "no-method": a different method would be needed before any figure could be shown.
 * - "not-measured": missing information. The release has no measure at all.
 * The reasons paraphrase docs/scientific-guardrails.md and the reviewed artifacts' own limitations.
 */
export type BlankKind = "not-admitted" | "no-method" | "not-measured";

export const BLANK_KIND_LABEL: Record<BlankKind, string> = {
  "not-admitted": "Evidence not admitted",
  "no-method": "No valid method yet",
  "not-measured": "Not measured"
};

export interface StandingBlank {
  id: string;
  kind: BlankKind;
  question: string;
  why: string;
  fill: string;
}

export function standingBlanks(bundle: ArtifactBundle): StandingBlank[] {
  const effectRecords = bundle.evidence.filter(record => record.reviewer_status === "approved").length;
  const hasWork = bundle.burden_domains.some(domain => domain.domain_id.startsWith("work"));
  return [
    {
      id: "pilot-effect",
      kind: "not-admitted",
      question: "What would the pilot change for participants' spending, time or distress?",
      why: `The loaded release has ${effectRecords === 0 ? "no" : effectRecords} reviewed intervention-effect record${effectRecords === 1 ? "" : "s"}, so no causal benefit, savings or return-on-investment claim can follow from this plan. The absence of a reviewed effect parameter is not evidence that an intervention has no effect.`,
      fill: "An intervention-effect record that passes review and admissibility for this pathway step and mechanism."
    },
    {
      id: "wv-burden",
      kind: "no-method",
      question: "How many West Virginians have Long COVID, and what does their care cost?",
      why: "The national estimates describe U.S. adults and do not scale to a state. The West Virginia records describe access conditions, not Long COVID.",
      fill: "A validated small-area estimate, introduced and reviewed explicitly."
    },
    {
      id: "attributable-cost",
      kind: "no-method",
      question: "How much of this spending is caused by Long COVID?",
      why: "The reviewed spending figures are gross and all-cause, with no comparison group, so they cannot separate spending caused by Long COVID from other spending.",
      fill: "An attributable-cost design with a comparator, reviewed separately."
    },
    {
      id: "work-function",
      kind: "not-measured",
      question: "How does Long COVID affect work and daily function?",
      why: hasWork ? "Work and function measures are present but not shown in this prototype." : "Edition 01 releases no work or function measures, and no other measure stands in for them.",
      fill: "A reviewed release of work and function measures."
    }
  ];
}

/** Capabilities of the production app that this prototype parks or simplifies, with their intended home. */
export interface Elsewhere {
  name: string;
  status: "parked" | "simplified";
  now: string;
  home: string;
}

export const ELSEWHERE: readonly Elsewhere[] = [
  { name: "Saved scenarios", status: "simplified", now: "Save and restore use the production library in this tab only. Rename, duplicate, compare versions and keep-on-this-device are not rebuilt here.", home: "A Versions margin on the Assumed page, with the production library unchanged." },
  { name: "Link to synthetic assumptions", status: "simplified", now: "An experimental link carries only the eight numeric planning inputs. Requests, names and selections never enter the URL.", home: "Not proposed for production without a separate privacy review; saved scenarios remain the way to keep work." },
  { name: "Unreviewed county map (CDC PLACES candidate)", status: "parked", now: "Not shown. It is unreviewed and never enters the Brief.", home: "Known › West Virginia, as a stamped candidate layer in grey proof print, outside the Brief and every export." },
  { name: "Linked-condition secondary note (Candidate A)", status: "parked", now: "Not shown.", home: "Known › Spending, as a footnote-weight secondary figure that cannot be featured or exported." },
  { name: "Evidence synthesis workbench", status: "parked", now: "Not shown.", home: "A Lab drawer off Unknown › Evidence not admitted, for analyst arithmetic that never enters the plan." },
  { name: "Strategy AI Studio and Prompt Studio", status: "parked", now: "Not shown. The prototype makes no AI or network calls.", home: "Brief › Hand off, as a user-operated copy or download of the composed Brief." },
  { name: "Present (boardroom mode)", status: "parked", now: "Not shown. Print uses the same sheet.", home: "Brief › Present, one band per slide, from the same composed Brief." },
  { name: "Acquisition hints", status: "parked", now: "Not shown; requests export without them, as when no reviewed hint applies.", home: "Unknown › each request card, behind an explicit attach action." },
  { name: "Coverage and roadmap", status: "parked", now: "One line in the footer.", home: "Footer › Editions, with planned editions loading no data." }
];
