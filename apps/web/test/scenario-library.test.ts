import assert from "node:assert/strict";
import test from "node:test";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";
import { createPlanningScenarioDefaults } from "../src/data/planningScenarioDefaults.ts";
import {
  buildSavedComparison,
  createEmptyCatalog,
  deleteScenario,
  describeSavedPilotContext,
  duplicateVersion,
  matchesSnapshot,
  normalizeScenarioName,
  planRestore,
  renameScenario,
  saveAsNewScenario,
  saveNewVersion,
  SCENARIO_CALCULATION_CONTRACT_VERSION,
  SCENARIO_LIBRARY_LIMITS,
  validateCatalog,
  type SaveContext,
  type ScenarioCatalogV1
} from "../src/data/scenarioLibrary.ts";
import {
  loadLibrary,
  loadScopePreference,
  persistLibrary,
  SCENARIO_LIBRARY_STORAGE_KEY,
  storeScopePreference,
  type StorageLike
} from "../src/data/scenarioLibraryStorage.ts";

/** Deterministic, valid UUID v4 strings: 00000000-0000-4000-8000-00000000000N. */
function uuidSequence(start = 1): () => string {
  let next = start;
  return () => `00000000-0000-4000-8000-${String(next++).padStart(12, "0")}`;
}

function context(overrides: Partial<SaveContext> = {}): SaveContext {
  return {
    scenario: createPlanningScenarioDefaults(),
    pilotContext: { state: "none", artifactVersion: "local-v1" },
    sources: { nationalArtifactVersion: "national-v1", nationalCodeCommit: "abc123", localArtifactVersion: "local-v1" },
    now: "2026-12-10T12:00:00Z",
    randomUUID: uuidSequence(),
    ...overrides
  };
}

function saved(name = "Regional plan", overrides: Partial<SaveContext> = {}) {
  const outcome = saveAsNewScenario(createEmptyCatalog(), name, context(overrides));
  assert.ok(outcome.ok, outcome.ok ? "" : outcome.reason);
  return outcome;
}

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: key => { data.delete(key); }
  };
}

test("first save creates a family at revision 1 and rebinds only the scenario id", () => {
  const before = createPlanningScenarioDefaults();
  const { catalog, version, activatedScenario } = saved();
  assert.equal(catalog.catalogRevision, 1);
  assert.equal(catalog.families.length, 1);
  assert.match(version.scenarioId, /^scn_[0-9a-f-]{36}$/);
  assert.match(version.versionId, /^scv_[0-9a-f-]{36}$/);
  assert.equal(version.revision, 1);
  assert.equal(version.parentVersionId, null);
  assert.equal(version.nameAtSave, "Regional plan");
  assert.equal(version.snapshot.scenario.scenario_id, version.scenarioId);
  assert.equal(activatedScenario.scenario_id, version.scenarioId);
  // Numeric assumptions, pathway and mechanism are untouched by activation.
  assert.deepEqual({ ...activatedScenario, scenario_id: before.scenario_id }, before);
  assert.deepEqual(calculateScenario(activatedScenario).program_resource_requirement, calculateScenario(before).program_resource_requirement);
  assert.ok(validateCatalog(JSON.parse(JSON.stringify(catalog))).ok);
});

test("source identities come from the runtime, and the calculation contract is never caller-supplied", () => {
  const { version } = saved();
  assert.deepEqual(version.snapshot.sources, {
    planningAssumptionsVersion: "planning-assumptions-2026-09-v1",
    calculationContractVersion: SCENARIO_CALCULATION_CONTRACT_VERSION,
    nationalArtifactVersion: "national-v1",
    nationalCodeCommit: "abc123",
    localArtifactVersion: "local-v1"
  });
  // Only inputs and identities are stored: no result, evidence or indicator body.
  assert.deepEqual(Object.keys(version.snapshot).sort(), ["pilotContext", "scenario", "sources"]);
  assert.equal(JSON.stringify(version).includes("program_resource_requirement"), false);
});

test("later saves add immutable sequential revisions and leave earlier ones untouched", () => {
  const first = saved();
  const edited = { ...first.activatedScenario, capacity: 4000 };
  const second = saveNewVersion(first.catalog, first.version.scenarioId, context({ scenario: edited, randomUUID: uuidSequence(10), now: "2026-12-10T13:00:00Z" }));
  assert.ok(second.ok);
  assert.equal(second.version.revision, 2);
  assert.equal(second.version.parentVersionId, first.version.versionId);
  assert.equal(second.version.snapshot.scenario.capacity, 4000);
  assert.deepEqual(second.catalog.versions[0], first.version, "revision 1 is unchanged");
  assert.deepEqual(second.catalog.families[0]!.versionIds, [first.version.versionId, second.version.versionId]);
  assert.ok(validateCatalog(JSON.parse(JSON.stringify(second.catalog))).ok);
  assert.equal(saveNewVersion(first.catalog, "scn_missing", context()).ok, false);
});

test("rename changes the family name only; duplicate makes an independent family; delete leaves no tombstone", () => {
  const first = saved();
  const renamed = renameScenario(first.catalog, first.version.scenarioId, "  Renamed   plan ");
  assert.ok(renamed.ok);
  assert.equal(renamed.catalog.families[0]!.currentName, "Renamed plan");
  assert.equal(renamed.catalog.versions[0]!.nameAtSave, "Regional plan", "historical label is immutable");

  const copy = duplicateVersion(renamed.catalog, first.version.versionId, { now: "2026-12-10T14:00:00Z", randomUUID: uuidSequence(20) });
  assert.ok(copy.ok);
  assert.notEqual(copy.version.scenarioId, first.version.scenarioId);
  assert.equal(copy.version.revision, 1);
  assert.equal(copy.version.nameAtSave, "Renamed plan (copy)");
  assert.deepEqual(copy.version.duplicationOrigin, { sourceScenarioId: first.version.scenarioId, sourceVersionId: first.version.versionId, mode: "full-copy" });
  assert.equal(copy.version.snapshot.scenario.scenario_id, copy.version.scenarioId);
  assert.ok(validateCatalog(JSON.parse(JSON.stringify(copy.catalog))).ok);

  const removed = deleteScenario(copy.catalog, first.version.scenarioId);
  assert.ok(removed.ok);
  assert.deepEqual(removed.catalog.families.map(family => family.scenarioId), [copy.version.scenarioId]);
  assert.equal(JSON.stringify(removed.catalog).includes(first.version.versionId), true, "the copy keeps non-authoritative lineage");
  assert.equal(removed.catalog.versions.some(version => version.scenarioId === first.version.scenarioId), false);
  assert.deepEqual(Object.keys(removed.catalog).sort(), ["catalogRevision", "catalogSchemaVersion", "families", "versions"]);
  // The duplicate survives deletion of its source.
  assert.ok(validateCatalog(JSON.parse(JSON.stringify(removed.catalog))).ok);
});

test("saving fails closed without secure identifiers, on collisions, invalid inputs and bad names", () => {
  assert.match((saveAsNewScenario(createEmptyCatalog(), "x", context({ randomUUID: null })) as { reason: string }).reason, /Secure identifiers are unavailable/);
  assert.equal(saveAsNewScenario(createEmptyCatalog(), "x", context({ randomUUID: () => "not-a-uuid" })).ok, false);
  assert.equal(saveAsNewScenario(createEmptyCatalog(), "x", context({ randomUUID: () => { throw new Error("blocked"); } })).ok, false);
  // A generator that only ever returns an id already in use must not overwrite or fall back.
  const first = saved();
  const stuck = () => first.version.versionId.slice(4);
  assert.equal(saveNewVersion(first.catalog, first.version.scenarioId, context({ randomUUID: stuck })).ok, false);

  assert.equal(saveAsNewScenario(createEmptyCatalog(), "x", context({ scenario: { ...createPlanningScenarioDefaults(), reach: 2 } })).ok, false);
  assert.equal(normalizeScenarioName("   ").ok, false);
  assert.equal(normalizeScenarioName("a".repeat(SCENARIO_LIBRARY_LIMITS.nameCodePoints + 1)).ok, false);
  assert.equal(normalizeScenarioName("tab\u0007bell").ok, false);
  assert.deepEqual(normalizeScenarioName("  Two   words "), { ok: true, name: "Two words" });
});

test("library caps are enforced on save without evicting anything", () => {
  let catalog: ScenarioCatalogV1 = createEmptyCatalog();
  const ids = uuidSequence(100);
  for (let index = 0; index < SCENARIO_LIBRARY_LIMITS.families; index += 1) {
    const outcome = saveAsNewScenario(catalog, `Plan ${index}`, context({ randomUUID: ids }));
    assert.ok(outcome.ok);
    catalog = outcome.catalog;
  }
  const overflow = saveAsNewScenario(catalog, "One too many", context({ randomUUID: ids }));
  assert.equal(overflow.ok, false);
  assert.match((overflow as { reason: string }).reason, /at most 50 scenarios/);
  assert.equal(catalog.families.length, SCENARIO_LIBRARY_LIMITS.families);
});

test("stored data is untrusted: tampering and structural drift are rejected", () => {
  const first = saved();
  const second = saveNewVersion(first.catalog, first.version.scenarioId, context({ randomUUID: uuidSequence(10) }));
  assert.ok(second.ok);
  const tamper = (mutate: (catalog: any) => void) => {
    const copy = JSON.parse(JSON.stringify(second.catalog));
    mutate(copy);
    return validateCatalog(copy);
  };
  assert.equal(tamper(c => { c.versions[0].snapshot.scenario.reach = 5; }).ok, false, "invalid scenario");
  assert.equal(tamper(c => { c.versions[0].snapshot.scenario.scenario_id = "other"; }).ok, false, "rebound id");
  assert.equal(tamper(c => { c.versions[0].snapshot.result = { reached_participants: 9 }; }).ok, false, "smuggled result");
  assert.equal(tamper(c => { c.versions[1].revision = 5; }).ok, false, "revision gap");
  assert.equal(tamper(c => { c.versions[1].parentVersionId = null; }).ok, false, "broken parent chain");
  assert.equal(tamper(c => { c.families[0].versionIds.pop(); }).ok, false, "orphan version");
  assert.equal(tamper(c => { c.versions[0].versionId = c.versions[1].versionId; }).ok, false, "duplicate id");
  assert.equal(tamper(c => { c.catalogSchemaVersion = 2; }).ok, false, "unsupported schema");
  assert.equal(tamper(c => { c.extra = true; }).ok, false, "unknown top-level key");
  assert.equal(tamper(c => { c.versions[0].snapshot.sources.planningAssumptionsVersion = "other"; }).ok, false, "identity mismatch");
  assert.equal(tamper(c => { c.versions[0].savedAt = "yesterday"; }).ok, false, "bad timestamp");
  assert.equal(validateCatalog(null).ok, false);
  assert.equal(validateCatalog([]).ok, false);
  assert.ok(tamper(() => {}).ok);
});

test("restore recomputes the result, blocks a different calculation contract and never substitutes local context", () => {
  const withIndicator = saved("With context", { pilotContext: { state: "selected", artifactVersion: "local-v1", indicatorId: "wv.acs.poverty_pct" } });
  const environment = { localArtifactVersion: "local-v1", selectableIndicatorIds: new Set(["wv.acs.poverty_pct"]) };
  const plan = planRestore(withIndicator.catalog, withIndicator.version.versionId, environment);
  assert.ok(plan.ok);
  assert.equal(plan.plan.scenario.scenario_id, withIndicator.version.scenarioId);
  assert.deepEqual(plan.plan.result, calculateScenario(plan.plan.scenario));
  assert.equal(plan.plan.pilotIndicatorId, "wv.acs.poverty_pct");
  assert.equal(plan.plan.pilotContextNote, null);

  const otherRelease = planRestore(withIndicator.catalog, withIndicator.version.versionId, { ...environment, localArtifactVersion: "local-v2" });
  assert.ok(otherRelease.ok);
  assert.equal(otherRelease.plan.pilotIndicatorId, null);
  assert.match(otherRelease.plan.pilotContextNote ?? "", /different local-context release/);

  const gone = planRestore(withIndicator.catalog, withIndicator.version.versionId, { ...environment, selectableIndicatorIds: new Set() });
  assert.ok(gone.ok);
  assert.match(gone.plan.pilotContextNote ?? "", /no longer available/);

  const foreign = JSON.parse(JSON.stringify(withIndicator.catalog)) as ScenarioCatalogV1;
  foreign.versions[0]!.snapshot.sources.calculationContractVersion = "pilot-deterministic-v0";
  assert.ok(validateCatalog(foreign).ok, "a syntactically valid older contract still loads into the library");
  const blocked = planRestore(foreign, withIndicator.version.versionId, environment);
  assert.equal(blocked.ok, false);
  assert.match((blocked as { reason: string }).reason, /different planning-calculation contract/);
  assert.equal(planRestore(withIndicator.catalog, "scv_missing", environment).ok, false);
});

test("the applied scenario is linked to a snapshot only while every input still matches", () => {
  const { version, activatedScenario } = saved();
  assert.equal(matchesSnapshot(activatedScenario, version), true);
  assert.equal(matchesSnapshot({ ...activatedScenario, fixed_cost: activatedScenario.fixed_cost + 1 }, version), false);
  assert.equal(matchesSnapshot({ ...activatedScenario, mechanism: "other" }, version), false);
});

test("comparison recomputes two or three versions and derives no ranking", () => {
  const first = saved("Base");
  const second = saveAsNewScenario(first.catalog, "Larger", context({ scenario: { ...createPlanningScenarioDefaults(), capacity: 5000, reach: 0.5 }, randomUUID: uuidSequence(30) }));
  assert.ok(second.ok);
  const comparison = buildSavedComparison(second.catalog, [first.version.versionId, second.version.versionId]);
  assert.ok(comparison.ok);
  assert.deepEqual(comparison.columns.map(column => column.label), ["Base · v1", "Larger · v1"]);
  assert.equal(comparison.columns[0]!.result?.reached_participants, 3000);
  assert.equal(comparison.columns[1]!.result?.reached_participants, 5000);
  assert.deepEqual(Object.keys(comparison.columns[0]!).sort(), ["label", "pilotContext", "result", "scenario", "sources", "versionId"]);
  // Each column keeps what it was saved against, so assumption and evidence basis survive comparison.
  assert.deepEqual(comparison.columns[0]!.pilotContext, { state: "none", artifactVersion: "local-v1" });
  assert.equal(comparison.columns[0]!.sources.nationalArtifactVersion, "national-v1");
  assert.equal(comparison.columns[0]!.sources.localArtifactVersion, "local-v1");
  assert.equal(comparison.columns[1]!.sources.planningAssumptionsVersion, comparison.columns[1]!.scenario.artifact_version);
  // Mutating a column never reaches the stored version.
  comparison.columns[0]!.sources.nationalArtifactVersion = "tampered";
  assert.equal(first.version.snapshot.sources.nationalArtifactVersion, "national-v1");
  assert.equal(buildSavedComparison(second.catalog, [first.version.versionId]).ok, false);
  assert.equal(buildSavedComparison(second.catalog, [first.version.versionId, second.version.versionId, "a", "b"]).ok, false);
  assert.equal(buildSavedComparison(second.catalog, [first.version.versionId, "scv_missing"]).ok, false);
});

test("comparison never recomputes a version saved under a different calculation contract", () => {
  const first = saved("Base");
  const second = saveAsNewScenario(first.catalog, "Larger", context({ scenario: { ...createPlanningScenarioDefaults(), capacity: 5000 }, randomUUID: uuidSequence(30) }));
  assert.ok(second.ok);
  const foreign = JSON.parse(JSON.stringify(second.catalog)) as ScenarioCatalogV1;
  foreign.versions[0]!.snapshot.sources.calculationContractVersion = "pilot-deterministic-v0";
  assert.ok(validateCatalog(foreign).ok);
  const comparison = buildSavedComparison(foreign, [first.version.versionId, second.version.versionId]);
  assert.ok(comparison.ok);
  // Same rule as restore: the running arithmetic is not the arithmetic this version was saved for.
  assert.equal(comparison.columns[0]!.result, null);
  assert.equal(comparison.columns[0]!.sources.calculationContractVersion, "pilot-deterministic-v0");
  assert.deepEqual(comparison.columns[1]!.result, calculateScenario(comparison.columns[1]!.scenario));
});

test("a saved local-context label is resolved only from the release it was saved against", () => {
  const loaded = {
    artifactVersion: "local-v2",
    labelFor: (id: string) => (id === "wv.acs.poverty_pct" ? "Poverty rate (2024 definition)" : undefined)
  };
  const selected = (artifactVersion: string) => ({ state: "selected" as const, artifactVersion, indicatorId: "wv.acs.poverty_pct" });
  assert.equal(describeSavedPilotContext(selected("local-v2"), loaded), "Poverty rate (2024 definition)");
  // Another release: never borrow the loaded release's label for the same id.
  const historical = describeSavedPilotContext(selected("local-v1"), loaded);
  assert.doesNotMatch(historical, /Poverty rate/);
  assert.match(historical, /^wv\.acs\.poverty_pct \(saved from local-context release local-v1, not the one loaded now\)$/);
  assert.match(describeSavedPilotContext(selected("local-v1"), { ...loaded, artifactVersion: null }), /local-v1, not the one loaded now/);
  assert.equal(
    describeSavedPilotContext({ state: "selected", artifactVersion: "local-v2", indicatorId: "wv.removed" }, loaded),
    "wv.removed (not in the loaded local-context release)"
  );
  assert.equal(describeSavedPilotContext({ state: "none", artifactVersion: "local-v1" }, loaded), "None");
  assert.equal(describeSavedPilotContext({ state: "unavailable", artifactVersion: null }, loaded), "Local context was unavailable");
  // Two versions with the same id from different releases read as different in the comparison.
  assert.notEqual(describeSavedPilotContext(selected("local-v1"), loaded), describeSavedPilotContext(selected("local-v2"), loaded));
});

test("storage round-trips a library and reports rejected and uncertain writes truthfully", () => {
  const { catalog } = saved();
  const storage = memoryStorage();
  assert.deepEqual(persistLibrary(storage, catalog, null), { status: "saved" });
  assert.deepEqual(loadLibrary(storage), { catalog, raw: JSON.stringify(catalog), problem: null });

  assert.equal(persistLibrary(null, catalog, null).status, "rejected");
  const full: StorageLike = { ...memoryStorage(), setItem: () => { throw new Error("QuotaExceededError"); } };
  assert.equal(persistLibrary(full, catalog, null).status, "rejected");
  // Another writer changes the value between write and read-back.
  const raced: StorageLike = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  assert.equal(persistLibrary(raced, catalog, null).status, "uncertain");
  const unreadable: StorageLike = { getItem: () => { throw new Error("SecurityError"); }, setItem: () => {}, removeItem: () => {} };
  assert.equal(persistLibrary(unreadable, catalog, null).status, "rejected");
  // An invalid catalog is never written.
  const untouched = memoryStorage();
  assert.equal(persistLibrary(untouched, { ...catalog, families: [] }, null).status, "rejected");
  assert.equal(untouched.data.size, 0);
});

test("a stale tab cannot overwrite a newer catalog, even when its own write would read back", () => {
  const { catalog } = saved();
  const storage = memoryStorage();
  const firstTab = loadLibrary(storage);
  const secondTab = loadLibrary(storage);
  assert.equal(persistLibrary(storage, catalog, firstTab.raw).status, "saved");
  assert.equal(persistLibrary(storage, secondTab.catalog, secondTab.raw).status, "stale");
  assert.deepEqual(loadLibrary(storage).catalog, catalog);
});

test("a corrupt or foreign stored library loads as empty with a notice and is left untouched", () => {
  assert.deepEqual(loadLibrary(null), { catalog: createEmptyCatalog(), raw: null, problem: null });
  assert.deepEqual(loadLibrary(memoryStorage()), { catalog: createEmptyCatalog(), raw: null, problem: null });
  for (const raw of ["{not json", "[]", JSON.stringify({ catalogSchemaVersion: 9 }), "x".repeat(SCENARIO_LIBRARY_LIMITS.catalogBytes + 1)]) {
    const storage = memoryStorage({ [SCENARIO_LIBRARY_STORAGE_KEY]: raw });
    const loaded = loadLibrary(storage);
    assert.deepEqual(loaded.catalog, createEmptyCatalog());
    assert.match(loaded.problem ?? "", /^Saved library ignored/);
    assert.equal(storage.data.get(SCENARIO_LIBRARY_STORAGE_KEY), raw, "stored bytes are not overwritten on load");
  }
  const blocked: StorageLike = { getItem: () => { throw new Error("SecurityError"); }, setItem: () => {}, removeItem: () => {} };
  assert.match(loadLibrary(blocked).problem ?? "", /could not be read/);
});

test("the scope preference defaults to session and device is opt-in only", () => {
  const device = memoryStorage();
  assert.equal(loadScopePreference(device), "session");
  assert.equal(loadScopePreference(null), "session");
  storeScopePreference(device, "device");
  assert.equal(loadScopePreference(device), "device");
  storeScopePreference(device, "session");
  assert.equal(device.data.size, 0);
  assert.equal(loadScopePreference(memoryStorage({ "diagnostic-odyssey.scenario-library.scope": "anything-else" })), "session");
});
