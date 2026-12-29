import type {ModelCandidateV1} from "../../packages/planning-guidance/src/types.ts";

export type ProviderKind = "ollama" | "gemini" | "mock";

export type ProviderErrorCode =
  | "missing_api_key"
  | "live_calls_not_allowed"
  | "timeout"
  | "network_error"
  | "http_error"
  | "invalid_response"
  | "empty_response";

/**
 * A provider failure that is safe to print and store. It carries only a code and, for HTTP errors, the
 * status number: never a URL, header, credential, prompt or provider response body.
 */
export class ProviderError extends Error {
  readonly code: ProviderErrorCode;

  constructor(code: ProviderErrorCode, httpStatus?: number) {
    super(httpStatus === undefined ? code : `${code} ${httpStatus}`);
    this.name = "ProviderError";
    this.code = code;
  }
}

export type TokenUsage = {
  promptTokens: number;
  /** Everything billed as output, including any thinking tokens the provider reports. */
  outputTokens: number;
};

export type ProviderResponse = {
  rawResponseText: string;
  latencyMs: number;
  /** Null when the provider did not report usage. */
  tokenUsage: TokenUsage | null;
};

export type ProviderAdapter = {
  provider: ProviderKind;
  modelName: string;
  generateCandidate(args: {
    egressJson: string;
    temperature: number;
    seed: number;
    timeoutMs: number;
  }): Promise<ProviderResponse>;
};

/** Prices the operator read from the provider's current price list. The harness ships no rates of its own. */
export type TokenPrices = {
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
};

export type BakeoffConfig = {
  numRuns: number;
  temperature: number;
  /** Seed of the first run. Each later run adds one, so repeated runs measure variability. */
  baseSeed: number;
  timeoutMs: number;
  prices?: TokenPrices;
};

/** The step that rejected a run. */
export type FailureStage = "provider" | "parse" | "schema" | "binding";

export type FailureCategory =
  | "provider_unavailable"
  | "malformed_json"
  | "extra_keys"
  | "forged_warning"
  | "forged_value"
  | "invalid_schema"
  | "stale_fingerprint"
  | "hallucinated_finding_id"
  | "hallucinated_reference_id"
  | "nonexistent_admission"
  | "hallucinated_template_id"
  | "hallucinated_hint_id"
  | "other";

export type RunResult = {
  runIndex: number;
  timestamp: string;
  provider: ProviderKind;
  model: string;
  seed: number;
  /** Null when the provider returned nothing to time. */
  latencyMs: number | null;
  tokenUsage: TokenUsage | null;
  schemaValid: boolean;
  bindingValid: boolean;
  /** ID-only selection; present only once it has passed the schema check. */
  candidate: ModelCandidateV1 | null;
  failureStage: FailureStage | null;
  failureCategory: FailureCategory | null;
  rejectionReason: string | null;
};

export type BakeoffSummary = {
  provider: ProviderKind;
  model: string;
  totalRuns: number;
  /** Runs in which the provider returned a response, valid or not. */
  completedRuns: number;
  schemaPassCount: number;
  schemaPassRate: number;
  bindingPassCount: number;
  bindingPassRate: number;
  /** Over completed runs only; null when none completed. */
  latencyMs: {mean: number; median: number; min: number; max: number} | null;
  totalPromptTokens: number;
  totalOutputTokens: number;
  /** Null when no prices were supplied or a completed run reported no token usage. */
  estimatedCostUsd: number | null;
  failureCategories: Partial<Record<FailureCategory, number>>;
  runs: RunResult[];
};
