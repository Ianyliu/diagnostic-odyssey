/** Types for active-reviewed-artifacts.mjs, used by TypeScript tests and the Vite build gate. */
export type ActiveReviewedArtifactFamily = "national_meps" | "wv_local_context" | "linked_condition";

export interface SelectionSite {
  readonly file: string;
  readonly importFamily?: ActiveReviewedArtifactFamily;
  readonly literals?: readonly { readonly family: ActiveReviewedArtifactFamily; readonly pattern: RegExp }[];
  readonly includes?: readonly ActiveReviewedArtifactFamily[];
  readonly embedded?: readonly {
    readonly family: ActiveReviewedArtifactFamily;
    readonly bytes: string;
    readonly digest: string;
  }[];
}

export const ACTIVE_MANIFEST_PATH: string;
export const ACTIVE_MANIFEST_SCHEMA: string;
export const ACTIVE_FAMILIES: Readonly<
  Record<ActiveReviewedArtifactFamily, { readonly primaryFile: string; declaredVersion(json: unknown): unknown }>
>;
export const SELECTION_SITES: readonly SelectionSite[];

export function defaultRepositoryRoot(): string;
export function readActiveReviewedArtifacts(root?: string): Readonly<Record<ActiveReviewedArtifactFamily, string>>;
export function validateActiveManifest(parsed: unknown): Readonly<Record<ActiveReviewedArtifactFamily, string>>;
export function activeReviewedArtifactPath(
  family: ActiveReviewedArtifactFamily,
  file?: string,
  root?: string
): string;
export function activeReviewedArtifactVersion(family: ActiveReviewedArtifactFamily, root?: string): string;
export function verifyActiveReviewedArtifacts(options?: {
  root?: string;
  inventory?: { artifacts: { directory: string; files: string[] }[] };
  sites?: readonly SelectionSite[];
}): { ok: boolean; failures: string[]; families: Readonly<Record<ActiveReviewedArtifactFamily, string>> | null };
