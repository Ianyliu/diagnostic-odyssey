import {parseArgs} from "node:util";
import type {BakeoffConfig, ProviderKind} from "./types.ts";

/** Keeps an accidental command from making many paid calls. */
export const MAX_RUNS = 10;
const PROVIDERS: readonly ProviderKind[] = ["mock", "ollama", "gemini"];
/** A local model may need a minute or more to load before its first answer. */
const DEFAULT_TIMEOUT_MS: Readonly<Record<ProviderKind, number>> = {mock: 1_000, ollama: 180_000, gemini: 30_000};

export type BakeoffOptions = {
  provider: ProviderKind;
  model: string | undefined;
  allowLiveGemini: boolean;
  json: boolean;
  config: BakeoffConfig;
};

function numberOption(name: string, raw: string, min: number, max: number, integer = true): number {
  const value = Number(raw);
  if (!raw.trim() || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    throw new Error(`--${name} must be ${integer ? "a whole number" : "a number"} from ${min} to ${max}.`);
  }
  return value;
}

/** Parse the command line. An unknown flag or an out-of-range value is an error, never a silent default. */
export function parseOptions(argv: string[]): BakeoffOptions {
  const {values} = parseArgs({
    args: argv,
    allowPositionals: false,
    options: {
      provider: {type: "string", default: "mock"},
      model: {type: "string"},
      runs: {type: "string", default: String(MAX_RUNS)},
      temperature: {type: "string", default: "0.1"},
      seed: {type: "string", default: "42"},
      "timeout-ms": {type: "string"},
      "input-usd-per-million": {type: "string"},
      "output-usd-per-million": {type: "string"},
      "allow-live-gemini": {type: "boolean", default: false},
      json: {type: "boolean", default: false},
    },
  });
  const provider = PROVIDERS.find(kind => kind === values.provider);
  if (!provider) throw new Error(`--provider must be one of: ${PROVIDERS.join(", ")}.`);
  if (provider === "gemini" && !values["allow-live-gemini"]) {
    throw new Error("Gemini calls can cost money. Add --allow-live-gemini to confirm that you want to make them.");
  }
  const inputPrice = values["input-usd-per-million"];
  const outputPrice = values["output-usd-per-million"];
  if ((inputPrice === undefined) !== (outputPrice === undefined)) {
    throw new Error("Give both --input-usd-per-million and --output-usd-per-million, or neither.");
  }
  return {
    provider,
    model: values.model,
    allowLiveGemini: values["allow-live-gemini"],
    json: values.json,
    config: {
      numRuns: numberOption("runs", values.runs, 1, MAX_RUNS),
      temperature: numberOption("temperature", values.temperature, 0, 2, false),
      baseSeed: numberOption("seed", values.seed, 0, 2_147_483_000),
      timeoutMs: values["timeout-ms"] === undefined
        ? DEFAULT_TIMEOUT_MS[provider]
        : numberOption("timeout-ms", values["timeout-ms"], 1_000, 600_000),
      ...(inputPrice !== undefined && outputPrice !== undefined
        ? {
            prices: {
              inputUsdPerMillion: numberOption("input-usd-per-million", inputPrice, 0, 1_000, false),
              outputUsdPerMillion: numberOption("output-usd-per-million", outputPrice, 0, 1_000, false),
            },
          }
        : {}),
    },
  };
}
