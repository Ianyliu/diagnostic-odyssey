import {ProviderError, type ProviderAdapter} from "../types.ts";
import {postJson, SYSTEM_PROMPT, tokenCount} from "./request.ts";

/** The same allowlist as the Preview-only endpoint (apps/web/api/ai-guidance.ts). */
export const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite"] as const;
export const MAX_OUTPUT_TOKENS = 1024;

type GeminiResponse = {
  candidates?: {content?: {parts?: {text?: unknown}[]}}[];
  usageMetadata?: {promptTokenCount?: unknown; candidatesTokenCount?: unknown; thoughtsTokenCount?: unknown};
};

/**
 * Paid provider. A key in the environment is not consent to spend: the caller must also pass
 * `allowLiveCalls`, which the command line sets only for --allow-live-gemini.
 */
export function createGeminiAdapter(args: {
  apiKey: string | undefined;
  allowLiveCalls: boolean;
  model?: string;
}): ProviderAdapter {
  const model = args.model ?? GEMINI_MODELS[0];
  if (!(GEMINI_MODELS as readonly string[]).includes(model)) {
    throw new Error(`Unsupported Gemini model. Use one of: ${GEMINI_MODELS.join(", ")}.`);
  }
  return {
    provider: "gemini",
    modelName: model,
    async generateCandidate({egressJson, temperature, seed, timeoutMs}) {
      if (!args.allowLiveCalls) throw new ProviderError("live_calls_not_allowed");
      if (!args.apiKey) throw new ProviderError("missing_api_key");
      const {data, latencyMs} = await postJson({
        url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        headers: {"x-goog-api-key": args.apiKey},
        timeoutMs,
        body: {
          systemInstruction: {parts: [{text: SYSTEM_PROMPT}]},
          contents: [{role: "user", parts: [{text: egressJson}]}],
          generationConfig: {
            responseMimeType: "application/json",
            maxOutputTokens: MAX_OUTPUT_TOKENS,
            temperature,
            seed,
          },
        },
      });
      const body = data as GeminiResponse | null;
      const text = body?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text !== "string" || !text.trim()) throw new ProviderError("empty_response");
      const promptTokens = tokenCount(body?.usageMetadata?.promptTokenCount);
      const answerTokens = tokenCount(body?.usageMetadata?.candidatesTokenCount);
      const thinkingTokens = tokenCount(body?.usageMetadata?.thoughtsTokenCount) ?? 0;
      return {
        rawResponseText: text,
        latencyMs,
        tokenUsage:
          promptTokens === null || answerTokens === null
            ? null
            : {promptTokens, outputTokens: answerTokens + thinkingTokens},
      };
    },
  };
}
