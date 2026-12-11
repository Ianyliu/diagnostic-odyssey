import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import {
  ACTIVE_MANIFEST_SCHEMA,
  activeReviewedArtifactPath,
  readActiveReviewedArtifacts,
  verifyActiveReviewedArtifacts
} from "../../scripts/verify/active-reviewed-artifacts.mjs";

const sha = text => createHash("sha256").update(text).digest("hex");
const DIRS = { national_meps: "national-v2", wv_local_context: "local-v1", linked_condition: "linked-v1" };
const PRIMARY = {
  national_meps: ["bundle.json", dir => ({ manifest: { artifact_version: dir } })],
  wv_local_context: ["local-context.json", dir => ({ manifest: { artifact_version: dir } })],
  linked_condition: ["review-manifest.json", dir => ({ artifact_version: dir })]
};

function write(root, path, text) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

function makeRoot({ families = DIRS, declared = DIRS } = {}) {
  const root = mkdtempSync(join(tmpdir(), "active-reviewed-"));
  write(root, "artifacts/active-reviewed-artifacts.json",
    JSON.stringify({ schema_version: ACTIVE_MANIFEST_SCHEMA, families }));
  const inventory = { artifacts: [] };
  const bytes = {};
  for (const [family, [file, body]] of Object.entries(PRIMARY)) {
    const text = `${JSON.stringify(body(declared[family]), null, 2)}\n`;
    bytes[family] = text;
    write(root, `artifacts/reviewed/${DIRS[family]}/${file}`, text);
    inventory.artifacts.push({ directory: DIRS[family], files: [file] });
  }
  write(root, "src/loader.ts", `import x from "../artifacts/reviewed/${DIRS.national_meps}/bundle.json";\n`);
  write(root, "src/pin.ts", `export const PIN = "${DIRS.linked_condition}";\n`);
  write(root, "src/api.ts", [
    `const nationalBytes = ${JSON.stringify(bytes.national_meps)};`,
    `const nationalSha = "${sha(bytes.national_meps)}";`,
    ""
  ].join("\n"));
  const sites = [
    { file: "src/loader.ts", importFamily: "national_meps" },
    { file: "src/pin.ts", literals: [{ family: "linked_condition", pattern: /PIN = "([^"]+)"/ }] },
    { file: "src/api.ts", embedded: [{ family: "national_meps", bytes: "nationalBytes", digest: "nationalSha" }] }
  ];
  return { root, inventory, sites };
}
const run = fixture => verifyActiveReviewedArtifacts(fixture);
const failures = fixture => run(fixture).failures.join("\n");
const cleanup = fixture => rmSync(fixture.root, { recursive: true, force: true });

test("the repository's own manifest agrees with every registered selection site", () => {
  const result = verifyActiveReviewedArtifacts();
  assert.deepEqual(result.failures, []);
  assert.equal(result.ok, true);
});

test("accepts a consistent fixture and resolves paths through the manifest", () => {
  const fixture = makeRoot();
  try {
    assert.deepEqual(run(fixture).failures, []);
    assert.equal(
      activeReviewedArtifactPath("national_meps", undefined, fixture.root),
      join(fixture.root, "artifacts/reviewed/national-v2/bundle.json")
    );
  } finally { cleanup(fixture); }
});

test("fails closed on a missing, unknown, incomplete or unsafe manifest", () => {
  const fixture = makeRoot();
  try {
    rmSync(join(fixture.root, "artifacts/active-reviewed-artifacts.json"));
    assert.match(failures(fixture), /manifest missing/);
    for (const [manifest, message] of [
      [{ schema_version: "v0", families: DIRS }, /schema_version/],
      [{ schema_version: ACTIVE_MANIFEST_SCHEMA, families: { ...DIRS, county: "x" } }, /unknown family: county/],
      [{ schema_version: ACTIVE_MANIFEST_SCHEMA, families: { national_meps: "national-v2" } }, /no valid entry for wv_local_context/],
      [{ schema_version: ACTIVE_MANIFEST_SCHEMA, families: { ...DIRS, national_meps: "../escape" } }, /no valid entry for national_meps/],
      [{ schema_version: ACTIVE_MANIFEST_SCHEMA, families: DIRS, extra: true }, /unknown field: extra/]
    ]) {
      write(fixture.root, "artifacts/active-reviewed-artifacts.json", JSON.stringify(manifest));
      assert.match(failures(fixture), message);
      assert.throws(() => readActiveReviewedArtifacts(fixture.root), message);
    }
    assert.throws(() => activeReviewedArtifactPath("county", undefined, fixture.root), /unknown reviewed-artifact family/);
  } finally { cleanup(fixture); }
});

test("fails when the selected directory is not inventoried or declares another version", () => {
  let fixture = makeRoot();
  try {
    fixture.inventory.artifacts = fixture.inventory.artifacts.filter(item => item.directory !== "local-v1");
    assert.match(failures(fixture), /wv_local_context: local-v1 is not in the reviewed-artifact inventory/);
  } finally { cleanup(fixture); }
  fixture = makeRoot({ declared: { ...DIRS, national_meps: "national-v1" } });
  try {
    assert.match(failures(fixture), /national-v2\/bundle\.json declares artifact version national-v1/);
  } finally { cleanup(fixture); }
});

test("fails when a runtime import, pin or embedded copy still names another artifact", () => {
  let fixture = makeRoot();
  try {
    write(fixture.root, "src/loader.ts", 'import x from "../artifacts/reviewed/national-v1/bundle.json";\n');
    assert.match(failures(fixture), /src\/loader\.ts: imports national-v1 but the manifest selects national-v2/);
    write(fixture.root, "src/pin.ts", 'export const PIN = "linked-v0";\n');
    assert.match(failures(fixture), /src\/pin\.ts: pins linked-v0/);
  } finally { cleanup(fixture); }
  fixture = makeRoot();
  try {
    write(fixture.root, "src/api.ts", `const nationalBytes = "{}";\nconst nationalSha = "${sha("{}")}";\n`);
    const text = failures(fixture);
    assert.match(text, /embedded nationalBytes differs/);
    assert.match(text, /nationalSha is not the SHA-256/);
  } finally { cleanup(fixture); }
});

test("fails when an unregistered source file selects a reviewed artifact", () => {
  const fixture = makeRoot();
  try {
    write(fixture.root, "apps/web/src/data/sneaky.ts",
      'import x from "../../../../artifacts/reviewed/national-v2/bundle.json";\n');
    assert.match(failures(fixture), /apps\/web\/src\/data\/sneaky\.ts: selects a reviewed artifact but is not a registered selection site/);
  } finally { cleanup(fixture); }
});
