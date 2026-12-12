import type { Scenario } from "@diagnostic-odyssey/contracts";
import {
  loadLibrary,
  persistLibrary,
  planRestore,
  saveAsNewScenario,
  saveNewVersion,
  storageForScope,
  type LoadedLibrary,
  type PilotContextReference,
  type SaveContext
} from "./app.ts";
import type { EvidenceState } from "./evidence.ts";
import { selectableLocalContext } from "./workspace.ts";

/**
 * Saved versions through the production scenario library, in its default "session" scope (this tab).
 * Simplification for the prototype: no device opt-in, rename, duplicate or comparison view.
 */
export const loadSessionLibrary = (): LoadedLibrary => loadLibrary(storageForScope("session"));

function secureRandomUUID(): (() => string) | null {
  const c = globalThis.crypto;
  return c && typeof c.randomUUID === "function" ? () => c.randomUUID() : null;
}

function saveContext(evidence: EvidenceState, scenario: Scenario, pilotIndicatorId: string | null): SaveContext {
  const localVersion = evidence.localContext?.manifest.artifact_version ?? null;
  const pilotContext: PilotContextReference = localVersion === null
    ? { state: "unavailable", artifactVersion: null }
    : pilotIndicatorId
      ? { state: "selected", artifactVersion: localVersion, indicatorId: pilotIndicatorId }
      : { state: "none", artifactVersion: localVersion };
  return {
    scenario,
    pilotContext,
    sources: {
      nationalArtifactVersion: evidence.bundle.manifest.artifact_version,
      nationalCodeCommit: evidence.bundle.manifest.code_commit,
      localArtifactVersion: localVersion
    },
    now: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    randomUUID: secureRandomUUID()
  };
}

export type VersionOutcome =
  | { ok: true; library: LoadedLibrary; message: string; activated?: Scenario }
  | { ok: false; message: string };

/** Write first; adopt the new catalog only when the write is confirmed (as ScenarioLibraryContext does). */
function commit(library: LoadedLibrary, catalog: LoadedLibrary["catalog"], message: string, activated?: Scenario): VersionOutcome {
  if (library.problem) return { ok: false, message: "The saved library in this tab could not be read and was left untouched." };
  const written = persistLibrary(storageForScope("session"), catalog, library.raw);
  if (written.status !== "saved") return { ok: false, message: `Not saved. ${written.reason}` };
  return { ok: true, library: { catalog, raw: JSON.stringify(catalog), problem: null }, message, ...(activated ? { activated } : {}) };
}

export function saveVersion(evidence: EvidenceState, library: LoadedLibrary, scenario: Scenario, pilotIndicatorId: string | null, name: string): VersionOutcome {
  const context = saveContext(evidence, scenario, pilotIndicatorId);
  const family = library.catalog.families.find(candidate => candidate.scenarioId === scenario.scenario_id);
  if (family) {
    const outcome = saveNewVersion(library.catalog, family.scenarioId, context);
    return outcome.ok ? commit(library, outcome.catalog, `Saved version ${outcome.version.revision} of "${family.currentName}" in this tab.`) : { ok: false, message: outcome.reason };
  }
  const outcome = saveAsNewScenario(library.catalog, name, context);
  return outcome.ok
    ? commit(library, outcome.catalog, `Saved "${outcome.version.nameAtSave}" in this tab.`, outcome.activatedScenario)
    : { ok: false, message: outcome.reason };
}

export function restoreVersion(evidence: EvidenceState, library: LoadedLibrary, versionId: string) {
  return planRestore(library.catalog, versionId, {
    localArtifactVersion: evidence.localContext?.manifest.artifact_version ?? null,
    selectableIndicatorIds: new Set(selectableLocalContext(evidence).map(record => record.indicator_id))
  });
}
