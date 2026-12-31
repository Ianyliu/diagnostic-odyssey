# Synthetic provider bakeoff (issue #133)

A test-only command that asks a model for a planning-guidance candidate several times and checks every answer with the
real contract functions in `packages/planning-guidance`. It compares a local Ollama model with the Gemini API before any
decision about using either.

It never runs in the application and is not part of the build. It sends only the synthetic fixture in `fixtures.ts`,
whose "admitted" references and hints are invented for the test: they say nothing about what is admitted in production,
where both lists are empty.

## Run it

```bash
npm run bakeoff                                   # mock provider, offline
npm run bakeoff -- --provider ollama              # local model, needs `ollama pull qwen3.5:4b` first
GEMINI_API_KEY=... npm run bakeoff -- --provider gemini --allow-live-gemini
```

| Option | Default | Notes |
| --- | --- | --- |
| `--provider` | `mock` | `mock`, `ollama` or `gemini` |
| `--model` | `qwen3.5:4b` / `gemini-3.5-flash-lite` | Gemini accepts only the models the Preview endpoint allows |
| `--runs` | `10` | 1 to 10 |
| `--temperature` | `0.1` | 0 to 2 |
| `--seed` | `42` | Seed of the first run; each later run adds one |
| `--timeout-ms` | 180000 (Ollama), 30000 (Gemini) | Per run, including a cold model load |
| `--input-usd-per-million`, `--output-usd-per-million` | none | Take both from the provider's current price list |
| `--json` | off | Prints the full record instead of the summary |

`OLLAMA_HOST` may change the port but must stay on this machine.

## Reading the result

- **Schema pass rate**: the answer was a well-formed `ModelCandidateV1`.
- **Binding pass rate**: every ID in it also exists and is admitted in the snapshot. This is the number that matters.
- **Latency** covers completed runs only.
- **Estimated cost** is `unknown` unless you give both prices and every run reported its token use. The harness ships no
  prices, because they go out of date.
- The mock provider replays fixed answers. Its 100% pass rate tests the harness, not a model.

## Safety

- The Gemini key is read from the environment and sent only in the `x-goog-api-key` header.
- Provider failures are recorded as a code and an HTTP status. URLs, headers, prompts, response bodies and rejected
  answers are never printed or stored.
- Gemini calls need both the key and `--allow-live-gemini`. Ten runs of at most 1,024 output tokens is the most one
  command can request.

## Status

No live comparison has been recorded yet. Issue #133 closed automatically when linked PR #134 merged through #196; the harness and offline tests are implemented, but neither provider was qualified by a live comparison. Reopen the issue only if the owner elects to run it. It needs a machine running Ollama and, for Gemini, a key whose billing terms the owner has checked.
