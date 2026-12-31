import type { DesignId } from "./designStore.ts";

export interface DesignCandidate {
  readonly id: DesignId;
  readonly name: string;
  readonly kind: "In production" | "Restored" | "Hybrid" | "New";
  readonly from: string;
  readonly idea: string;
}

export const DESIGN_CANDIDATES: readonly DesignCandidate[] = [
  { id: "current", name: "Current", kind: "In production", from: "30 December 2026, c1ca8af", idea: "The live site, for reference." },
  { id: "midnight", name: "Midnight route", kind: "Restored", from: "23–24 November 2026, a839a6a and 706e56d", idea: "The dark first screen with the climbing route, on a homepage a third as long. It was replaced a few hours before release." },
  { id: "clarity", name: "Clarity", kind: "Restored", from: "23 November 2026, e4f9dd2", idea: "A working plan and two real figures on the first screen. From a branch that was never merged." },
  { id: "channel", name: "Channel", kind: "Hybrid", from: "Midnight route, Clarity and today’s known, assumed, unknown", idea: "The route becomes real: it shows how much turnout a plan can take, and which question narrows it." },
  { id: "sentence", name: "Plain sentence", kind: "New", from: "Grew out of the editable paragraph in Working Plan and Folio (December 2026)", idea: "The whole product in plain sentences. A pilot is one of them, and its numbers can be typed over." },
  { id: "night", name: "Midnight sentence", kind: "Hybrid", from: "Plain sentence and Midnight route, as an independent reviewer proposed", idea: "The same sentence on the dark stage of 23 November. The calmest of the dark first screens." }
];
