import { canExportEstimate, type ArtifactBundle, type LocalContextArtifact } from "@diagnostic-odyssey/contracts";
import { designCandidatesEnabled } from "../design/designStore.ts";
import { LAB_CONCEPTS, LAB_HOME, LAB_ROUTE, labConceptsEnabled } from "./labConcepts.ts";
import { pilotInputFields } from "./pilotInputDraft.ts";

/** Routes of the per-domain ledgers, shared with the evidence coverage matrix. */
export const BURDEN_DOMAIN_ROUTES: Readonly<Record<string, string>> = Object.freeze({
  "economic-healthcare": "/burden/medical",
  "healthcare-work-admin": "/burden/admin",
  "mental-human": "/burden/human",
  "work-function": "/burden/work"
});

export type PaletteAction = "toggle-uncertainty-lens" | "open-roadmap";

export interface PaletteCommand {
  readonly id: string;
  readonly group: "Go to" | "Actions" | "Burden measures" | "Local indicators" | "Assumptions";
  readonly label: string;
  readonly hint: string;
  /** Extra words that should find this command without being shown. */
  readonly keywords: string;
  readonly run: { readonly type: "navigate"; readonly to: string } | { readonly type: "action"; readonly action: PaletteAction };
}

const DESTINATIONS: readonly (readonly [string, string, string, string])[] = [
  ["/", "Overview", "Landing story", "home start landing"],
  ["/burden", "01 Burden", "National reviewed estimates", "national evidence meps spending"],
  ["/local-context", "02 Local context", "Statewide access indicators", "west virginia hrsa acs shortage"],
  ["/pilot", "03 Strategy Lab", "Planning assumptions and outputs", "pilot scenario simulate capacity reach"],
  ["/pilot#sensitivity", "Sensitivity explorer", "Test one assumption at a time", "strategy lab stress test"],
  ["/pilot#pilot-compare", "Compare strategies", "Presets beside the current inputs", "strategy lab presets side by side table"],
  ["/pilot#pilot-saved", "Saved scenarios", "Save, restore and compare versions", "strategy lab save restore version history library"],
  ["/brief", "04 Planning Brief", "Review, print and export", "export pdf json memo"],
  ["/brief/present", "Present the Planning Brief", "Full-screen slides for a meeting", "boardroom slides deck presentation projector meeting"],
  ["/data-requests", "Data requests", "Operational unknowns to verify", "requests gaps"],
  ["/evidence", "Evidence limits", "Intervention evidence and coverage", "coverage matrix gaps"],
  ["/burden/work", "Work & function ledger", "Reserved: no released measures", "work loss productivity unavailable gap"],
  ["/synthesis", "Synthesis workbench", "Pool study results, forest plot", "meta-analysis meta analysis heterogeneity forest"],
  ["/map", "County map preview", "Spatial clustering and association", "moran lee spatial correlation counties places choropleth"]
];

export function buildPaletteCommands(input: {
  bundle: ArtifactBundle | null;
  localContext: LocalContextArtifact | null;
  advisorAvailable: boolean;
}): PaletteCommand[] {
  const commands: PaletteCommand[] = DESTINATIONS.map(([to, label, hint, keywords]) => ({
    id: `go:${to}`, group: "Go to", label, hint, keywords, run: { type: "navigate", to }
  }));
  if (input.advisorAvailable) {
    commands.push({ id: "go:/advisor", group: "Go to", label: "Strategy AI Studio", hint: "Prompt handoff and illustrative views", keywords: "ai prompt gemini", run: { type: "navigate", to: "/advisor" } });
  }
  if (labConceptsEnabled) {
    commands.push(
      { id: `go:${LAB_ROUTE.to}`, group: "Go to", label: LAB_ROUTE.label, hint: "Strategy Lab concept", keywords: "lab plan question ask first turnout uncertainty", run: { type: "navigate", to: LAB_ROUTE.to } },
      { id: `go:${LAB_HOME}`, group: "Go to", label: "Before you commit", hint: "Strategy Lab concept", keywords: "lab plan questions promise unknown", run: { type: "navigate", to: LAB_HOME } },
      ...LAB_CONCEPTS.map(concept => ({
        id: `go:${concept.to}`, group: "Go to" as const, label: concept.question, hint: "Strategy Lab concept", keywords: `lab ${concept.label}`, run: { type: "navigate" as const, to: concept.to }
      }))
    );
  }
  if (designCandidatesEnabled) {
    commands.push({ id: "go:/designs", group: "Go to", label: "Design comparison", hint: "Every design, past and proposed", keywords: "theme look history homepage", run: { type: "navigate", to: "/designs" } });
  }
  commands.push(
    { id: "action:lens", group: "Actions", label: "Toggle uncertainty lens", hint: "Lead with intervals instead of point estimates", keywords: "confidence interval ci range", run: { type: "action", action: "toggle-uncertainty-lens" } },
    { id: "action:roadmap", group: "Actions", label: "Open coverage and roadmap", hint: "Editions, compatibility and onboarding", keywords: "edition me/cfs mecfs payer planned", run: { type: "action", action: "open-roadmap" } }
  );
  for (const domain of input.bundle?.burden_domains ?? []) {
    for (const estimate of domain.measures.filter(canExportEstimate)) {
      commands.push({
        id: `measure:${estimate.estimate_id}`,
        group: "Burden measures",
        label: estimate.label,
        hint: domain.label,
        keywords: `${estimate.measure_id} ${estimate.unit}`,
        // The Burden page opens the measure's domain and focuses the measure named in this fragment,
        // so a search result lands on the measure rather than the top of a domain page.
        run: { type: "navigate", to: `/burden#burden-measure-${estimate.estimate_id}` }
      });
    }
  }
  for (const indicator of input.localContext?.indicators ?? []) {
    commands.push({
      id: `indicator:${indicator.indicator_id}`,
      group: "Local indicators",
      label: indicator.label,
      hint: indicator.geography_name,
      keywords: `${indicator.indicator_id} ${indicator.source_agency ?? ""}`,
      run: { type: "navigate", to: "/local-context" }
    });
  }
  for (const field of pilotInputFields) {
    commands.push({
      id: `assumption:${field.key}`,
      group: "Assumptions",
      label: field.label,
      hint: "Strategy Lab assumption",
      keywords: field.key.replaceAll("_", " "),
      run: { type: "navigate", to: "/pilot#pilot-assumptions" }
    });
  }
  return commands;
}

/**
 * Every whitespace-separated term must appear in the label, hint, group or keywords. Matches at the
 * start of the label rank first, then matches elsewhere in the label, then keyword-only matches;
 * the original order breaks ties. An empty query returns destinations and actions only.
 */
export function filterPaletteCommands(commands: readonly PaletteCommand[], query: string, limit = 30): PaletteCommand[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return commands.filter(command => command.group === "Go to" || command.group === "Actions").slice(0, limit);
  const scored: { command: PaletteCommand; score: number; index: number }[] = [];
  commands.forEach((command, index) => {
    const label = command.label.toLowerCase();
    const haystack = `${label} ${command.hint} ${command.group} ${command.keywords}`.toLowerCase();
    if (!terms.every(term => haystack.includes(term))) return;
    const score = label.startsWith(terms[0]!) ? 0 : terms.every(term => label.includes(term)) ? 1 : 2;
    scored.push({ command, score, index });
  });
  return scored.sort((a, b) => a.score - b.score || a.index - b.index).slice(0, limit).map(entry => entry.command);
}
