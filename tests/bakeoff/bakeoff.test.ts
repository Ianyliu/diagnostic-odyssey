import assert from "node:assert/strict";
import {createServer, type IncomingMessage, type ServerResponse} from "node:http";
import type {AddressInfo} from "node:net";
import {test, type TestContext} from "node:test";
import {runBakeoffEvaluation} from "./evaluator.ts";
import {createSyntheticFixture} from "./fixtures.ts";
import {MAX_RUNS, parseOptions} from "./options.ts";
import {createGeminiAdapter} from "./providers/gemini.ts";
import {createMockAdapter, MOCK_FAILURES} from "./providers/mock.ts";
import {createOllamaAdapter} from "./providers/ollama.ts";
import type {BakeoffConfig, ProviderAdapter} from "./types.ts";

const SENTINEL_KEY = "sentinel-secret-key-0123456789";
const SENTINEL_BODY = "sentinel-provider-error-body";
const CONFIG: BakeoffConfig = {numRuns: 1, temperature: 0.1, baseSeed: 42, timeoutMs: 2_000};
const fixture = createSyntheticFixture();

const evaluate = (adapter: ProviderAdapter, config: Partial<BakeoffConfig> = {}) =>
  runBakeoffEvaluation({
    adapter,
    input: fixture.input,
    authority: fixture.authority,
    config: {...CONFIG, ...config}
  });

type Handler = (request: IncomingMessage, body: string, response: ServerResponse) => void;

/** A provider on this machine, so no test leaves it. */
async function localServer(t: TestContext, handler: Handler): Promise<string> {
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", chunk => { body += chunk; });
    request.on("end", () => handler(request, body, response));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

/** Replace fetch for one test and record what the Gemini adapter would have sent. */
function stubFetch(t: TestContext, respond: () => Response | Promise<Response>) {
  const calls: {url: string; init: RequestInit}[] = [];
  t.mock.method(globalThis, "fetch", async (url: string | URL | Request, init: RequestInit = {}) => {
    calls.push({url: String(url), init});
    return respond();
  });
  return calls;
}

const geminiAnswer = (text: string, usage: object = {promptTokenCount: 100, candidatesTokenCount: 20}) =>
  Response.json({candidates: [{content: {parts: [{text}]}}], usageMetadata: usage});

test("a valid answer passes the schema and binding checks in every run", async () => {
  const summary = await evaluate(createMockAdapter(), {numRuns: 10});
  assert.equal(summary.totalRuns, 10);
  assert.equal(summary.completedRuns, 10);
  assert.equal(summary.schemaPassRate, 1);
  assert.equal(summary.bindingPassRate, 1);
  assert.deepEqual(summary.failureCategories, {});
});

test("every failure mode is rejected and filed under its own category", async t => {
  for (const behavior of MOCK_FAILURES) {
    await t.test(behavior, async () => {
      const summary = await evaluate(createMockAdapter({behavior}));
      const run = summary.runs[0]!;
      assert.equal(run.bindingValid, false);
      assert.equal(run.failureCategory, behavior);
      assert.ok(run.rejectionReason);
      assert.equal(run.candidate === null, !run.schemaValid, "a candidate is kept only after the schema check");
    });
  }
});

test("a schema failure is not misfiled because its content mentions a value", async () => {
  const adapter = createMockAdapter();
  const answer = {...fixture.expectedCandidate, finding_ids: "the value of json warnings"};
  const summary = await evaluate({
    ...adapter,
    generateCandidate: async args => ({...await adapter.generateCandidate(args), rawResponseText: JSON.stringify(answer)})
  });
  assert.equal(summary.runs[0]!.failureStage, "schema");
  assert.equal(summary.runs[0]!.failureCategory, "invalid_schema");
});

test("each run uses its own seed", async () => {
  const seeds: number[] = [];
  const adapter = createMockAdapter();
  const summary = await evaluate({
    ...adapter,
    generateCandidate: args => { seeds.push(args.seed); return adapter.generateCandidate(args); }
  }, {numRuns: 3});
  assert.deepEqual(seeds, [42, 43, 44]);
  assert.deepEqual(summary.runs.map(run => run.seed), seeds);
});

test("latency describes completed runs only", async () => {
  const latencies = [100, null, 300];
  let call = 0;
  const summary = await evaluate({
    provider: "mock",
    modelName: "mixed",
    generateCandidate: args => {
      const latencyMs = latencies[call++] ?? null;
      const adapter = latencyMs === null
        ? createMockAdapter({behavior: "provider_unavailable"})
        : createMockAdapter({latencyMs});
      return adapter.generateCandidate(args);
    }
  }, {numRuns: 3});
  assert.equal(summary.completedRuns, 2);
  assert.deepEqual(summary.latencyMs, {mean: 200, median: 200, min: 100, max: 300});
  assert.equal((await evaluate(createMockAdapter({behavior: "provider_unavailable"}))).latencyMs, null);
});

test("cost is unknown without prices, or when any run reports no usage", async t => {
  const prices = {inputUsdPerMillion: 1, outputUsdPerMillion: 10};
  assert.equal((await evaluate(createMockAdapter())).estimatedCostUsd, null);
  assert.equal(
    (await evaluate(createMockAdapter({behavior: "provider_unavailable"}), {prices})).estimatedCostUsd,
    null
  );
  const text = JSON.stringify(fixture.expectedCandidate);
  stubFetch(t, () => geminiAnswer(text, {promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 5}));
  const live = await evaluate(createGeminiAdapter({apiKey: SENTINEL_KEY, allowLiveCalls: true}), {prices});
  assert.equal(live.totalOutputTokens, 25, "thinking tokens are billed as output");
  assert.equal(live.estimatedCostUsd, (100 * 1 + 25 * 10) / 1_000_000);
});

test("Gemini sends the key in a header, never in the URL, and bounds the output", async t => {
  const calls = stubFetch(t, () => geminiAnswer(JSON.stringify(fixture.expectedCandidate)));
  const summary = await evaluate(createGeminiAdapter({apiKey: SENTINEL_KEY, allowLiveCalls: true}));
  assert.equal(summary.bindingPassCount, 1);
  assert.equal(calls.length, 1);
  const {url, init} = calls[0]!;
  assert.equal(new URL(url).search, "");
  assert.ok(!url.includes(SENTINEL_KEY));
  assert.equal(new Headers(init.headers).get("x-goog-api-key"), SENTINEL_KEY);
  assert.equal(JSON.parse(String(init.body)).generationConfig.maxOutputTokens, 1024);
  assert.ok(!JSON.stringify(summary).includes(SENTINEL_KEY));
});

test("provider failures never leak the key, the URL or the provider's error text", async t => {
  const failures: Record<string, () => Response> = {
    "http_error 429": () => new Response(`${SENTINEL_BODY} ${SENTINEL_KEY}`, {status: 429}),
    network_error: () => { throw new Error(`connect failed https://example.invalid/?key=${SENTINEL_KEY}`); },
    invalid_response: () => new Response(SENTINEL_BODY),
    empty_response: () => geminiAnswer("  ")
  };
  for (const [reason, respond] of Object.entries(failures)) {
    await t.test(reason, async st => {
      stubFetch(st, respond);
      const summary = await evaluate(createGeminiAdapter({apiKey: SENTINEL_KEY, allowLiveCalls: true}));
      assert.equal(summary.runs[0]!.failureCategory, "provider_unavailable");
      assert.equal(summary.runs[0]!.rejectionReason, reason);
      const stored = JSON.stringify(summary);
      for (const secret of [SENTINEL_KEY, SENTINEL_BODY, "https://"]) assert.ok(!stored.includes(secret), secret);
    });
  }
});

test("Gemini makes no request without both a key and the explicit opt-in", async t => {
  const calls = stubFetch(t, () => geminiAnswer("{}"));
  const noConsent = await evaluate(createGeminiAdapter({apiKey: SENTINEL_KEY, allowLiveCalls: false}));
  assert.equal(noConsent.runs[0]!.rejectionReason, "live_calls_not_allowed");
  const noKey = await evaluate(createGeminiAdapter({apiKey: undefined, allowLiveCalls: true}));
  assert.equal(noKey.runs[0]!.rejectionReason, "missing_api_key");
  assert.equal(calls.length, 0);
  assert.throws(
    () => createGeminiAdapter({apiKey: SENTINEL_KEY, allowLiveCalls: true, model: "gemini-1.5-flash"}),
    /Unsupported Gemini model/
  );
});

test("Ollama asks for one structured answer without streaming or thinking", async t => {
  let sent: Record<string, unknown> = {};
  const host = await localServer(t, (_request, body, response) => {
    sent = JSON.parse(body);
    response.end(JSON.stringify({
      message: {content: JSON.stringify(fixture.expectedCandidate)}, prompt_eval_count: 50, eval_count: 10
    }));
  });
  const summary = await evaluate(createOllamaAdapter({host}));
  assert.equal(summary.bindingPassCount, 1);
  assert.deepEqual(summary.runs[0]!.tokenUsage, {promptTokens: 50, outputTokens: 10});
  assert.equal(sent.stream, false);
  assert.equal(sent.think, false);
  assert.equal(sent.format, "json");
});

test("Ollama failures and unusable answers are reported, not thrown", async t => {
  const cases: [string, Handler][] = [
    ["empty_response", (_request, _body, response) => { response.end(JSON.stringify({message: {content: ""}})); }],
    ["invalid_response", (_request, _body, response) => { response.end("not json"); }],
    ["http_error 500", (_request, _body, response) => { response.writeHead(500).end(SENTINEL_BODY); }],
    ["timeout", () => { /* never answers */ }]
  ];
  for (const [reason, handler] of cases) {
    await t.test(reason, async st => {
      const summary = await evaluate(createOllamaAdapter({host: await localServer(st, handler)}), {timeoutMs: 300});
      assert.equal(summary.runs[0]!.failureStage, "provider");
      assert.equal(summary.runs[0]!.rejectionReason, reason);
    });
  }
});

test("Ollama refuses any host that is not this machine", () => {
  for (const host of ["http://10.0.0.5:11434", "https://ollama.example", "http://127.0.0.1.example:11434", "http://user:pw@127.0.0.1:11434"]) {
    assert.throws(() => createOllamaAdapter({host}), /must run on this machine/, host);
  }
  for (const host of ["http://localhost:11434", "http://[::1]:11434"]) {
    assert.doesNotThrow(() => createOllamaAdapter({host}), host);
  }
});

test("the command line refuses bad values instead of falling back to defaults", () => {
  assert.equal(parseOptions([]).provider, "mock");
  assert.equal(parseOptions([]).config.numRuns, MAX_RUNS);
  assert.equal(parseOptions(["--temperature", "0"]).config.temperature, 0);
  for (const argv of [
    ["--runs", "0"], ["--runs", String(MAX_RUNS + 1)], ["--runs", "abc"], ["--runs", "1.5"],
    ["--temperature", "hot"], ["--timeout-ms", "5"], ["--seed", "-1"],
    ["--provider", "openai"], ["--unknown"], ["extra"],
    ["--input-usd-per-million", "1"]
  ]) {
    assert.throws(() => parseOptions(argv), argv.join(" "));
  }
});

test("Gemini needs its opt-in flag on the command line", () => {
  assert.throws(() => parseOptions(["--provider", "gemini"]), /--allow-live-gemini/);
  assert.equal(parseOptions(["--provider", "gemini", "--allow-live-gemini"]).allowLiveGemini, true);
});
