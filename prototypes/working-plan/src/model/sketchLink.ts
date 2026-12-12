import type { Scenario } from "@diagnostic-odyssey/contracts";
import { createPilotInputDraft, evaluatePilotInputDraft, type PilotInputDraft, type PilotNumericField } from "./app.ts";

/**
 * EXPERIMENTAL convenience, prototype only: a link that carries the eight numeric planning inputs
 * of a synthetic sketch, so a reviewer can open the same illustrative assumptions elsewhere.
 * It never carries free text, names, data requests, selections or anything a user typed outside
 * those eight numbers. Opening a link applies the numbers through the production draft validator;
 * it does not replace the session-only workspace or the saved-scenario library.
 */
const KEYS: Record<PilotNumericField, string> = {
  eligible_population: "e",
  reach: "r",
  capacity: "c",
  baseline_window_months: "b",
  alternative_window_months: "a",
  horizon_months: "h",
  fixed_cost: "f",
  per_participant_cost: "p"
};
const NUMBER = /^\d{1,9}(?:\.\d{1,4})?$/;

export function encodeSketch(scenario: Scenario): string {
  const draft = createPilotInputDraft(scenario);
  return (Object.keys(KEYS) as PilotNumericField[]).map(field => `${KEYS[field]}${draft[field]}`).join("~");
}

/** Returns the applied scenario, or null when the link is malformed or fails production validation. */
export function decodeSketch(encoded: string, base: Scenario): Scenario | null {
  if (encoded.length > 200) return null;
  const parts = encoded.split("~");
  if (parts.length !== 8) return null;
  const draft = {} as PilotInputDraft;
  for (const field of Object.keys(KEYS) as PilotNumericField[]) {
    const part = parts.find(candidate => candidate.startsWith(KEYS[field]));
    const raw = part?.slice(1) ?? "";
    if (!NUMBER.test(raw)) return null;
    draft[field] = raw;
  }
  return evaluatePilotInputDraft(draft, base).candidate;
}
