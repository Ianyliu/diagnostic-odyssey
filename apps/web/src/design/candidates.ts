import type { DesignId } from "./designStore.ts";

export interface DesignCandidate {
  readonly id: DesignId;
  readonly name: string;
  readonly kind: "In production" | "Restored" | "Hybrid" | "New";
  /** The campaign that made it, so the latest ones can come first. */
  readonly round: 0 | 2 | 3;
  readonly from: string;
  readonly idea: string;
}

export const DESIGN_CANDIDATES: readonly DesignCandidate[] = [
  { id: "current", name: "Current", kind: "In production", round: 0, from: "30 December 2026, c1ca8af", idea: "The live homepage, for reference." },
  { id: "atlas", name: "Strategic Atlas", kind: "Restored", round: 3, from: "24 November 2026, 5b81f5f", idea: "The first screen visitors saw for two weeks: a centred question, its blue italic and three curves that cross." },
  { id: "stage", name: "Stage bar", kind: "Restored", round: 3, from: "11 December 2026, 654c92f", idea: "The same composition, but it names the product instead of the condition, and adds the edition." },
  { id: "confluence", name: "Confluence", kind: "Hybrid", round: 3, from: "Strategic Atlas, Clarity and the December rules for lines", idea: "The November curves, made of the records themselves. Every line is one piece of evidence, one assumption or one open question. They arrive at the marked page." },
  { id: "voyage", name: "Night voyage", kind: "Hybrid", round: 3, from: "Midnight route, Atelier Atlas and Confluence", idea: "The climbing route on the dark stage. Loose records lie around it and join at the stage that gathers them. It ends at the marked page." },
  { id: "page", name: "Marked page", kind: "New", round: 3, from: "No earlier version", idea: "The first screen is the page you would leave with. Every claim is underlined by how well it is known, and you can cover the guesses." },
  { id: "midnight", name: "Midnight route", kind: "Restored", round: 2, from: "23–24 November 2026, a839a6a and 706e56d", idea: "The dark first screen with the climbing route, on a homepage a third as long. It was replaced a few hours before release." },
  { id: "clarity", name: "Clarity", kind: "Restored", round: 2, from: "23 November 2026, e4f9dd2", idea: "A working plan and two real figures on the first screen. From a branch that was never merged." },
  { id: "channel", name: "Channel", kind: "Hybrid", round: 2, from: "Midnight route, Clarity and today’s known, assumed, unknown", idea: "The route becomes real: it shows how much turnout a plan can take, and which question narrows it." },
  { id: "sentence", name: "Plain sentence", kind: "New", round: 2, from: "Grew out of the editable paragraph in Working Plan and Folio (December 2026)", idea: "The whole product in plain sentences. A pilot is one of them, and its numbers can be typed over." },
  { id: "night", name: "Midnight sentence", kind: "Hybrid", round: 2, from: "Plain sentence and Midnight route, as an independent reviewer proposed", idea: "The same sentence on the dark stage of 23 November. The calmest of the dark first screens." }
];
