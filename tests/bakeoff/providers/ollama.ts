import {ProviderError, type ProviderAdapter} from "../types.ts";
import {postJson, SYSTEM_PROMPT, tokenCount} from "./request.ts";

export const DEFAULT_OLLAMA_HOST = "http://127.0.0.1:11434";
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

type OllamaResponse = {
  message?: {content?: unknown};
  prompt_eval_count?: unknown;
  eval_count?: unknown;
};

/** Local models only: a host that is not this machine is refused before any request is made. */
export function createOllamaAdapter(args: {host?: string; model?: string} = {}): ProviderAdapter {
  const host = new URL(args.host ?? DEFAULT_OLLAMA_HOST);
  if (host.protocol !== "http:" || !LOOPBACK_HOSTS.has(host.hostname) || host.username || host.password) {
    throw new Error("Ollama must run on this machine: use a plain http://127.0.0.1 address without credentials.");
  }
  const model = args.model ?? "qwen3.5:4b";
  return {
    provider: "ollama",
    modelName: model,
    async generateCandidate({egressJson, temperature, seed, timeoutMs}) {
      const {data, latencyMs} = await postJson({
        url: new URL("/api/chat", host).href,
        timeoutMs,
        body: {
          model,
          messages: [
            {role: "system", content: SYSTEM_PROMPT},
            {role: "user", content: egressJson},
          ],
          stream: false,
          think: false,
          format: "json",
          options: {temperature, seed},
        },
      });
      const body = data as OllamaResponse | null;
      const text = body?.message?.content;
      if (typeof text !== "string" || !text.trim()) throw new ProviderError("empty_response");
      const promptTokens = tokenCount(body?.prompt_eval_count);
      const outputTokens = tokenCount(body?.eval_count);
      return {
        rawResponseText: text,
        latencyMs,
        tokenUsage: promptTokens === null || outputTokens === null ? null : {promptTokens, outputTokens},
      };
    },
  };
}
