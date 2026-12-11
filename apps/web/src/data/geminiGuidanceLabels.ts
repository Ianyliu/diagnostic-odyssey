/**
 * User-facing labels for codes in a validated Gemini planning-guidance result. The server
 * defines the codes (apps/web/api/ai-guidance.ts); unknown codes fall back to plain words.
 */
const BOUNDARY_LABELS: Readonly<Record<string, string>> = {
  AI_assisted_draft_independently_verify: "AI-assisted draft; verify independently",
  no_model_execution: "no model was run"
};

const SECTION_STATE_LABELS: Readonly<Record<string, string>> = {
  available: "available",
  insufficient_evidence: "insufficient evidence",
  unavailable: "unavailable"
};

const REQUEST_TEMPLATE_LABELS: Readonly<Record<string, string>> = {
  draft_referral_timing: "Referral-to-appointment timing (draft request)",
  draft_diagnostic_pathway: "Symptom-to-diagnosis timing (draft request)"
};

const plainWords = (code: string): string => code.replaceAll("_", " ");

export function formatGuidanceBoundary(code: string): string {
  return BOUNDARY_LABELS[code] ?? plainWords(code);
}

export function formatGuidanceSectionState(code: string): string {
  return SECTION_STATE_LABELS[code] ?? plainWords(code);
}

export function formatGuidanceRequestTemplate(id: string): string {
  return REQUEST_TEMPLATE_LABELS[id] ?? plainWords(id);
}

export function formatGuidanceFieldCodes(codes: readonly string[]): string {
  return codes.map(plainWords).join(", ");
}
