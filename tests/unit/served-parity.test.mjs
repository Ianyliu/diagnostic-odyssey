import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildManifest, embeddedSourceShas, runServedParity } from "../../scripts/verify/served-parity.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../..");
const script = join(repoRoot, "scripts/verify/served-parity.mjs");
const SHA = "1".repeat(40);
const OTHER = "2".repeat(40);

/** A synthetic production build whose JavaScript embeds `sha` the way the Vite define does after minification. */
function syntheticBuild(sha = SHA) {
  const dir = mkdtempSync(join(tmpdir(), "served-parity-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<!doctype html><script type=module src=/assets/index-abc.js></script>");
  const provenance = sha === null ? "{sourceSha:null,sourceCommitDate:null,buildDate:null}" : `{sourceSha:"${sha}",sourceCommitDate:"2026-12-11",buildDate:null}`;
  writeFileSync(join(dir, "assets/index-abc.js"), `const p=${provenance};console.log(p);`);
  writeFileSync(join(dir, "assets/style-def.css"), "body{color:#111}");
  return dir;
}

/** Serve a build directory's files; `override(path)` may replace any response. Records every request. */
async function serve(dir, override = () => null) {
  const requests = [];
  const server = createServer((request, response) => {
    requests.push({ method: request.method, url: request.url, authorization: request.headers.authorization, cookie: request.headers.cookie });
    const replaced = override(request.url);
    if (replaced) { response.writeHead(replaced.status, replaced.headers ?? {}); response.end(replaced.body ?? ""); return; }
    const path = request.url === "/" ? "index.html" : request.url.slice(1);
    try {
      const bytes = readFileSync(join(dir, path));
      response.writeHead(200); response.end(bytes);
    } catch { response.writeHead(404); response.end("not found"); }
  });
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}`, requests, close: () => new Promise(done => server.close(done)) };
}

async function check(options) {
  return runServedParity({ root: repoRoot, head: null, timeoutMs: 3000, ...options });
}

test("byte-identical served files, the expected commit and verified artifacts give PASS", async () => {
  const dir = syntheticBuild();
  const site = await serve(dir);
  try {
    const receipt = await check({ buildDir: dir, baseUrl: site.url, expectedCommit: SHA });
    assert.equal(receipt.identities.commit.verdict, "PASS");
    assert.equal(receipt.identities.artifact.verdict, "PASS");
    assert.equal(receipt.identities.served.verdict, "PASS");
    assert.equal(receipt.identities.build.verdict, "RECORDED");
    assert.equal(receipt.identities.build.aggregateSha256, buildManifest(dir).aggregateSha256);
    assert.equal(receipt.overall, "PASS");
    // Read-only: plain GETs of the root and each file, with no credentials of any kind.
    assert.deepEqual(site.requests.map(request => request.url).sort(), ["/", "/assets/index-abc.js", "/assets/style-def.css"]);
    assert.ok(site.requests.every(request => request.method === "GET" && !request.authorization && !request.cookie));
  } finally { await site.close(); rmSync(dir, { recursive: true, force: true }); }
});

test("a tampered served asset is FAILED, never silently passed", async () => {
  const dir = syntheticBuild();
  const site = await serve(dir, url => url === "/assets/style-def.css" ? { status: 200, body: "body{color:red}" } : null);
  try {
    const receipt = await check({ buildDir: dir, baseUrl: site.url, expectedCommit: SHA });
    assert.equal(receipt.identities.served.verdict, "FAILED");
    assert.deepEqual(receipt.identities.served.counts, { MATCH: 2, MISMATCH: 1, UNKNOWN: 0 });
    assert.equal(receipt.overall, "FAILED");
  } finally { await site.close(); rmSync(dir, { recursive: true, force: true }); }
});

test("missing, protected, redirected or unreachable files are UNKNOWN, not PASS", async () => {
  const dir = syntheticBuild();
  const cases = [
    ["missing asset", url => url === "/assets/style-def.css" ? { status: 404 } : null, /not served/],
    ["deployment protection", () => ({ status: 401 }), /protected/],
    ["cross-origin redirect", url => url === "/" ? { status: 302, headers: { location: "https://login.example.com/" } } : null, /redirect to https:\/\/login\.example\.com\/ not followed/]
  ];
  for (const [name, override, reason] of cases) {
    const site = await serve(dir, override);
    try {
      const receipt = await check({ buildDir: dir, baseUrl: site.url, expectedCommit: SHA });
      assert.equal(receipt.identities.served.verdict, "UNKNOWN", name);
      assert.equal(receipt.overall, "UNKNOWN", name);
      assert.ok(receipt.identities.served.files.some(file => reason.test(file.reason ?? "")), name);
      assert.ok(site.requests.every(request => !/login\.example/.test(request.url)), `${name}: no request leaves the origin`);
    } finally { await site.close(); }
  }
  const closed = await serve(dir);
  const url = closed.url;
  await closed.close();
  const unreachable = await check({ buildDir: dir, baseUrl: url, expectedCommit: SHA });
  assert.equal(unreachable.identities.served.verdict, "UNKNOWN");
  assert.match(unreachable.identities.served.files[0].reason, /^unreachable/);
  const noUrl = await check({ buildDir: dir, expectedCommit: SHA });
  assert.equal(noUrl.identities.served.verdict, "UNKNOWN");
  rmSync(dir, { recursive: true, force: true });
});

test("commit identity is judged separately: wrong, absent or unverifiable revisions never PASS", async () => {
  const dir = syntheticBuild();
  const site = await serve(dir);
  try {
    const wrong = await check({ buildDir: dir, baseUrl: site.url, expectedCommit: OTHER });
    assert.equal(wrong.identities.commit.verdict, "FAILED");
    assert.equal(wrong.identities.served.verdict, "PASS", "served bytes can match while the commit is wrong");
    assert.equal(wrong.overall, "FAILED");
    const notGiven = await check({ buildDir: dir, baseUrl: site.url });
    assert.equal(notGiven.identities.commit.verdict, "UNKNOWN");
    assert.equal(notGiven.overall, "UNKNOWN");
    const otherCheckout = await check({ buildDir: dir, baseUrl: site.url, expectedCommit: SHA, head: OTHER });
    assert.equal(otherCheckout.identities.commit.verdict, "FAILED");
    assert.match(otherCheckout.identities.commit.reason, /not made from the checked-out commit/);
  } finally { await site.close(); rmSync(dir, { recursive: true, force: true }); }
  // The production minifier (Vite 8) writes the values as template literals.
  const minified = syntheticBuild();
  writeFileSync(join(minified, "assets/index-abc.js"), `y=Vr({sourceSha:\`${SHA}\`,sourceCommitDate:\`2026-12-11\`,buildDate:null})`);
  assert.deepEqual(embeddedSourceShas(minified, buildManifest(minified).files), [SHA]);
  rmSync(minified, { recursive: true, force: true });
  const anonymous = syntheticBuild(null);
  assert.deepEqual(embeddedSourceShas(anonymous, buildManifest(anonymous).files), [null]);
  const receipt = await check({ buildDir: anonymous, expectedCommit: SHA });
  assert.equal(receipt.identities.commit.verdict, "UNKNOWN");
  rmSync(anonymous, { recursive: true, force: true });
});

test("artifact identity reuses the repository verifiers and is UNKNOWN without a checkout", async () => {
  const dir = syntheticBuild();
  try {
    const noCheckout = await runServedParity({ buildDir: dir, expectedCommit: SHA, head: null });
    assert.equal(noCheckout.identities.artifact.verdict, "UNKNOWN");
    const missingRoot = await runServedParity({ buildDir: dir, expectedCommit: SHA, head: null, root: join(dir, "nowhere") });
    assert.notEqual(missingRoot.identities.artifact.verdict, "PASS");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the command line refuses plain-http remote URLs, embedded credentials and malformed commits", () => {
  const dir = syntheticBuild();
  const run = args => {
    try { execFileSync(process.execPath, [script, "--build-dir", dir, ...args], { stdio: "pipe" }); return 0; }
    catch (error) { return { status: error.status, stderr: String(error.stderr) }; }
  };
  assert.deepEqual(run(["--base-url", "http://example.com"]).status, 2);
  assert.match(run(["--base-url", "https://user:secret@example.com"]).stderr, /must not carry credentials/);
  assert.match(run(["--expected-commit", "abc"]).stderr, /40 lowercase hex/);
  // Without a URL nothing is served-verified, so the command never exits 0 (PASS).
  assert.notEqual(run(["--expected-commit", SHA]), 0);
  rmSync(dir, { recursive: true, force: true });
});
