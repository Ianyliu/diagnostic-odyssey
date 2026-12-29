#!/usr/bin/env node
/**
 * The active reviewed-artifact manifest (artifacts/active-reviewed-artifacts.json) names,
 * per runtime family, the one immutable reviewed artifact the product reads.
 *
 * Tests, tools and CI read the manifest through this module. Runtime loaders cannot:
 * Vite and Node both need a literal import specifier to bundle or load JSON, and the
 * Vercel function in apps/web/api must stay self-contained (docs/adr/0003). Those
 * places keep their literal ids, and this verifier fails closed unless every one of
 * them agrees with the manifest. It runs inside `npm run verify:artifacts` and as a
 * Vite build gate, after the authoritative inventory/hash checks, which it does not
 * replace or relax.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const ACTIVE_MANIFEST_PATH = "artifacts/active-reviewed-artifacts.json";
export const ACTIVE_MANIFEST_SCHEMA = "do.active-reviewed-artifacts.v1";
const INVENTORY_PATH = "scripts/verify/reviewed-artifacts.inventory.json";
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** Every family the product reads, with the file whose declared version must equal the directory. */
export const ACTIVE_FAMILIES = Object.freeze({
  national_meps: { primaryFile: "bundle.json", declaredVersion: json => json?.manifest?.artifact_version },
  wv_local_context: { primaryFile: "local-context.json", declaredVersion: json => json?.manifest?.artifact_version },
  linked_condition: { primaryFile: "review-manifest.json", declaredVersion: json => json?.artifact_version }
});

/**
 * Source files that select a reviewed artifact without reading the manifest.
 * - importFamily: every `artifacts/reviewed/<dir>/` in the file must be that family's active dir.
 * - literals: a pattern whose single capture must equal that family's active dir.
 * - includes: the file must name that family's active dir somewhere (an explicit allow-list).
 * - embedded: a JSON string literal that must equal the active file's exact bytes,
 *   and a digest literal that must equal its SHA-256.
 * Any other file under apps/web/src or packages/{name}/src that mentions artifacts/reviewed/
 * is an unregistered selection and fails verification.
 */
export const SELECTION_SITES = Object.freeze([
  { file: "apps/web/src/data/reviewedArtifact.ts", importFamily: "national_meps" },
  { file: "apps/web/src/data/evidenceFreshness.ts", importFamily: "national_meps" },
  { file: "apps/web/src/data/reviewedLocalContext.ts", importFamily: "wv_local_context" },
  {
    file: "apps/web/src/data/reviewedLinkedConditionArtifact.ts",
    importFamily: "linked_condition",
    literals: [{ family: "linked_condition", pattern: /ACTIVE_REVIEWED_LINKED_CONDITION_ARTIFACT_VERSION\s*=\s*"([^"]+)"/ }]
  },
  {
    // The WV local-context release declares a different national release; compatibility with
    // the active one is a reviewed decision, so it must be listed explicitly, never inferred.
    file: "apps/web/src/data/reviewedLocalContextValidation.ts",
    includes: ["national_meps"]
  },
  {
    // The contract binds the linked-condition product policy to one reviewed package.
    file: "packages/contracts/src/reviewed-linked-condition.ts",
    literals: [{ family: "linked_condition", pattern: /reviewedLinkedConditionArtifactVersion\s*=\s*"([^"]+)"/ }]
  },
  {
    // New local-context candidates are bound to the national release they extend.
    file: "analysis/local_context/pipeline.py",
    literals: [{ family: "national_meps", pattern: /^NATIONAL_ARTIFACT_VERSION = "([^"]+)"$/m }]
  },
  {
    file: "apps/web/api/ai-guidance.ts",
    literals: [
      { family: "national_meps", pattern: /const requiredNational = "([^"]+)";/ },
      { family: "wv_local_context", pattern: /const requiredLocal = "([^"]+)";/ }
    ],
    embedded: [
      { family: "national_meps", bytes: "nationalBytes", digest: "nationalSha" },
      { family: "wv_local_context", bytes: "localBytes", digest: "localSha" }
    ]
  }
]);

const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

export function defaultRepositoryRoot() {
  return resolve(dirname(fileURLToPath(import.meta.url)), "../..");
}

/**
 * Parse and validate the manifest. Throws on a missing file, a wrong schema version,
 * a missing or unknown family, or a value that is not a plain directory name.
 * @returns {Readonly<Record<keyof typeof ACTIVE_FAMILIES, string>>}
 */
export function readActiveReviewedArtifacts(root = defaultRepositoryRoot()) {
  const manifestPath = join(root, ACTIVE_MANIFEST_PATH);
  if (!existsSync(manifestPath)) throw new Error(`active reviewed-artifact manifest missing: ${ACTIVE_MANIFEST_PATH}`);
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (error) {
    throw new Error(`active reviewed-artifact manifest is not valid JSON: ${error.message}`, { cause: error });
  }
  return validateActiveManifest(parsed);
}

export function validateActiveManifest(parsed) {
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("active reviewed-artifact manifest must be a JSON object");
  }
  const allowedTopLevel = new Set(["$comment", "schema_version", "families"]);
  for (const key of Object.keys(parsed)) {
    if (!allowedTopLevel.has(key)) throw new Error(`active reviewed-artifact manifest has unknown field: ${key}`);
  }
  if (parsed.schema_version !== ACTIVE_MANIFEST_SCHEMA) {
    throw new Error(`active reviewed-artifact manifest schema_version must be ${ACTIVE_MANIFEST_SCHEMA}`);
  }
  const families = parsed.families;
  if (families === null || typeof families !== "object" || Array.isArray(families)) {
    throw new Error("active reviewed-artifact manifest must have a families object");
  }
  for (const key of Object.keys(families)) {
    if (!Object.hasOwn(ACTIVE_FAMILIES, key)) throw new Error(`active reviewed-artifact manifest names an unknown family: ${key}`);
  }
  for (const family of Object.keys(ACTIVE_FAMILIES)) {
    const value = families[family];
    if (typeof value !== "string" || !SAFE_NAME.test(value)) {
      throw new Error(`active reviewed-artifact manifest has no valid entry for ${family}`);
    }
  }
  return Object.freeze({ ...families });
}

/** Absolute path to a file of the active artifact for `family` (the primary file by default). */
export function activeReviewedArtifactPath(family, file, root = defaultRepositoryRoot()) {
  if (!Object.hasOwn(ACTIVE_FAMILIES, family)) throw new Error(`unknown reviewed-artifact family: ${family}`);
  const name = file ?? ACTIVE_FAMILIES[family].primaryFile;
  if (!SAFE_NAME.test(name)) throw new Error(`invalid reviewed-artifact file name: ${name}`);
  return join(root, "artifacts/reviewed", readActiveReviewedArtifacts(root)[family], name);
}

/** The active artifact directory (also its artifact_version) for `family`. */
export function activeReviewedArtifactVersion(family, root = defaultRepositoryRoot()) {
  if (!Object.hasOwn(ACTIVE_FAMILIES, family)) throw new Error(`unknown reviewed-artifact family: ${family}`);
  return readActiveReviewedArtifacts(root)[family];
}

function extractStringLiteral(source, name) {
  const marker = `const ${name} = "`;
  const start = source.indexOf(marker);
  if (start < 0) return null;
  const lineEnd = source.indexOf("\n", start);
  const line = source.slice(start + marker.length - 1, lineEnd < 0 ? undefined : lineEnd).trimEnd();
  if (!line.endsWith("\";")) return null;
  try {
    const value = JSON.parse(line.slice(0, -1));
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

function listSourceFiles(directory, out) {
  if (!existsSync(directory)) return out;
  for (const name of readdirSync(directory)) {
    if (name === "node_modules" || name === "dist" || name.startsWith(".")) continue;
    const path = join(directory, name);
    if (statSync(path).isDirectory()) listSourceFiles(path, out);
    else if (/\.(?:ts|tsx|mts|js|mjs)$/.test(name)) out.push(path);
  }
  return out;
}

/**
 * @param {{root?: string, inventory?: {artifacts: {directory: string, files: string[]}[]}, sites?: typeof SELECTION_SITES}} [options]
 * @returns {{ok: boolean, failures: string[], families: Record<string, string> | null}}
 */
export function verifyActiveReviewedArtifacts(options = {}) {
  const root = options.root ?? defaultRepositoryRoot();
  const sites = options.sites ?? SELECTION_SITES;
  const failures = [];
  let families;
  try {
    families = readActiveReviewedArtifacts(root);
  } catch (error) {
    return { ok: false, failures: [error.message], families: null };
  }
  let inventory = options.inventory;
  if (!inventory) {
    try {
      inventory = JSON.parse(readFileSync(join(root, INVENTORY_PATH), "utf8"));
    } catch (error) {
      return { ok: false, failures: [`cannot read reviewed-artifact inventory: ${error.message}`], families };
    }
  }
  const inventoryByDirectory = new Map((inventory?.artifacts ?? []).map(item => [item.directory, item]));

  for (const [family, spec] of Object.entries(ACTIVE_FAMILIES)) {
    const directory = families[family];
    const entry = inventoryByDirectory.get(directory);
    if (!entry) {
      failures.push(`${family}: ${directory} is not in the reviewed-artifact inventory`);
      continue;
    }
    if (!Array.isArray(entry.files) || !entry.files.includes(spec.primaryFile)) {
      failures.push(`${family}: inventory entry for ${directory} does not list ${spec.primaryFile}`);
      continue;
    }
    const primaryPath = join(root, "artifacts/reviewed", directory, spec.primaryFile);
    let declared;
    try {
      declared = spec.declaredVersion(JSON.parse(readFileSync(primaryPath, "utf8")));
    } catch (error) {
      failures.push(`${family}: cannot read ${directory}/${spec.primaryFile}: ${error.message}`);
      continue;
    }
    if (declared !== directory) {
      failures.push(`${family}: ${directory}/${spec.primaryFile} declares artifact version ${String(declared)}`);
    }
  }

  const registered = new Set();
  for (const site of sites) {
    registered.add(site.file);
    const path = join(root, site.file);
    if (!existsSync(path)) {
      failures.push(`${site.file}: registered selection site is missing`);
      continue;
    }
    const source = readFileSync(path, "utf8");
    if (site.importFamily) {
      const expected = families[site.importFamily];
      const referenced = [...source.matchAll(/artifacts\/reviewed\/([^/"'`\s]+)\//g)].map(match => match[1]);
      if (referenced.length === 0) failures.push(`${site.file}: imports no ${site.importFamily} artifact`);
      for (const directory of new Set(referenced)) {
        if (directory !== expected) {
          failures.push(`${site.file}: imports ${directory} but the manifest selects ${expected} for ${site.importFamily}`);
        }
      }
    }
    for (const literal of site.literals ?? []) {
      const match = literal.pattern.exec(source);
      const expected = families[literal.family];
      if (!match) failures.push(`${site.file}: ${literal.family} pin not found`);
      else if (match[1] !== expected) {
        failures.push(`${site.file}: pins ${match[1]} but the manifest selects ${expected} for ${literal.family}`);
      }
    }
    for (const family of site.includes ?? []) {
      if (!source.includes(`"${families[family]}"`)) {
        failures.push(`${site.file}: does not explicitly list ${families[family]} (${family})`);
      }
    }
    for (const item of site.embedded ?? []) {
      const directory = families[item.family];
      const filePath = join(root, "artifacts/reviewed", directory, ACTIVE_FAMILIES[item.family].primaryFile);
      if (!existsSync(filePath)) continue; // already reported above
      const fileBytes = readFileSync(filePath);
      const embedded = extractStringLiteral(source, item.bytes);
      const digest = /^[0-9a-f]{64}$/.exec(extractStringLiteral(source, item.digest) ?? "")?.[0];
      if (embedded === null) failures.push(`${site.file}: embedded ${item.bytes} not found or not a JSON string literal`);
      else if (!Buffer.from(embedded, "utf8").equals(fileBytes)) {
        failures.push(`${site.file}: embedded ${item.bytes} differs from ${directory}/${ACTIVE_FAMILIES[item.family].primaryFile}`);
      }
      if (!digest) failures.push(`${site.file}: ${item.digest} not found`);
      else if (digest !== sha256(fileBytes)) {
        failures.push(`${site.file}: ${item.digest} is not the SHA-256 of ${directory}/${ACTIVE_FAMILIES[item.family].primaryFile}`);
      }
    }
  }

  const scanRoots = [join(root, "apps/web/src")];
  const packagesRoot = join(root, "packages");
  if (existsSync(packagesRoot)) {
    for (const name of readdirSync(packagesRoot)) scanRoots.push(join(packagesRoot, name, "src"));
  }
  for (const scanRoot of scanRoots) {
    for (const path of listSourceFiles(scanRoot, [])) {
      const file = relative(root, path).split(sep).join("/");
      if (!registered.has(file) && readFileSync(path, "utf8").includes("artifacts/reviewed/")) {
        failures.push(`${file}: selects a reviewed artifact but is not a registered selection site`);
      }
    }
  }

  return { ok: failures.length === 0, failures, families };
}

function main() {
  const result = verifyActiveReviewedArtifacts();
  if (!result.ok) {
    for (const failure of result.failures) console.error(`FAIL: ${failure}`);
    process.exit(1);
  }
  const summary = Object.entries(result.families).map(([family, directory]) => `${family}=${directory}`).join(", ");
  console.log(`PASS: ${SELECTION_SITES.length} selection sites agree with ${ACTIVE_MANIFEST_PATH} (${summary})`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
