import { validateScenario, type Scenario, type ScenarioResult } from "@diagnostic-odyssey/contracts";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";

/**
 * Saved scenario library (issue #32, Phase 1), following the persistence and comparison contract
 * proposed in PR #126.
 *
 * Invariants:
 *  - a version is created only by an explicit save and is immutable afterwards;
 *  - only analyst inputs and source identities are stored, never results, evidence or indicator bodies;
 *  - results are recomputed with the running engine on restore and compare;
 *  - stored data is untrusted: every catalog is validated before use, whatever its origin.
 */

/**
 * Identifies the numeric and semantic behaviour of the planning arithmetic. It must be bumped, with
 * a reviewed compatibility decision, whenever rounding, bounds, formulae or output meaning change.
 * A saved version made under a different value is never activated.
 */
export const SCENARIO_CALCULATION_CONTRACT_VERSION = "pilot-deterministic-v1";

export const SCENARIO_LIBRARY_LIMITS = Object.freeze({
  families: 50,
  versionsPerFamily: 50,
  versionsTotal: 250,
  nameCodePoints: 80,
  assumptionRefs: 32,
  assumptionRefCodePoints: 256,
  catalogBytes: 512 * 1024,
  idAttempts: 8
});

export type PilotContextReference =
  | { state: "selected"; artifactVersion: string; indicatorId: string }
  | { state: "none"; artifactVersion: string }
  | { state: "unavailable"; artifactVersion: null };

export interface ScenarioSourceIdentity {
  planningAssumptionsVersion: string;
  calculationContractVersion: string;
  nationalArtifactVersion: string;
  nationalCodeCommit: string;
  localArtifactVersion: string | null;
}

export interface ScenarioVersion {
  schemaVersion: 1;
  scenarioId: string;
  versionId: string;
  revision: number;
  parentVersionId: string | null;
  savedAt: string;
  nameAtSave: string;
  duplicationOrigin?: { sourceScenarioId: string; sourceVersionId: string; mode: "full-copy" };
  snapshot: { scenario: Scenario; pilotContext: PilotContextReference; sources: ScenarioSourceIdentity };
}

export interface ScenarioFamily {
  scenarioId: string;
  currentName: string;
  createdAt: string;
  versionIds: string[];
}

export interface ScenarioCatalogV1 {
  catalogSchemaVersion: 1;
  catalogRevision: number;
  families: ScenarioFamily[];
  versions: ScenarioVersion[];
}

export type LibraryOutcome<T> = ({ ok: true } & T) | { ok: false; reason: string };

export interface SaveContext {
  scenario: Scenario;
  pilotContext: PilotContextReference;
  sources: Omit<ScenarioSourceIdentity, "planningAssumptionsVersion" | "calculationContractVersion">;
  /** ISO 8601 UTC instant of the save. */
  now: string;
  /** Source of UUIDs; `crypto.randomUUID` in the browser. Absent means secure randomness is unavailable. */
  randomUUID: (() => string) | null;
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const SCENARIO_ID = new RegExp(`^scn_${UUID}$`);
const VERSION_ID = new RegExp(`^scv_${UUID}$`);
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

const SCENARIO_KEYS = [
  "scenario_id", "eligible_population", "reach", "capacity", "baseline_window_months",
  "alternative_window_months", "horizon_months", "fixed_cost", "per_participant_cost",
  "target_pathway_step", "mechanism", "assumption_refs", "artifact_version"
] as const;

/** The eight numeric planning inputs, in display order. */
export const SCENARIO_INPUT_FIELDS = [
  "eligible_population", "reach", "capacity", "baseline_window_months",
  "alternative_window_months", "horizon_months", "fixed_cost", "per_participant_cost"
] as const satisfies readonly (keyof Scenario)[];

export function createEmptyCatalog(): ScenarioCatalogV1 {
  return { catalogSchemaVersion: 1, catalogRevision: 0, families: [], versions: [] };
}

const codePoints = (text: string) => Array.from(text).length;

/** Trim and collapse whitespace; reject empty, over-long or control-character names. */
export function normalizeScenarioName(raw: string): LibraryOutcome<{ name: string }> {
  const name = raw.replace(/\s+/g, " ").trim();
  if (name.length === 0) return { ok: false, reason: "Give the scenario a name." };
  if (codePoints(name) > SCENARIO_LIBRARY_LIMITS.nameCodePoints) {
    return { ok: false, reason: `Names can be at most ${SCENARIO_LIBRARY_LIMITS.nameCodePoints} characters.` };
  }
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(name)) return { ok: false, reason: "Names cannot contain control characters." };
  return { ok: true, name };
}

function allocateId(prefix: "scn_" | "scv_", taken: ReadonlySet<string>, randomUUID: (() => string) | null): string | null {
  if (!randomUUID) return null;
  const shape = prefix === "scn_" ? SCENARIO_ID : VERSION_ID;
  for (let attempt = 0; attempt < SCENARIO_LIBRARY_LIMITS.idAttempts; attempt += 1) {
    let candidate: string;
    try { candidate = prefix + randomUUID().toLowerCase(); } catch { return null; }
    // No timestamp or counter fallback: a malformed or colliding id is simply not used.
    if (shape.test(candidate) && !taken.has(candidate)) return candidate;
  }
  return null;
}

function cloneScenario(scenario: Scenario, scenarioId: string): Scenario {
  const clone = {} as Record<string, unknown>;
  for (const key of SCENARIO_KEYS) clone[key] = scenario[key];
  clone.scenario_id = scenarioId;
  clone.assumption_refs = [...scenario.assumption_refs];
  return clone as unknown as Scenario;
}

function scenarioProblem(scenario: Scenario): string | null {
  const issues = validateScenario(scenario);
  if (issues.length > 0) return `Planning inputs are invalid: ${issues[0]!.message}`;
  if (scenario.assumption_refs.length > SCENARIO_LIBRARY_LIMITS.assumptionRefs ||
      scenario.assumption_refs.some(ref => codePoints(ref) > SCENARIO_LIBRARY_LIMITS.assumptionRefCodePoints)) {
    return "Assumption references exceed the library limits.";
  }
  try { calculateScenario(scenario); } catch { return "Planning inputs do not produce a finite result."; }
  return null;
}

function catalogBytes(catalog: ScenarioCatalogV1): number {
  return new TextEncoder().encode(JSON.stringify(catalog)).length;
}

function commit(catalog: ScenarioCatalogV1, families: ScenarioFamily[], versions: ScenarioVersion[]): LibraryOutcome<{ catalog: ScenarioCatalogV1 }> {
  const next: ScenarioCatalogV1 = { catalogSchemaVersion: 1, catalogRevision: catalog.catalogRevision + 1, families, versions };
  if (families.length > SCENARIO_LIBRARY_LIMITS.families) {
    return { ok: false, reason: `The library holds at most ${SCENARIO_LIBRARY_LIMITS.families} scenarios. Delete one to save another.` };
  }
  if (versions.length > SCENARIO_LIBRARY_LIMITS.versionsTotal ||
      families.some(family => family.versionIds.length > SCENARIO_LIBRARY_LIMITS.versionsPerFamily)) {
    return { ok: false, reason: "The library's version limit is reached. Delete a scenario to save another version." };
  }
  if (catalogBytes(next) > SCENARIO_LIBRARY_LIMITS.catalogBytes) {
    return { ok: false, reason: "The library is at its size limit. Delete a scenario to save more." };
  }
  return { ok: true, catalog: next };
}

function takenIds(catalog: ScenarioCatalogV1): Set<string> {
  return new Set([...catalog.families.map(family => family.scenarioId), ...catalog.versions.map(version => version.versionId)]);
}

function buildVersion(
  context: SaveContext,
  ids: { scenarioId: string; versionId: string },
  meta: { revision: number; parentVersionId: string | null; name: string }
): ScenarioVersion {
  const scenario = cloneScenario(context.scenario, ids.scenarioId);
  return {
    schemaVersion: 1,
    scenarioId: ids.scenarioId,
    versionId: ids.versionId,
    revision: meta.revision,
    parentVersionId: meta.parentVersionId,
    savedAt: context.now,
    nameAtSave: meta.name,
    snapshot: {
      scenario,
      pilotContext: { ...context.pilotContext },
      sources: {
        planningAssumptionsVersion: scenario.artifact_version,
        // Always the running engine's contract, never a caller-supplied value.
        calculationContractVersion: SCENARIO_CALCULATION_CONTRACT_VERSION,
        nationalArtifactVersion: context.sources.nationalArtifactVersion,
        nationalCodeCommit: context.sources.nationalCodeCommit,
        localArtifactVersion: context.sources.localArtifactVersion
      }
    }
  };
}

/** First explicit save: a new scenario family with revision 1. The applied scenario adopts the family id. */
export function saveAsNewScenario(
  catalog: ScenarioCatalogV1,
  rawName: string,
  context: SaveContext
): LibraryOutcome<{ catalog: ScenarioCatalogV1; version: ScenarioVersion; activatedScenario: Scenario }> {
  const named = normalizeScenarioName(rawName);
  if (!named.ok) return named;
  const problem = scenarioProblem(context.scenario);
  if (problem) return { ok: false, reason: problem };
  const taken = takenIds(catalog);
  const scenarioId = allocateId("scn_", taken, context.randomUUID);
  const versionId = allocateId("scv_", taken, context.randomUUID);
  if (!scenarioId || !versionId) return { ok: false, reason: "Secure identifiers are unavailable in this browser, so nothing was saved." };
  const version = buildVersion(context, { scenarioId, versionId }, { revision: 1, parentVersionId: null, name: named.name });
  const family: ScenarioFamily = { scenarioId, currentName: named.name, createdAt: context.now, versionIds: [versionId] };
  const committed = commit(catalog, [...catalog.families, family], [...catalog.versions, version]);
  if (!committed.ok) return committed;
  return { ok: true, catalog: committed.catalog, version, activatedScenario: cloneScenario(context.scenario, scenarioId) };
}

/** Later explicit save into an existing family: the next immutable revision. */
export function saveNewVersion(
  catalog: ScenarioCatalogV1,
  scenarioId: string,
  context: SaveContext
): LibraryOutcome<{ catalog: ScenarioCatalogV1; version: ScenarioVersion }> {
  const family = catalog.families.find(candidate => candidate.scenarioId === scenarioId);
  if (!family) return { ok: false, reason: "That saved scenario no longer exists." };
  const problem = scenarioProblem(context.scenario);
  if (problem) return { ok: false, reason: problem };
  const versionId = allocateId("scv_", takenIds(catalog), context.randomUUID);
  if (!versionId) return { ok: false, reason: "Secure identifiers are unavailable in this browser, so nothing was saved." };
  const parentVersionId = family.versionIds[family.versionIds.length - 1] ?? null;
  const version = buildVersion(context, { scenarioId, versionId }, {
    revision: family.versionIds.length + 1, parentVersionId, name: family.currentName
  });
  const families = catalog.families.map(candidate =>
    candidate.scenarioId === scenarioId ? { ...candidate, versionIds: [...candidate.versionIds, versionId] } : candidate
  );
  const committed = commit(catalog, families, [...catalog.versions, version]);
  return committed.ok ? { ok: true, catalog: committed.catalog, version } : committed;
}

/** Rename changes the family's current name only; saved versions keep the name they were saved under. */
export function renameScenario(catalog: ScenarioCatalogV1, scenarioId: string, rawName: string): LibraryOutcome<{ catalog: ScenarioCatalogV1 }> {
  const named = normalizeScenarioName(rawName);
  if (!named.ok) return named;
  if (!catalog.families.some(family => family.scenarioId === scenarioId)) return { ok: false, reason: "That saved scenario no longer exists." };
  return commit(
    catalog,
    catalog.families.map(family => (family.scenarioId === scenarioId ? { ...family, currentName: named.name } : family)),
    catalog.versions
  );
}

/** Duplicate is library-only: a new family at revision 1. It never changes the applied workspace. */
export function duplicateVersion(
  catalog: ScenarioCatalogV1,
  versionId: string,
  context: Pick<SaveContext, "now" | "randomUUID">
): LibraryOutcome<{ catalog: ScenarioCatalogV1; version: ScenarioVersion }> {
  const source = catalog.versions.find(version => version.versionId === versionId);
  if (!source) return { ok: false, reason: "That saved version no longer exists." };
  const taken = takenIds(catalog);
  const scenarioId = allocateId("scn_", taken, context.randomUUID);
  const newVersionId = allocateId("scv_", taken, context.randomUUID);
  if (!scenarioId || !newVersionId) return { ok: false, reason: "Secure identifiers are unavailable in this browser, so nothing was duplicated." };
  const family = catalog.families.find(candidate => candidate.scenarioId === source.scenarioId);
  const base = `${family?.currentName ?? source.nameAtSave} (copy)`;
  const name = Array.from(base).slice(0, SCENARIO_LIBRARY_LIMITS.nameCodePoints).join("");
  const version: ScenarioVersion = {
    schemaVersion: 1,
    scenarioId,
    versionId: newVersionId,
    revision: 1,
    parentVersionId: null,
    savedAt: context.now,
    nameAtSave: name,
    duplicationOrigin: { sourceScenarioId: source.scenarioId, sourceVersionId: source.versionId, mode: "full-copy" },
    snapshot: {
      scenario: cloneScenario(source.snapshot.scenario, scenarioId),
      pilotContext: { ...source.snapshot.pilotContext },
      sources: { ...source.snapshot.sources }
    }
  };
  const committed = commit(
    catalog,
    [...catalog.families, { scenarioId, currentName: name, createdAt: context.now, versionIds: [newVersionId] }],
    [...catalog.versions, version]
  );
  return committed.ok ? { ok: true, catalog: committed.catalog, version } : committed;
}

/** Delete a family and all of its versions. No tombstone is kept. */
export function deleteScenario(catalog: ScenarioCatalogV1, scenarioId: string): LibraryOutcome<{ catalog: ScenarioCatalogV1 }> {
  if (!catalog.families.some(family => family.scenarioId === scenarioId)) return { ok: false, reason: "That saved scenario no longer exists." };
  return commit(
    catalog,
    catalog.families.filter(family => family.scenarioId !== scenarioId),
    catalog.versions.filter(version => version.scenarioId !== scenarioId)
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
}

function hasExactKeys(value: Record<string, unknown>, required: readonly string[], optional: readonly string[] = []): boolean {
  const keys = Object.keys(value);
  return required.every(key => keys.includes(key)) && keys.every(key => required.includes(key) || optional.includes(key));
}

const isNonEmptyString = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 512;

function validPilotContext(value: unknown): value is PilotContextReference {
  if (!isPlainObject(value)) return false;
  if (value.state === "selected") return hasExactKeys(value, ["state", "artifactVersion", "indicatorId"]) && isNonEmptyString(value.artifactVersion) && isNonEmptyString(value.indicatorId);
  if (value.state === "none") return hasExactKeys(value, ["state", "artifactVersion"]) && isNonEmptyString(value.artifactVersion);
  return value.state === "unavailable" && hasExactKeys(value, ["state", "artifactVersion"]) && value.artifactVersion === null;
}

function versionProblem(value: unknown): string | null {
  if (!isPlainObject(value) || !hasExactKeys(value, [
    "schemaVersion", "scenarioId", "versionId", "revision", "parentVersionId", "savedAt", "nameAtSave", "snapshot"
  ], ["duplicationOrigin"])) return "a version has unexpected fields";
  if (value.schemaVersion !== 1) return "a version uses an unsupported schema";
  if (typeof value.scenarioId !== "string" || !SCENARIO_ID.test(value.scenarioId)) return "a version has a malformed scenario id";
  if (typeof value.versionId !== "string" || !VERSION_ID.test(value.versionId)) return "a version has a malformed version id";
  if (!Number.isInteger(value.revision) || (value.revision as number) < 1) return "a version has an invalid revision";
  if (value.parentVersionId !== null && (typeof value.parentVersionId !== "string" || !VERSION_ID.test(value.parentVersionId))) return "a version has a malformed parent id";
  if (typeof value.savedAt !== "string" || !ISO_UTC.test(value.savedAt) || Number.isNaN(Date.parse(value.savedAt))) return "a version has an invalid save time";
  if (typeof value.nameAtSave !== "string" || !normalizeScenarioName(value.nameAtSave).ok) return "a version has an invalid name";
  if (value.duplicationOrigin !== undefined) {
    const origin = value.duplicationOrigin;
    if (!isPlainObject(origin) || !hasExactKeys(origin, ["sourceScenarioId", "sourceVersionId", "mode"]) ||
        typeof origin.sourceScenarioId !== "string" || !SCENARIO_ID.test(origin.sourceScenarioId) ||
        typeof origin.sourceVersionId !== "string" || !VERSION_ID.test(origin.sourceVersionId) || origin.mode !== "full-copy") {
      return "a version has an invalid duplication record";
    }
  }
  const snapshot = value.snapshot;
  if (!isPlainObject(snapshot) || !hasExactKeys(snapshot, ["scenario", "pilotContext", "sources"])) return "a version snapshot has unexpected fields";
  const scenario = snapshot.scenario;
  if (!isPlainObject(scenario) || !hasExactKeys(scenario, SCENARIO_KEYS)) return "a saved scenario has unexpected fields";
  if (!Array.isArray(scenario.assumption_refs) || !scenario.assumption_refs.every(ref => typeof ref === "string")) return "a saved scenario has invalid assumption references";
  if (scenario.scenario_id !== value.scenarioId) return "a saved scenario is bound to a different id";
  const problem = scenarioProblem(scenario as unknown as Scenario);
  if (problem) return `a saved scenario is no longer valid (${problem})`;
  if (!validPilotContext(snapshot.pilotContext)) return "a version has an invalid local-context reference";
  const sources = snapshot.sources;
  if (!isPlainObject(sources) || !hasExactKeys(sources, [
    "planningAssumptionsVersion", "calculationContractVersion", "nationalArtifactVersion", "nationalCodeCommit", "localArtifactVersion"
  ])) return "a version has unexpected source fields";
  if (![sources.planningAssumptionsVersion, sources.calculationContractVersion, sources.nationalArtifactVersion, sources.nationalCodeCommit].every(isNonEmptyString)) {
    return "a version has an empty source identity";
  }
  if (sources.localArtifactVersion !== null && !isNonEmptyString(sources.localArtifactVersion)) return "a version has an invalid local artifact identity";
  if (sources.planningAssumptionsVersion !== scenario.artifact_version) return "a version's planning-assumption identity does not match its scenario";
  return null;
}

/** Strict validation of untrusted catalog data (for example, parsed browser storage). */
export function validateCatalog(value: unknown): LibraryOutcome<{ catalog: ScenarioCatalogV1 }> {
  const fail = (reason: string) => ({ ok: false as const, reason: `Saved library ignored: ${reason}.` });
  if (!isPlainObject(value) || !hasExactKeys(value, ["catalogSchemaVersion", "catalogRevision", "families", "versions"])) return fail("it has unexpected fields");
  if (value.catalogSchemaVersion !== 1) return fail("it uses an unsupported schema version");
  if (!Number.isInteger(value.catalogRevision) || (value.catalogRevision as number) < 0) return fail("its revision counter is invalid");
  if (!Array.isArray(value.families) || !Array.isArray(value.versions)) return fail("its lists are malformed");
  if (value.families.length > SCENARIO_LIBRARY_LIMITS.families || value.versions.length > SCENARIO_LIBRARY_LIMITS.versionsTotal) return fail("it exceeds the library limits");

  const versions = new Map<string, ScenarioVersion>();
  for (const candidate of value.versions) {
    const problem = versionProblem(candidate);
    if (problem) return fail(problem);
    const version = candidate as ScenarioVersion;
    if (versions.has(version.versionId)) return fail("two versions share an id");
    versions.set(version.versionId, version);
  }
  const familyIds = new Set<string>();
  const claimed = new Set<string>();
  for (const candidate of value.families) {
    if (!isPlainObject(candidate) || !hasExactKeys(candidate, ["scenarioId", "currentName", "createdAt", "versionIds"])) return fail("a scenario has unexpected fields");
    if (typeof candidate.scenarioId !== "string" || !SCENARIO_ID.test(candidate.scenarioId) || familyIds.has(candidate.scenarioId)) return fail("a scenario id is malformed or repeated");
    familyIds.add(candidate.scenarioId);
    if (typeof candidate.currentName !== "string" || !normalizeScenarioName(candidate.currentName).ok) return fail("a scenario has an invalid name");
    if (typeof candidate.createdAt !== "string" || !ISO_UTC.test(candidate.createdAt)) return fail("a scenario has an invalid creation time");
    const ids = candidate.versionIds;
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > SCENARIO_LIBRARY_LIMITS.versionsPerFamily) return fail("a scenario has an invalid version list");
    for (const [index, id] of ids.entries()) {
      const version = typeof id === "string" ? versions.get(id) : undefined;
      if (!version || version.scenarioId !== candidate.scenarioId || claimed.has(version.versionId)) return fail("a scenario lists a version it does not own");
      claimed.add(version.versionId);
      // Revisions are sequential and each version's parent is the one saved before it (or a duplicate's root).
      if (version.revision !== index + 1) return fail("a scenario's revisions are out of sequence");
      const expectedParent = index === 0 ? null : (ids[index - 1] as string);
      if (version.parentVersionId !== expectedParent) return fail("a version's parent is inconsistent");
    }
  }
  if (claimed.size !== versions.size) return fail("it contains a version with no scenario");
  const catalog = value as unknown as ScenarioCatalogV1;
  if (catalogBytes(catalog) > SCENARIO_LIBRARY_LIMITS.catalogBytes) return fail("it exceeds the size limit");
  return { ok: true, catalog };
}

export interface RestoreEnvironment {
  /** Version of the local-context artifact loaded now, or null when unavailable. */
  localArtifactVersion: string | null;
  /** Indicator ids that may currently be attached to Strategy Lab. */
  selectableIndicatorIds: ReadonlySet<string>;
}

export interface RestorePlan {
  scenario: Scenario;
  result: ScenarioResult;
  /** Indicator to re-attach, or null with the reason it could not be. */
  pilotIndicatorId: string | null;
  pilotContextNote: string | null;
}

/**
 * Decide whether and how a saved version can become the applied scenario. Activation is blocked on
 * a calculation-contract mismatch; a local-context reference that no longer resolves is dropped
 * with a stated reason rather than silently substituted.
 */
export function planRestore(catalog: ScenarioCatalogV1, versionId: string, environment: RestoreEnvironment): LibraryOutcome<{ plan: RestorePlan }> {
  const version = catalog.versions.find(candidate => candidate.versionId === versionId);
  if (!version) return { ok: false, reason: "That saved version no longer exists." };
  if (version.snapshot.sources.calculationContractVersion !== SCENARIO_CALCULATION_CONTRACT_VERSION) {
    return { ok: false, reason: "This version was saved under a different planning-calculation contract and cannot be activated." };
  }
  const scenario = cloneScenario(version.snapshot.scenario, version.scenarioId);
  const problem = scenarioProblem(scenario);
  if (problem) return { ok: false, reason: problem };
  const reference = version.snapshot.pilotContext;
  let pilotIndicatorId: string | null = null;
  let pilotContextNote: string | null = null;
  if (reference.state === "selected") {
    if (reference.artifactVersion !== environment.localArtifactVersion) {
      pilotContextNote = "The attached local indicator was not restored: it belongs to a different local-context release.";
    } else if (!environment.selectableIndicatorIds.has(reference.indicatorId)) {
      pilotContextNote = "The attached local indicator was not restored: it is no longer available.";
    } else {
      pilotIndicatorId = reference.indicatorId;
    }
  }
  return { ok: true, plan: { scenario, result: calculateScenario(scenario), pilotIndicatorId, pilotContextNote } };
}

/** True when the applied scenario's inputs, pathway and mechanism equal a saved snapshot. */
export function matchesSnapshot(scenario: Scenario, version: ScenarioVersion): boolean {
  const saved = version.snapshot.scenario;
  return SCENARIO_INPUT_FIELDS.every(field => scenario[field] === saved[field]) &&
    scenario.target_pathway_step === saved.target_pathway_step && scenario.mechanism === saved.mechanism;
}

export interface ComparisonColumn {
  versionId: string;
  label: string;
  scenario: Scenario;
  /**
   * Outputs recomputed with the running engine, or null when the version was saved under a different
   * planning-calculation contract: the running arithmetic would not be the arithmetic it was saved for.
   */
  result: ScenarioResult | null;
  /** What the version was saved against, shown so each column keeps its assumption and evidence basis. */
  pilotContext: PilotContextReference;
  sources: ScenarioSourceIdentity;
}

export const MAX_COMPARED_VERSIONS = 3;

/** The local-context release loaded now, used only to resolve display labels for saved references. */
export interface LoadedLocalContextLabels {
  artifactVersion: string | null;
  labelFor: (indicatorId: string) => string | undefined;
}

/**
 * Display text for a saved version's local-context reference. A label is resolved only from the
 * release the version was saved against. When that release is not the one loaded now, the saved id
 * and release are shown instead, because the same id may name a different measure in another release.
 */
export function describeSavedPilotContext(reference: PilotContextReference, loaded: LoadedLocalContextLabels): string {
  if (reference.state === "none") return "None";
  if (reference.state === "unavailable") return "Local context was unavailable";
  if (reference.artifactVersion !== loaded.artifactVersion) {
    return `${reference.indicatorId} (saved from local-context release ${reference.artifactVersion}, not the one loaded now)`;
  }
  return loaded.labelFor(reference.indicatorId) ?? `${reference.indicatorId} (not in the loaded local-context release)`;
}

/**
 * Recompute up to three saved versions for side-by-side reading. No score, ranking or "best"
 * label is derived; the first selected version is only the reference for differences. Like
 * restore, a version saved under another calculation contract is never recomputed.
 */
export function buildSavedComparison(catalog: ScenarioCatalogV1, versionIds: readonly string[]): LibraryOutcome<{ columns: ComparisonColumn[] }> {
  if (versionIds.length < 2) return { ok: false, reason: "Select two or three saved versions to compare." };
  if (versionIds.length > MAX_COMPARED_VERSIONS) return { ok: false, reason: `Compare at most ${MAX_COMPARED_VERSIONS} versions at a time.` };
  const columns: ComparisonColumn[] = [];
  for (const versionId of versionIds) {
    const version = catalog.versions.find(candidate => candidate.versionId === versionId);
    if (!version) return { ok: false, reason: "A selected version no longer exists." };
    const family = catalog.families.find(candidate => candidate.scenarioId === version.scenarioId);
    const scenario = cloneScenario(version.snapshot.scenario, version.scenarioId);
    columns.push({
      versionId,
      label: `${family?.currentName ?? version.nameAtSave} · v${version.revision}`,
      scenario,
      result: version.snapshot.sources.calculationContractVersion === SCENARIO_CALCULATION_CONTRACT_VERSION
        ? calculateScenario(scenario)
        : null,
      pilotContext: { ...version.snapshot.pilotContext },
      sources: { ...version.snapshot.sources }
    });
  }
  return { ok: true, columns };
}
