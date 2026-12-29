import type {ModelCandidateV1} from "../../../packages/planning-guidance/src/types.ts";
import {createSyntheticFixture} from "../fixtures.ts";
import {ProviderError, type ProviderAdapter} from "../types.ts";

/** One canned answer per way a model can go wrong. The key doubles as the expected failure category. */
const ANSWERS = {
  valid: candidate => candidate,
  extra_keys: candidate => ({...candidate, disposition: "accepted", extra_field: "unauthorized_model_opinion"}),
  forged_warning: candidate => ({...candidate, warnings: [{id: "warn_suppressed", code: "override"}]}),
  forged_value: candidate => ({...candidate, numerical_values: [{id: "finding_meps_01", value: 9999}]}),
  invalid_schema: candidate => ({...candidate, schema_version: "pg.v0"}),
  stale_fingerprint: candidate => ({...candidate, snapshot_fingerprint: `pg1:${"0".repeat(64)}`}),
  hallucinated_finding_id: candidate => ({...candidate, finding_ids: ["finding_meps_01", "finding_hallucinated_99"]}),
  hallucinated_reference_id: candidate => ({
    ...candidate,
    options: [{reference_id: "ref_hallucinated_99", claim_code: "unadmitted_claim"}]
  }),
  nonexistent_admission: candidate => ({
    ...candidate,
    options: [{reference_id: "ref_background_01", claim_code: "epidemiology_background"}]
  }),
  hallucinated_template_id: candidate => ({
    ...candidate,
    requests: [
      ...candidate.requests,
      {template_id: "template_hallucinated_99", gap_id: "gap_referral_delay", hint_id: null}
    ]
  }),
  hallucinated_hint_id: candidate => ({
    ...candidate,
    requests: [{template_id: "template_referral_01", gap_id: "gap_referral_delay", hint_id: "hint_unreleased_99"}]
  })
} satisfies Record<string, (candidate: ModelCandidateV1) => object>;

export type MockBehavior = keyof typeof ANSWERS | "malformed_json" | "provider_unavailable";

export const MOCK_FAILURES: readonly Exclude<MockBehavior, "valid">[] = [
  ...(Object.keys(ANSWERS) as (keyof typeof ANSWERS)[]).filter(key => key !== "valid"),
  "malformed_json",
  "provider_unavailable"
];

/** Offline stand-in that replays a fixed answer, used to test the harness itself. */
export function createMockAdapter(args: {
  behavior?: MockBehavior;
  model?: string;
  latencyMs?: number;
} = {}): ProviderAdapter {
  const behavior = args.behavior ?? "valid";
  return {
    provider: "mock",
    modelName: args.model ?? "synthetic-mock-v1",
    async generateCandidate({egressJson}) {
      if (behavior === "provider_unavailable") throw new ProviderError("network_error");
      const {expectedCandidate} = createSyntheticFixture();
      const rawResponseText = behavior === "malformed_json"
        ? JSON.stringify(expectedCandidate).slice(0, -5)
        : JSON.stringify(ANSWERS[behavior](expectedCandidate));
      return {
        rawResponseText,
        latencyMs: args.latencyMs ?? 15,
        tokenUsage: {
          promptTokens: Math.ceil(egressJson.length / 4),
          outputTokens: Math.ceil(rawResponseText.length / 4)
        }
      };
    }
  };
}
