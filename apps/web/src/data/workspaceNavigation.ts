import { LAB_CONCEPTS, LAB_HOME, LAB_ROUTE, isLabPath, labConceptForPath } from "./labConcepts.ts";

/** Navigation describes evidence roles; it does not gate or score progress. */
export const workspaceStages = [
  {to: "/burden", label: "Burden", shortLabel: "Burden", role: "National descriptive evidence"},
  {to: "/local-context", label: "Local context", shortLabel: "Local context", role: "Implementation constraints"},
  {to: "/pilot", label: "Strategy Lab", shortLabel: "Strategy Lab", role: "Explicit planning assumptions"},
  {to: "/brief", label: "Planning Brief", shortLabel: "Planning Brief", role: "Evidence into a decision"}
] as const;

export function workspaceStageForPath(path: string): string | null {
  if (path === "/evidence" || path === "/synthesis" || path.startsWith("/burden")) return "/burden";
  if (path === "/map") return "/local-context";
  if (isLabPath(path)) return "/pilot";
  if (path === "/data-requests") return null;
  if (path.startsWith("/concept/") || path === "/advisor") return null;
  return workspaceStages.find(stage => stage.to === path)?.to ?? null;
}

/**
 * One entry in the bar under the header. A "place" is a route; a "section" is a fragment on the
 * current page. The label is the link's whole accessible name.
 */
export interface StageView {
  readonly to: string;
  readonly label: string;
  readonly kind: "place" | "section";
  /** Short qualifier shown beside the label, for example an unreviewed preview. */
  readonly tag?: string;
}

export interface StageViews {
  /** Accessible name of the navigation landmark. */
  readonly label: string;
  readonly views: readonly StageView[];
}

const BURDEN_VIEWS: StageViews = {
  label: "Burden views",
  views: [
    {to: "/burden", label: "All domains", kind: "place"},
    {to: "/burden/medical", label: "Medical", kind: "place"},
    {to: "/burden/admin", label: "Administrative time", kind: "place"},
    {to: "/burden/human", label: "Human & distress", kind: "place"},
    {to: "/evidence", label: "Evidence limits", kind: "place"},
    {to: "/synthesis", label: "Synthesis", kind: "place"}
  ]
};

const LOCAL_VIEWS: StageViews = {
  label: "Local context views",
  views: [
    {to: "/local-context", label: "Statewide indicators", kind: "place"},
    {to: "/map", label: "County map", kind: "place", tag: "preview"}
  ]
};

/** The name is relied on by the browser suites, which jump to Sensitivity through this landmark. */
const STRATEGY_LAB_VIEWS: StageViews = {
  label: "Strategy Lab sections",
  views: [
    {to: "#pilot-assumptions", label: "Assumptions", kind: "section"},
    {to: "#pilot-results", label: "Outputs", kind: "section"},
    {to: "#sensitivity", label: "Sensitivity", kind: "section"},
    {to: "#pilot-compare", label: "Compare", kind: "section"},
    {to: "#pilot-saved", label: "Saved scenarios", kind: "section"}
  ]
};

/** Experimental routes (/lab). The released lab comes first, so the two are one click apart. */
const LAB_CONCEPT_VIEWS: StageViews = {
  label: "Strategy Lab concepts",
  views: [
    {to: "/pilot", label: "Strategy Lab", kind: "place"},
    {to: LAB_HOME, label: "Before you commit", kind: "place", tag: "concept"},
    ...LAB_CONCEPTS.map(({to, label}) => ({to, label, kind: "place" as const}))
  ]
};

/** The integrated page needs no list of the experiments it replaces. They are linked once, at its foot. */
const LAB_ROUTE_VIEWS: StageViews = {
  label: "Strategy Lab concepts",
  views: [
    {to: "/pilot", label: "Strategy Lab", kind: "place"},
    {...LAB_ROUTE, kind: "place", tag: "concept"}
  ]
};

/** While the route is Strategy Lab's opening view, both pages list the same two, in that order. */
const ROUTE_FIRST: StageViews["views"] = [
  {to: LAB_ROUTE.to, label: LAB_ROUTE.label, kind: "place"},
  {to: "/pilot", label: "Scenario controls", kind: "place"}
];

const BRIEF_VIEWS: StageViews = {
  label: "Planning Brief views",
  views: [
    {to: "/brief", label: "Brief", kind: "place"},
    {to: "/advisor", label: "Strategy AI", kind: "place"}
  ]
};

/**
 * Where everything in the current stage lives. Supporting tools sit with the stage they serve
 * (Evidence limits and Synthesis with Burden, the county map with Local context, Strategy AI with
 * the Brief it reads) instead of in separate header buttons. Data requests has no views of its own.
 */
export function stageViewsForPath(path: string, options: {advisorAvailable?: boolean} = {}): StageViews | null {
  if (path === "/brief" || path === "/advisor" || path.startsWith("/concept/")) {
    return options.advisorAvailable ? BRIEF_VIEWS : null;
  }
  if (path === LAB_ROUTE.to) return LAB_ROUTE_VIEWS;
  if (isLabPath(path)) return LAB_CONCEPT_VIEWS;
  const stage = workspaceStageForPath(path);
  if (stage === "/burden") return BURDEN_VIEWS;
  if (stage === "/local-context") return LOCAL_VIEWS;
  if (stage === "/pilot") return STRATEGY_LAB_VIEWS;
  return null;
}

/** The same bar while a candidate opens Strategy Lab on the route. The released sections all stay. */
export function routeFirstViews(path: string, released: StageViews | null): StageViews | null {
  if (path === LAB_ROUTE.to) return {label: "Strategy Lab views", views: ROUTE_FIRST};
  return path === "/pilot" ? {label: "Strategy Lab views", views: [...ROUTE_FIRST, ...STRATEGY_LAB_VIEWS.views]} : released;
}

/** The one place that is current for a path. The reserved Work and function ledger has none. */
export function activeStageView(path: string, views: StageViews): string | null {
  const target = path.startsWith("/concept/") ? "/advisor" : path;
  return views.views.find(view => view.kind === "place" && view.to === target)?.to ?? null;
}

export function pageTitleForPath(path: string): string {
  if (path === "/") return "Diagnostic Odyssey | Evidence & Pilot Strategy Workspace";
  if (path === "/designs") return "Design comparison | Diagnostic Odyssey";
  if (path === "/burden/medical") return "Medical & Service Use · Burden | Diagnostic Odyssey";
  if (path === "/burden/work") return "Work & Function · Burden | Diagnostic Odyssey";
  if (path === "/burden/admin") return "Administrative Time · Burden | Diagnostic Odyssey";
  if (path === "/burden/human") return "Human & Distress · Burden | Diagnostic Odyssey";
  if (path.startsWith("/burden")) return "Burden | Diagnostic Odyssey";
  if (path === "/local-context") return "Local context | Diagnostic Odyssey";
  if (path === "/pilot") return "Strategy Lab | Diagnostic Odyssey";
  if (path === LAB_ROUTE.to) return `${LAB_ROUTE.label} · Strategy Lab concept | Diagnostic Odyssey`;
  if (isLabPath(path)) return `${labConceptForPath(path)?.label ?? "Before you commit"} · Strategy Lab concept | Diagnostic Odyssey`;
  if (path === "/data-requests") return "Data requests | Diagnostic Odyssey";
  if (path === "/brief") return "Planning Brief | Diagnostic Odyssey";
  if (path === "/brief/present") return "Present · Planning Brief | Diagnostic Odyssey";
  if (path === "/evidence") return "Intervention Evidence & Limits | Diagnostic Odyssey";
  if (path === "/synthesis") return "Evidence Synthesis Workbench | Diagnostic Odyssey";
  if (path === "/map") return "County Map Preview · Local context | Diagnostic Odyssey";
  if (path === "/advisor" || path === "/concept/future-ai") return "Strategy AI Studio | Diagnostic Odyssey";
  return "Diagnostic Odyssey";
}
