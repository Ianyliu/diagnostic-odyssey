#!/usr/bin/env node
/**
 * Read-only served-byte parity check (issue #104). It compares a local production build of a known
 * commit with the bytes a deployment actually serves, and reports four identities separately:
 *
 *   commit   the build's embedded source revision versus the expected commit and the checkout's HEAD,
 *            which must be readable and free of uncommitted changes
 *   build    the SHA-256 of every file in the local build directory (recorded, not judged)
 *   artifact the reviewed-artifact inventory and active manifest of the checkout, via the existing verifiers
 *   served   every local build file fetched from the deployment by plain GET and compared byte for byte
 *
 * Verdicts are PASS, FAILED or UNKNOWN. Missing, unreachable, protected or unverifiable evidence is
 * UNKNOWN, never PASS; contradicting evidence is FAILED. The overall verdict is PASS only when commit,
 * artifact and served identity all PASS. Build identity is evidence for a later comparison, so it is
 * RECORDED rather than judged.
 *
 * Guarantees: GET requests only, no credentials, cookies or custom auth headers, no redirects followed
 * to another origin, no writes except the optional --out receipt. It does not build, deploy or change
 * any setting. A PASS means "these bytes were served at the time of the check", not release approval.
 *
 *   npm run build
 *   node scripts/verify/served-parity.mjs --build-dir apps/web/dist --base-url https://example.vercel.app \
 *     --expected-commit <40-hex> [--checkout <dir>] [--out receipt.json] [--timeout-ms 15000]
 *
 * --checkout is the clean Git checkout of the expected commit that the build was made from (default: the
 * checkout containing this script). It supplies HEAD, the uncommitted-change check and the reviewed artifacts,
 * so a deployment of a commit older than this tool is checked without copying the tool into its checkout.
 *
 * Exit codes: 0 overall PASS, 1 overall FAILED, 2 overall UNKNOWN or bad arguments.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { verifyReviewedArtifacts } from "./reviewed-artifacts.mjs";
import { verifyActiveReviewedArtifacts } from "./active-reviewed-artifacts.mjs";

export const RECEIPT_SCHEMA = "do.served-parity.v1";
const HEX40 = /^[0-9a-f]{40}$/;
/**
 * Matches the build-provenance object Vite injects. After minification keys may be unquoted and the
 * Vite 8 minifier writes string values as template literals: {sourceSha:`<sha>`,sourceCommitDate:…}.
 */
const EMBEDDED_PROVENANCE = /\{["'`]?sourceSha["'`]?\s*:\s*(?:["'`]([0-9a-f]{40})["'`]|null)\s*,\s*["'`]?sourceCommitDate["'`]?\s*:/g;

const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

/** Every regular file under `dir`, as POSIX-style relative paths, sorted. */
export function listBuildFiles(dir) {
  const out = [];
  const walk = current => {
    for (const name of readdirSync(current).sort()) {
      const path = join(current, name);
      const stat = statSync(path);
      if (stat.isDirectory()) walk(path);
      else if (stat.isFile()) out.push(relative(dir, path).split(sep).join("/"));
    }
  };
  walk(dir);
  return out.sort();
}

/** Build identity: a SHA-256 per file and one digest over the sorted "path sha" lines. */
export function buildManifest(dir) {
  const files = listBuildFiles(dir).map(path => ({ path, sha256: sha256(readFileSync(join(dir, path))), bytes: statSync(join(dir, path)).size }));
  const aggregate = sha256(files.map(file => `${file.path} ${file.sha256}\n`).join(""));
  return { files, aggregateSha256: aggregate };
}

/** The distinct source revisions embedded in the build's JavaScript. */
export function embeddedSourceShas(dir, files) {
  const found = new Set();
  for (const { path } of files) {
    if (!path.endsWith(".js")) continue;
    const text = readFileSync(join(dir, path), "utf8");
    for (const match of text.matchAll(EMBEDDED_PROVENANCE)) found.add(match[1] ?? null);
  }
  return [...found];
}

/**
 * Commit identity. PASS needs a single embedded revision equal to the expected commit and to the readable
 * HEAD of a checkout with no uncommitted changes: only then is the local build tied to that commit's source.
 * A dirty or unreadable checkout cannot establish it (the build may contain uncommitted edits, or carry a
 * revision supplied through VITE_SOURCE_SHA), so it is UNKNOWN, never PASS. `dirty` lists the uncommitted
 * paths, or is null when they could not be read.
 */
export function judgeCommit({ expected, embedded, checkoutHead, dirty }) {
  const evidence = { expected: expected ?? null, embedded, checkoutHead: checkoutHead ?? null, uncommitted: dirty === undefined ? null : dirty };
  if (embedded.length !== 1 || embedded[0] === null) {
    return { verdict: "UNKNOWN", reason: embedded.length === 0 ? "no embedded source revision in the build" : "the build embeds no single source revision", ...evidence };
  }
  const [sha] = embedded;
  if (checkoutHead && checkoutHead !== sha) return { verdict: "FAILED", reason: "the build was not made from the checked-out commit", ...evidence };
  if (!expected) return { verdict: "UNKNOWN", reason: "no --expected-commit was given", ...evidence };
  if (expected !== sha) return { verdict: "FAILED", reason: "the build embeds a different commit than expected", ...evidence };
  if (!checkoutHead) return { verdict: "UNKNOWN", reason: "the checkout's HEAD could not be read, so the build cannot be tied to the checked-out source", ...evidence };
  if (!Array.isArray(dirty)) return { verdict: "UNKNOWN", reason: "could not establish that the checkout has no uncommitted changes", ...evidence };
  if (dirty.length > 0) return { verdict: "UNKNOWN", reason: `the checkout has ${dirty.length} uncommitted path(s), so the build may not be the commit's source`, ...evidence, uncommitted: dirty.slice(0, 20) };
  return { verdict: "PASS", reason: "the build embeds the expected commit, which is the clean checked-out HEAD", ...evidence };
}

export function judgeArtifacts(root) {
  try {
    const inventory = JSON.parse(readFileSync(join(root, "scripts/verify/reviewed-artifacts.inventory.json"), "utf8"));
    const reviewed = verifyReviewedArtifacts({ reviewedRoot: join(root, "artifacts/reviewed"), inventory });
    const active = verifyActiveReviewedArtifacts({ root, inventory });
    const failures = [...reviewed.failures, ...active.failures];
    return {
      verdict: failures.length === 0 ? "PASS" : "FAILED",
      reason: failures.length === 0
        ? "the checkout's reviewed artifacts match the inventory and the active manifest"
        : "the checkout's reviewed artifacts do not verify",
      checkedFiles: reviewed.checkedFiles,
      activeFamilies: active.families,
      failures
    };
  } catch (error) {
    return { verdict: "UNKNOWN", reason: `artifact verification could not run: ${String(error?.message ?? error)}`, failures: [] };
  }
}

/** GET one path; never sends credentials and never follows a redirect to another origin. */
async function fetchServed(baseUrl, path, timeoutMs) {
  const url = new URL(path, baseUrl);
  try {
    const response = await fetch(url, { method: "GET", redirect: "manual", credentials: "omit", signal: AbortSignal.timeout(timeoutMs) });
    if (response.status >= 300 && response.status < 400) {
      return { status: "UNKNOWN", http: response.status, reason: `redirect to ${response.headers.get("location") ?? "?"} not followed` };
    }
    if (response.status === 401 || response.status === 403) return { status: "UNKNOWN", http: response.status, reason: "protected (authorization required)" };
    if (response.status !== 200) return { status: "UNKNOWN", http: response.status, reason: "not served" };
    const bytes = Buffer.from(await response.arrayBuffer());
    return { status: "FETCHED", http: 200, sha256: sha256(bytes), bytes: bytes.length, contentType: response.headers.get("content-type") };
  } catch (error) {
    return { status: "UNKNOWN", http: null, reason: `unreachable: ${String(error?.cause?.code ?? error?.name ?? error)}` };
  }
}

export async function judgeServed({ baseUrl, files, timeoutMs = 15000 }) {
  if (!baseUrl) return { verdict: "UNKNOWN", reason: "no --base-url was given", files: [] };
  const results = [];
  for (const file of files) {
    // index.html is what the site root serves; ask for it by the root path as a browser would.
    const path = file.path === "index.html" ? "/" : `/${file.path}`;
    const served = await fetchServed(baseUrl, path, timeoutMs);
    const comparison = served.status !== "FETCHED" ? served.status : served.sha256 === file.sha256 ? "MATCH" : "MISMATCH";
    results.push({ path: file.path, requested: path, local: file.sha256, ...served, comparison });
  }
  const counts = Object.fromEntries(["MATCH", "MISMATCH", "UNKNOWN"].map(key => [key, results.filter(row => row.comparison === key).length]));
  const verdict = counts.MISMATCH > 0 ? "FAILED" : counts.UNKNOWN > 0 || results.length === 0 ? "UNKNOWN" : "PASS";
  const reason = verdict === "PASS"
    ? `all ${results.length} build files are served byte-identical`
    : verdict === "FAILED"
      ? `${counts.MISMATCH} of ${results.length} served files differ from the local build`
      : `${counts.UNKNOWN} of ${results.length} files could not be compared`;
  return { verdict, reason, counts, files: results };
}

export function overallVerdict(identities) {
  const judged = [identities.commit.verdict, identities.artifact.verdict, identities.served.verdict];
  if (judged.includes("FAILED")) return "FAILED";
  return judged.every(verdict => verdict === "PASS") ? "PASS" : "UNKNOWN";
}

function checkoutHead(root) {
  try {
    const head = execFileSync("git", ["rev-parse", "--verify", "HEAD"], { cwd: root, timeout: 2000, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return HEX40.test(head) ? head : null;
  } catch { return null; }
}

/**
 * Paths in `git status --porcelain -z` output (tracked changes and untracked, non-ignored files), except
 * `ignore` (the receipt this run writes). A rename or copy entry is followed by its source path.
 */
export function uncommittedPaths(statusZ, ignore = []) {
  const tokens = statusZ.split("\0").filter(Boolean);
  const paths = [];
  for (let index = 0; index < tokens.length; index++) {
    const entry = tokens[index];
    paths.push(entry.slice(3));
    if (/[RC]/.test(entry.slice(0, 2))) index++;
  }
  return paths.filter(path => !ignore.includes(path));
}

/** Uncommitted paths of the checkout at `root`, or null when Git cannot report them. */
function checkoutUncommitted(root, ignore) {
  try {
    const status = execFileSync("git", ["status", "--porcelain", "-z"], { cwd: root, timeout: 10000, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 16 * 1024 * 1024 });
    return uncommittedPaths(status, ignore);
  } catch { return null; }
}

/**
 * The source and toolchain facts issue #104 asks a provenance record to carry, recorded and never judged:
 * the checkout's tree, the lockfile digest (what `npm ci` installs), the Node version the repository pins
 * and the Node version this check ran on. They describe the checkout and this run, not how the build
 * directory was produced; build flags are covered by served-byte identity instead (a build with other
 * flags would not match the served bytes).
 */
export function recordProvenance(root) {
  if (!root) return { tree: null, lockfileSha256: null, pinnedNode: null, checkNode: process.version };
  let tree = null;
  try {
    const value = execFileSync("git", ["rev-parse", "--verify", "HEAD^{tree}"], { cwd: root, timeout: 2000, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    tree = HEX40.test(value) ? value : null;
  } catch { tree = null; }
  const file = name => existsSync(join(root, name)) ? readFileSync(join(root, name)) : null;
  const lock = file("package-lock.json");
  const nvmrc = file(".nvmrc");
  return { tree, lockfileSha256: lock ? sha256(lock) : null, pinnedNode: nvmrc ? nvmrc.toString("utf8").trim() : null, checkNode: process.version };
}

/**
 * @param {{buildDir: string, baseUrl?: string, expectedCommit?: string, root?: string, timeoutMs?: number,
 *   head?: string | null, dirty?: string[] | null, outPath?: string, now?: Date}} options  `head` and `dirty`
 *   override the checkout's HEAD and uncommitted-path lookups (tests); null means "could not be read".
 */
export async function runServedParity({ buildDir, baseUrl, expectedCommit, root, timeoutMs, head, dirty, outPath, now = new Date() }) {
  const manifest = buildManifest(buildDir);
  const resolvedHead = head !== undefined ? head : root ? checkoutHead(root) : null;
  const ignore = root && outPath ? [relative(root, resolve(outPath)).split(sep).join("/")] : [];
  const resolvedDirty = dirty !== undefined ? dirty : root ? checkoutUncommitted(root, ignore) : null;
  const commit = judgeCommit({ expected: expectedCommit, embedded: embeddedSourceShas(buildDir, manifest.files), checkoutHead: resolvedHead, dirty: resolvedDirty });
  const artifact = root ? judgeArtifacts(root) : { verdict: "UNKNOWN", reason: "no repository checkout to verify", failures: [] };
  const served = await judgeServed({ baseUrl, files: manifest.files, timeoutMs });
  const identities = {
    commit,
    build: { verdict: "RECORDED", reason: "local build manifest for comparison; a build is not judged on its own", fileCount: manifest.files.length, aggregateSha256: manifest.aggregateSha256 },
    artifact,
    served
  };
  return {
    schema: RECEIPT_SCHEMA,
    checkedAt: now.toISOString(),
    baseUrl: baseUrl ?? null,
    overall: overallVerdict(identities),
    statement: "Read-only observation of what was served at checkedAt. Not a release approval, security assessment or rollback certification.",
    identities,
    provenance: recordProvenance(root),
    buildFiles: manifest.files
  };
}

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index];
    const value = argv[index + 1];
    if (!key?.startsWith("--") || value === undefined) throw new Error(`unexpected argument ${key ?? ""}`);
    args[key.slice(2)] = value;
  }
  if (!args["build-dir"]) throw new Error("--build-dir is required");
  if (args["expected-commit"] && !HEX40.test(args["expected-commit"])) throw new Error("--expected-commit must be 40 lowercase hex characters");
  if (args["base-url"]) {
    const url = new URL(args["base-url"]);
    if (url.protocol !== "https:" && !["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error("--base-url must be https (or a loopback URL)");
    if (url.username || url.password) throw new Error("--base-url must not carry credentials");
  }
  return args;
}

async function main() {
  let args;
  try { args = parseArgs(process.argv.slice(2)); } catch (error) { console.error(`served-parity: ${error.message}`); process.exit(2); }
  const buildDir = resolve(args["build-dir"]);
  if (!existsSync(buildDir) || !statSync(buildDir).isDirectory()) { console.error(`served-parity: build directory missing: ${buildDir}`); process.exit(2); }
  const root = args.checkout ? resolve(args.checkout) : resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  if (!existsSync(root) || !statSync(root).isDirectory()) { console.error(`served-parity: checkout missing: ${root}`); process.exit(2); }
  const receipt = await runServedParity({
    buildDir, baseUrl: args["base-url"], expectedCommit: args["expected-commit"], root, timeoutMs: Number(args["timeout-ms"] ?? 15000),
    outPath: args.out
  });
  if (args.out) writeFileSync(args.out, JSON.stringify(receipt, null, 2) + "\n");
  for (const [name, identity] of Object.entries(receipt.identities)) console.log(`${name.padEnd(8)} ${identity.verdict.padEnd(8)} ${identity.reason}`);
  for (const row of receipt.identities.served.files.filter(file => file.comparison !== "MATCH")) {
    console.log(`  ${row.comparison.padEnd(8)} ${row.requested} ${row.http ?? ""} ${row.reason ?? ""}`.trimEnd());
  }
  const { tree, lockfileSha256, pinnedNode, checkNode } = receipt.provenance;
  console.log(`recorded tree ${tree ?? "unreadable"} · lockfile sha256 ${lockfileSha256 ?? "missing"} · node pinned ${pinnedNode ?? "?"}, this run ${checkNode}`);
  console.log(`overall  ${receipt.overall}`);
  process.exit(receipt.overall === "PASS" ? 0 : receipt.overall === "FAILED" ? 1 : 2);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
