import type { LocalContextArtifact } from "@diagnostic-odyssey/contracts";
// Must be the wv_local_context artifact named in artifacts/active-reviewed-artifacts.json (verify:artifacts).
import reviewedLocalContextJson from "../../../../artifacts/reviewed/local-context-wv-hrsa-acs-candidate-20260924T052332Z/local-context.json" with { type: "json" };
import { REVIEWED_MEPS_ARTIFACT_VERSION } from "./reviewedArtifact.ts";
import {
  assertReviewedWvLocalContextArtifact,
  assertReviewedWvLocalContextRuntimeCompatibility,
  REVIEWED_WV_LOCAL_CONTEXT_ARTIFACT_VERSION
} from "./reviewedLocalContextValidation.ts";

export { REVIEWED_WV_LOCAL_CONTEXT_ARTIFACT_VERSION };

export function loadReviewedWvLocalContextArtifact(): LocalContextArtifact {
  assertReviewedWvLocalContextRuntimeCompatibility(REVIEWED_MEPS_ARTIFACT_VERSION);

  const candidate: unknown = reviewedLocalContextJson;
  return assertReviewedWvLocalContextArtifact(candidate);
}
