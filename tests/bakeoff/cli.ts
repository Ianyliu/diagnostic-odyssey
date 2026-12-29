import {runBakeoffEvaluation} from "./evaluator.ts";
import {createSyntheticFixture} from "./fixtures.ts";
import {parseOptions, type BakeoffOptions} from "./options.ts";
import {createGeminiAdapter} from "./providers/gemini.ts";
import {createMockAdapter} from "./providers/mock.ts";
import {createOllamaAdapter} from "./providers/ollama.ts";
import type {BakeoffSummary, ProviderAdapter} from "./types.ts";

function createAdapter({provider, model, allowLiveGemini}: BakeoffOptions): ProviderAdapter {
  const chosen = model === undefined ? {} : {model};
  if (provider === "ollama") {
    const host = process.env.OLLAMA_HOST;
    return createOllamaAdapter({...chosen, ...(host ? {host} : {})});
  }
  if (provider === "gemini") {
    return createGeminiAdapter({...chosen, apiKey: process.env.GEMINI_API_KEY, allowLiveCalls: allowLiveGemini});
  }
  return createMockAdapter(chosen);
}

function describe(summary: BakeoffSummary): string {
  const rate = (count: number, share: number) => `${(share * 100).toFixed(1)}% (${count}/${summary.totalRuns})`;
  const latency = summary.latencyMs;
  const lines = [
    "Synthetic provider bakeoff",
    `  Provider / model    ${summary.provider} / ${summary.model}`,
    `  Runs completed      ${summary.completedRuns} of ${summary.totalRuns}`,
    `  Schema pass rate    ${rate(summary.schemaPassCount, summary.schemaPassRate)}`,
    `  Binding pass rate   ${rate(summary.bindingPassCount, summary.bindingPassRate)}`,
    latency
      ? `  Latency (ms)        mean ${latency.mean}, median ${latency.median}, range ${latency.min}-${latency.max}`
      : "  Latency (ms)        no run completed",
    `  Tokens in / out     ${summary.totalPromptTokens} / ${summary.totalOutputTokens}`,
    `  Estimated cost      ${summary.estimatedCostUsd === null ? "unknown" : `$${summary.estimatedCostUsd.toFixed(6)}`}`,
    ...Object.entries(summary.failureCategories).map(([category, count]) => `  Rejected            ${category}: ${count}`)
  ];
  if (summary.provider === "mock") {
    lines.push("  The mock provider replays fixed answers. Its pass rate says nothing about a real model.");
  }
  return lines.join("\n");
}

async function main() {
  const options = parseOptions(process.argv.slice(2));
  const fixture = createSyntheticFixture();
  const summary = await runBakeoffEvaluation({
    adapter: createAdapter(options),
    input: fixture.input,
    authority: fixture.authority,
    config: options.config
  });
  console.log(options.json ? JSON.stringify(summary, null, 2) : describe(summary));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Bakeoff failed.");
  process.exitCode = 1;
});
