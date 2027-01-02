import { useSyncExternalStore } from "react";
import { LAB_ROUTE, labConceptsEnabled } from "../data/labConcepts.ts";

/**
 * Design candidates: a comparison tool for local and Preview builds. A production build leaves it out.
 *
 * A design changes how the application looks, which homepage opens it and which view of Strategy Lab comes
 * first. It never changes data, calculations or exports. Nothing is shown or stored until someone chooses a
 * design, so an ordinary visit looks like the released site.
 */

/** Set by Vite, like the Strategy Lab concepts: on in local and Preview builds, off in production. */
declare const __DO_DESIGN_CANDIDATES__: boolean;
export const designCandidatesEnabled = typeof __DO_DESIGN_CANDIDATES__ === "boolean" && __DO_DESIGN_CANDIDATES__;

export const DESIGN_IDS = ["current", "atlas", "stage", "confluence", "voyage", "page", "midnight", "clarity", "channel", "sentence", "night"] as const;
export type DesignId = (typeof DESIGN_IDS)[number];

export const DESIGN_KEY = "diagnostic-odyssey.design";
export const parseDesign = (value: string | null | undefined): DesignId | null => DESIGN_IDS.find(id => id === value) ?? null;

/** Null means nobody is comparing designs. Choosing "current" keeps the comparison open. */
let chosen: DesignId | null = null;
const listeners = new Set<() => void>();

function apply(): void {
  if (chosen === null || chosen === "current") delete document.documentElement.dataset.design;
  else document.documentElement.dataset.design = chosen;
}

if (designCandidatesEnabled && typeof window !== "undefined") {
  // A link can carry a design, so two people can look at the same one.
  const linked = parseDesign(new URLSearchParams(window.location.search).get("design"));
  try {
    chosen = linked ?? parseDesign(window.localStorage.getItem(DESIGN_KEY));
    if (linked) window.localStorage.setItem(DESIGN_KEY, linked);
  } catch { chosen = linked; }
  apply();
}

export const designStore = {
  get: (): DesignId | null => chosen,
  choose(design: DesignId | null): void {
    chosen = design;
    try {
      if (design === null) window.localStorage.removeItem(DESIGN_KEY); else window.localStorage.setItem(DESIGN_KEY, design);
    } catch { /* The choice still holds for this page. */ }
    apply();
    listeners.forEach(listener => listener());
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }
};

export const useDesign = (): DesignId | null => useSyncExternalStore(designStore.subscribe, designStore.get);

/**
 * Where Strategy Lab opens. In a candidate it opens on the route to a decision, which the owner supports
 * provisionally; the released controls are its second view. Everywhere else it opens as released.
 */
export const strategyLabHome = (design: DesignId | null): string => (design !== null && design !== "current" && labConceptsEnabled ? LAB_ROUTE.to : "/pilot");
