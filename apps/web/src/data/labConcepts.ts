/**
 * Strategy Lab concepts: experimental routes under /lab. This small list stays in the main bundle so
 * the stage bar, page titles and search can name the routes; the pages themselves load on demand.
 */

/** Set by Vite: on in local and Preview builds, off in production unless explicitly switched on. */
declare const __DO_STRATEGY_LAB_CONCEPTS__: boolean;
export const labConceptsEnabled =
  typeof __DO_STRATEGY_LAB_CONCEPTS__ === "boolean" && __DO_STRATEGY_LAB_CONCEPTS__;

export type LabConceptId = "limits" | "first-question" | "calendar" | "challenge" | "learning" | "commitment";

export interface LabConcept {
  readonly id: LabConceptId;
  readonly to: string;
  readonly label: string;
  readonly question: string;
}

export const LAB_HOME = "/lab";

/** The integrated page. The concepts below it stay available as the experiments it was built from. */
export const LAB_ROUTE = {to: "/lab/route", label: "Route to a decision"} as const;

export const LAB_CONCEPTS: readonly LabConcept[] = [
  { id: "limits", to: "/lab/limits", label: "Limits", question: "When does this plan stop working?" },
  { id: "first-question", to: "/lab/first-question", label: "Find out first", question: "What should we find out first?" },
  { id: "calendar", to: "/lab/calendar", label: "Month by month", question: "Will people have to wait?" },
  { id: "challenge", to: "/lab/challenge", label: "Challenge", question: "What would it take to break this?" },
  { id: "learning", to: "/lab/learning", label: "What it can teach", question: "What could this pilot teach us?" },
  { id: "commitment", to: "/lab/commitment", label: "Commitment", question: "What exactly are we agreeing to?" }
];

export function isLabPath(path: string): boolean {
  return path === LAB_HOME || path.startsWith(`${LAB_HOME}/`);
}

export function labConceptForPath(path: string): LabConcept | null {
  return LAB_CONCEPTS.find(concept => concept.to === path) ?? null;
}
