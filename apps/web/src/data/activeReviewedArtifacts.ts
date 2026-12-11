import activeManifestJson from "../../../../artifacts/active-reviewed-artifacts.json" with { type: "json" };

/**
 * Reads the checked-in active reviewed-artifact manifest. Loaders still import the
 * artifact JSON through literal paths (bundlers need them); they compare what they
 * loaded with the version named here and throw on any difference, and
 * scripts/verify/active-reviewed-artifacts.mjs fails the build first.
 */
export type ActiveReviewedArtifactFamily = "national_meps" | "wv_local_context" | "linked_condition";

const ACTIVE_MANIFEST_SCHEMA = "do.active-reviewed-artifacts.v1";

export function activeReviewedArtifactVersion(family: ActiveReviewedArtifactFamily): string {
  const manifest: unknown = activeManifestJson;
  if (
    manifest === null ||
    typeof manifest !== "object" ||
    (manifest as { schema_version?: unknown }).schema_version !== ACTIVE_MANIFEST_SCHEMA
  ) {
    throw new Error("Active reviewed-artifact manifest has an unexpected schema version.");
  }
  const families = (manifest as { families?: unknown }).families;
  const value =
    families !== null && typeof families === "object"
      ? (families as Record<string, unknown>)[family]
      : undefined;
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Active reviewed-artifact manifest has no entry for ${family}.`);
  }
  return value;
}
