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
  { id: "midnight", name: "Midnight route", kind: "Restored", from: "23–24 November 2026, a839a6a and 706e56d", idea: "The dark first screen with the climbing route, on a homepage a third as long. It was replaced the evening before release." },
  { id: "clarity", name: "Clarity", kind: "Restored", from: "23 November 2026, e4f9dd2", idea: "A working plan and two real figures on the first screen. From a branch that was never merged." },
  { id: "channel", name: "Channel", kind: "Hybrid", from: "Midnight route, Clarity and today’s known, assumed, unknown", idea: "The route becomes real: it shows how much turnout a plan can take, and which question narrows it." },
  { id: "sentence", name: "Plain sentence", kind: "New", from: "No earlier version", idea: "A pilot is one sentence whose numbers can be typed over. No picture and no cards." }
];
