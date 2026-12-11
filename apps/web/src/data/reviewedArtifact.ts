import {
  assertValidArtifactBundle,
  type ArtifactBundle
} from "@diagnostic-odyssey/contracts";
// The import path must name the artifact selected in artifacts/active-reviewed-artifacts.json;
// scripts/verify/active-reviewed-artifacts.mjs fails verification and the build otherwise.
import reviewedArtifactJson from "../../../../artifacts/reviewed/meps-2024-long-covid-candidate-20260926T011343Z/bundle.json" with { type: "json" };
import { activeReviewedArtifactVersion } from "./activeReviewedArtifacts.ts";

export const REVIEWED_MEPS_ARTIFACT_VERSION: string =
  activeReviewedArtifactVersion("national_meps");

export function loadReviewedMepsArtifact(): ArtifactBundle {
  const candidate: unknown = reviewedArtifactJson;
  assertValidArtifactBundle(candidate);

  if (candidate.manifest.artifact_version !== REVIEWED_MEPS_ARTIFACT_VERSION) {
    throw new Error(
      `Unexpected reviewed MEPS artifact version: ${candidate.manifest.artifact_version}`
    );
  }

  return candidate;
}
