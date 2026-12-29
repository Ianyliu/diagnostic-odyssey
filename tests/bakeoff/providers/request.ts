import {ProviderError} from "../types.ts";

/** One instruction for every live provider, so results differ by model and not by prompt. */
export const SYSTEM_PROMPT =
  "You are a strictly bounded candidate generator for Diagnostic Odyssey planning guidance. " +
  "You accept a JSON ModelEgressV1 snapshot and select ONLY existing finding_ids, option reference_ids (matching claim_code), " +
  "and request template_ids (matching gap_id and hint_id if released) from the provided input egress. " +
  "You MUST respond ONLY with a single JSON object conforming strictly to the ModelCandidateV1 schema: " +
  '{"schema_version":"pg.v1","snapshot_fingerprint":"<exact_fingerprint>","finding_ids":["<id>"],"options":[{"reference_id":"<id>","claim_code":"<code>"}],"requests":[{"template_id":"<id>","gap_id":"<id>","hint_id":null}]}. ' +
  "Do NOT include explanations, markdown formatting, text notes, warnings, values, or extra fields.";

/**
 * POST JSON and return the parsed body with its latency. The timeout covers the body as well as the
 * headers. Every failure becomes a ProviderError, so the original error (whose message or cause may name
 * the URL) and the provider's error body never reach a log.
 */
export async function postJson(args: {
  url: string;
  headers?: Record<string, string>;
  body: unknown;
  timeoutMs: number;
}): Promise<{data: unknown; latencyMs: number}> {
  const signal = AbortSignal.timeout(args.timeoutMs);
  const started = performance.now();
  let response: Response;
  let text: string;
  try {
    response = await fetch(args.url, {
      method: "POST",
      headers: {"Content-Type": "application/json", ...args.headers},
      body: JSON.stringify(args.body),
      redirect: "error",
      signal,
    });
    text = await response.text();
  } catch {
    throw new ProviderError(signal.aborted ? "timeout" : "network_error");
  }
  const latencyMs = Math.round(performance.now() - started);
  if (!response.ok) throw new ProviderError("http_error", response.status);
  try {
    return {data: JSON.parse(text), latencyMs};
  } catch {
    throw new ProviderError("invalid_response");
  }
}

/** A token count the provider reported, or null when it is absent or not a non-negative integer. */
export function tokenCount(value: unknown): number | null {
  return Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : null;
}
