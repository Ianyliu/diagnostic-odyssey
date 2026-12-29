import type {
  ModelCandidateV1,
  PlanningGuidanceInputV1,
  VerifiedAuthority,
} from "../../packages/planning-guidance/src/types.ts";
import {
  assertCandidate,
  assertOutput,
  bindCandidate,
  fingerprint,
  projectEgress,
} from "../../packages/planning-guidance/src/index.ts";
import {ProviderError} from "./types.ts";
import type {
  BakeoffConfig,
  BakeoffSummary,
  FailureCategory,
  FailureStage,
  ProviderAdapter,
  ProviderResponse,
  RunResult,
} from "./types.ts";

const CANDIDATE_KEYS = new Set(["schema_version", "snapshot_fingerprint", "finding_ids", "options", "requests"]);
const MAX_REASON_LENGTH = 160;

/** Why the closed schema refused a parsed response, read from its shape rather than from error text. */
export function classifySchemaFailure(parsed: unknown): FailureCategory {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return "invalid_schema";
  const extra = Object.keys(parsed).filter(key => !CANDIDATE_KEYS.has(key));
  if (extra.some(key => /warning/i.test(key))) return "forged_warning";
  if (extra.some(key => /value|estimate|numeric/i.test(key))) return "forged_value";
  return extra.length > 0 ? "extra_keys" : "invalid_schema";
}

/** Why a well-formed candidate could not be bound, found by comparing its IDs with the trusted input. */
export function classifyBindingFailure(
  candidate: ModelCandidateV1,
  input: PlanningGuidanceInputV1,
  expectedFingerprint: string
): FailureCategory {
  if (candidate.snapshot_fingerprint !== expectedFingerprint) return "stale_fingerprint";
  const findings = new Set(input.national_findings.map(finding => finding.id));
  if (candidate.finding_ids.some(id => !findings.has(id))) return "hallucinated_finding_id";
  const references = new Map(input.narrative_admission.references.map(reference => [reference.id, reference]));
  if (candidate.options.some(option => !references.has(option.reference_id))) return "hallucinated_reference_id";
  const inadmissible = candidate.options.some(option => {
    const reference = references.get(option.reference_id);
    return reference?.allowed_use !== "planning_option_to_investigate" || reference.claim_code !== option.claim_code;
  });
  if (inadmissible) return "nonexistent_admission";
  const unknownTemplate = candidate.requests.some(request => !input.request_templates.some(template =>
    template.id === request.template_id && template.gap_id === request.gap_id));
  if (unknownTemplate) return "hallucinated_template_id";
  const unknownHint = candidate.requests.some(request =>
    request.hint_id !== null && !input.hint_admission.hints.some(hint =>
      hint.id === request.hint_id && hint.template_id === request.template_id));
  return unknownHint ? "hallucinated_hint_id" : "other";
}

type Verdict = Pick<
  RunResult,
  "schemaValid" | "bindingValid" | "candidate" | "failureStage" | "failureCategory" | "rejectionReason"
>;

function rejected(
  stage: FailureStage,
  category: FailureCategory,
  reason: string,
  candidate: ModelCandidateV1 | null = null
): Verdict {
  return {
    schemaValid: candidate !== null,
    bindingValid: false,
    candidate,
    failureStage: stage,
    failureCategory: category,
    rejectionReason: reason.slice(0, MAX_REASON_LENGTH)
  };
}

const contractMessage = (error: unknown) => error instanceof Error ? error.message : "unknown contract error";

/** Parse, check and bind one answer with the real contract functions. */
function judge(
  rawResponseText: string,
  input: PlanningGuidanceInputV1,
  authority: VerifiedAuthority,
  expectedFingerprint: string,
  generation: {id: string; at: string}
): Verdict {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawResponseText);
  } catch {
    // The parser's own message quotes the response, so it is not repeated.
    return rejected("parse", "malformed_json", "response is not valid JSON");
  }
  try {
    assertCandidate(parsed);
  } catch {
    // Contract messages at this stage can name the model's own keys, so only the category is kept.
    return rejected("schema", classifySchemaFailure(parsed), "response does not match ModelCandidateV1");
  }
  const candidate: ModelCandidateV1 = parsed;
  try {
    assertOutput(
      bindCandidate(input, authority, candidate, generation.id, generation.at, expectedFingerprint),
      input,
      authority
    );
  } catch (error) {
    return rejected(
      "binding",
      classifyBindingFailure(candidate, input, expectedFingerprint),
      contractMessage(error),
      candidate
    );
  }
  return {
    schemaValid: true,
    bindingValid: true,
    candidate,
    failureStage: null,
    failureCategory: null,
    rejectionReason: null
  };
}

function describeLatency(values: number[]): BakeoffSummary["latencyMs"] {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return {
    mean: Math.round(sorted.reduce((sum, value) => sum + value, 0) / sorted.length),
    median: sorted.length % 2 === 1 ? sorted[middle]! : Math.round((sorted[middle - 1]! + sorted[middle]!) / 2),
    min: sorted[0]!,
    max: sorted[sorted.length - 1]!
  };
}

/** Ask the provider for a candidate `numRuns` times and judge each answer. */
export async function runBakeoffEvaluation(args: {
  adapter: ProviderAdapter;
  input: PlanningGuidanceInputV1;
  authority: VerifiedAuthority;
  config: BakeoffConfig;
}): Promise<BakeoffSummary> {
  const {adapter, input, authority, config} = args;
  const egressJson = JSON.stringify(projectEgress(input, authority));
  const expectedFingerprint = fingerprint(input, authority);
  const runs: RunResult[] = [];

  for (let index = 0; index < config.numRuns; index++) {
    const timestamp = new Date().toISOString();
    const seed = config.baseSeed + index;
    let response: ProviderResponse | null = null;
    let verdict: Verdict;
    try {
      response = await adapter.generateCandidate({
        egressJson,
        temperature: config.temperature,
        seed,
        timeoutMs: config.timeoutMs
      });
      verdict = judge(response.rawResponseText, input, authority, expectedFingerprint, {
        id: `gen_bakeoff_${index + 1}`,
        at: timestamp
      });
    } catch (error) {
      // Anything other than a ProviderError could name a URL or a key, so its text is not kept.
      const reason = error instanceof ProviderError ? error.message : "unexpected provider failure";
      verdict = rejected("provider", "provider_unavailable", reason);
    }
    runs.push({
      runIndex: index + 1,
      timestamp,
      provider: adapter.provider,
      model: adapter.modelName,
      seed,
      latencyMs: response?.latencyMs ?? null,
      tokenUsage: response?.tokenUsage ?? null,
      ...verdict
    });
  }

  const completed = runs.filter(run => run.latencyMs !== null);
  const schemaPassCount = runs.filter(run => run.schemaValid).length;
  const bindingPassCount = runs.filter(run => run.bindingValid).length;
  const totalPromptTokens = runs.reduce((sum, run) => sum + (run.tokenUsage?.promptTokens ?? 0), 0);
  const totalOutputTokens = runs.reduce((sum, run) => sum + (run.tokenUsage?.outputTokens ?? 0), 0);
  // A request that failed may still have been billed, so a cost is stated only when every run reported usage.
  const usageComplete = runs.length > 0 && runs.every(run => run.tokenUsage !== null);
  const failureCategories: BakeoffSummary["failureCategories"] = {};
  for (const {failureCategory} of runs) {
    if (failureCategory) failureCategories[failureCategory] = (failureCategories[failureCategory] ?? 0) + 1;
  }

  return {
    provider: adapter.provider,
    model: adapter.modelName,
    totalRuns: runs.length,
    completedRuns: completed.length,
    schemaPassCount,
    schemaPassRate: runs.length > 0 ? schemaPassCount / runs.length : 0,
    bindingPassCount,
    bindingPassRate: runs.length > 0 ? bindingPassCount / runs.length : 0,
    latencyMs: describeLatency(completed.map(run => run.latencyMs!)),
    totalPromptTokens,
    totalOutputTokens,
    estimatedCostUsd: config.prices && usageComplete
      ? (totalPromptTokens * config.prices.inputUsdPerMillion
          + totalOutputTokens * config.prices.outputUsdPerMillion) / 1_000_000
      : null,
    failureCategories,
    runs
  };
}
