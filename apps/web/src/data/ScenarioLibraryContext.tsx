import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { Scenario } from "@diagnostic-odyssey/contracts";
import { useArtifact } from "./ArtifactContext";
import { isSelectableLocalContextRecord } from "./localContextSelection";
import { createPilotInputDraft } from "./pilotInputDraft";
import {
  deleteScenario,
  duplicateVersion,
  matchesSnapshot,
  planRestore,
  renameScenario,
  saveAsNewScenario,
  saveNewVersion,
  type LibraryOutcome,
  type PilotContextReference,
  type SaveContext,
  type ScenarioCatalogV1,
  type ScenarioFamily,
  type ScenarioVersion
} from "./scenarioLibrary";
import {
  loadLibrary,
  loadScopePreference,
  persistLibrary,
  SCENARIO_LIBRARY_STORAGE_KEY,
  storageForScope,
  storeScopePreference,
  type LibraryScope
} from "./scenarioLibraryStorage";

export interface ActionResult {
  readonly ok: boolean;
  readonly message: string;
}

interface ScenarioLibraryState {
  readonly catalog: ScenarioCatalogV1;
  readonly scope: LibraryScope;
  /** Set when stored data for the current scope existed but could not be used. */
  readonly loadProblem: string | null;
  /** The saved family the applied scenario belongs to, if any. */
  readonly linkedFamily: ScenarioFamily | null;
  readonly linkedVersion: ScenarioVersion | null;
  /** True when the applied scenario differs from its saved or restored version. */
  readonly hasUnsavedChanges: boolean;
  readonly saveAsNew: (name: string) => Promise<ActionResult>;
  readonly saveVersion: () => Promise<ActionResult>;
  readonly rename: (scenarioId: string, name: string) => Promise<ActionResult>;
  readonly duplicate: (versionId: string) => Promise<ActionResult>;
  readonly remove: (scenarioId: string) => Promise<ActionResult>;
  readonly restore: (versionId: string) => ActionResult;
  readonly changeScope: (scope: LibraryScope) => void;
}

const ScenarioLibraryContext = createContext<ScenarioLibraryState | null>(null);

function secureRandomUUID(): (() => string) | null {
  const source = globalThis.crypto;
  return source && typeof source.randomUUID === "function" ? () => source.randomUUID() : null;
}

/**
 * Saved scenario library for the workspace (issue #32). Nothing is saved, versioned or restored
 * except by an explicit analyst action, and a change is applied only after the browser confirms
 * the write: a refused or unconfirmed write leaves both the library and the workspace as they were.
 */
export function ScenarioLibraryProvider({ children }: { children: ReactNode }) {
  const {
    bundle,
    localContext,
    scenario,
    setScenario,
    setPilotInputDraft,
    pilotLocalContextId,
    setPilotLocalContext,
    clearPilotLocalContext
  } = useArtifact();

  const [scope, setScope] = useState<LibraryScope>(() => loadScopePreference(storageForScope("device")));
  const [library, setLibrary] = useState(() => loadLibrary(storageForScope(scope)));
  const [appliedVersionId, setAppliedVersionId] = useState<string | null>(null);
  const writePending = useRef(false);
  const catalog = library.catalog;

  const linkedVersion = scenario
    ? catalog.versions.find(version => version.scenarioId === scenario.scenario_id && version.versionId === appliedVersionId) ?? null
    : null;
  const linkedFamily = linkedVersion
    ? catalog.families.find(family => family.scenarioId === linkedVersion.scenarioId) ?? null
    : null;
  const localVersion = localContext?.manifest.artifact_version ?? null;
  const savedContext = linkedVersion?.snapshot.pilotContext;
  const savedIndicatorId = savedContext?.state === "selected" ? savedContext.indicatorId : null;
  const hasUnsavedChanges = Boolean(scenario && linkedVersion && (
    !matchesSnapshot(scenario, linkedVersion) || savedContext?.artifactVersion !== localVersion || savedIndicatorId !== pilotLocalContextId
  ));

  const saveContext = useCallback((): SaveContext | null => {
    if (!scenario || !bundle) return null;
    const pilotContext: PilotContextReference = localVersion === null
      ? { state: "unavailable", artifactVersion: null }
      : pilotLocalContextId
        ? { state: "selected", artifactVersion: localVersion, indicatorId: pilotLocalContextId }
        : { state: "none", artifactVersion: localVersion };
    return {
      scenario,
      pilotContext,
      sources: {
        nationalArtifactVersion: bundle.manifest.artifact_version,
        nationalCodeCommit: bundle.manifest.code_commit,
        localArtifactVersion: localVersion
      },
      now: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
      randomUUID: secureRandomUUID()
    };
  }, [scenario, bundle, localVersion, pilotLocalContextId]);

  /** Write first; adopt the new catalog only when the write is confirmed. */
  const commit = useCallback(async <T extends { catalog: ScenarioCatalogV1 }>(
    outcome: LibraryOutcome<T>,
    success: string,
    afterWrite?: (value: T) => void
  ): Promise<ActionResult> => {
    if (!outcome.ok) return { ok: false, message: outcome.reason };
    if (library.problem) return { ok: false, message: "The existing library could not be read and was preserved. Use the other storage scope to start a new library." };
    if (writePending.current) return { ok: false, message: "A save is already in progress." };
    const storage = storageForScope(scope);
    const write = (): ActionResult => {
      const written = persistLibrary(storage, outcome.catalog, library.raw);
      if (written.status === "stale") setLibrary(loadLibrary(storage));
      if (written.status !== "saved") {
        return {
          ok: false,
          message: written.status === "uncertain"
            ? `Not confirmed. ${written.reason} Reload to see what this browser actually holds.`
            : `Not saved. ${written.reason}`
        };
      }
      setLibrary({ catalog: outcome.catalog, raw: JSON.stringify(outcome.catalog), problem: null });
      afterWrite?.(outcome);
      return { ok: true, message: success };
    };
    writePending.current = true;
    try {
      // Keep the read/compare/write together across tabs where Web Locks are available.
      if (scope === "device" && navigator.locks) {
        return await navigator.locks.request(SCENARIO_LIBRARY_STORAGE_KEY, { ifAvailable: true }, lock =>
          lock ? write() : { ok: false, message: "Another tab is saving. Try again in a moment." }
        );
      }
      return write();
    } catch {
      return { ok: false, message: "Could not complete the save in this browser. Check the library before retrying." };
    } finally {
      writePending.current = false;
    }
  }, [scope, library.raw, library.problem]);

  const activate = useCallback((next: Scenario) => {
    setScenario(next);
    setPilotInputDraft(createPilotInputDraft(next));
  }, [setScenario, setPilotInputDraft]);

  const value = useMemo<ScenarioLibraryState>(() => ({
    catalog,
    scope,
    loadProblem: library.problem,
    linkedFamily,
    linkedVersion,
    hasUnsavedChanges,
    saveAsNew: async name => {
      const context = saveContext();
      if (!context) return { ok: false, message: "There is no valid applied scenario to save." };
      return commit(saveAsNewScenario(catalog, name, context), "Saved as a new scenario.", outcome => {
        setAppliedVersionId(outcome.version.versionId);
        activate(outcome.activatedScenario);
      });
    },
    saveVersion: async () => {
      const context = saveContext();
      if (!context || !linkedFamily) return { ok: false, message: "Save this scenario as new first." };
      if (!hasUnsavedChanges) return { ok: false, message: "Nothing has changed since the last saved version." };
      return commit(
        saveNewVersion(catalog, linkedFamily.scenarioId, context),
        `Saved version ${linkedFamily.versionIds.length + 1} of ${linkedFamily.currentName}.`,
        outcome => setAppliedVersionId(outcome.version.versionId)
      );
    },
    rename: (scenarioId, name) => commit(renameScenario(catalog, scenarioId, name), "Renamed."),
    duplicate: versionId => {
      const context = saveContext();
      return commit(
        duplicateVersion(catalog, versionId, { now: context?.now ?? new Date().toISOString().replace(/\.\d{3}Z$/, "Z"), randomUUID: secureRandomUUID() }),
        "Duplicated into a new scenario. The applied workspace is unchanged."
      );
    },
    remove: scenarioId => commit(
      deleteScenario(catalog, scenarioId),
      scenario?.scenario_id === scenarioId
        ? "Deleted. The applied assumptions are unchanged and are now unsaved."
        : "Deleted."
    ),
    restore: versionId => {
      if (writePending.current) return { ok: false, message: "Finish saving before restoring another version." };
      const selectable = new Set((localContext?.indicators ?? []).filter(isSelectableLocalContextRecord).map(record => record.indicator_id));
      const planned = planRestore(catalog, versionId, {
        localArtifactVersion: localContext?.manifest.artifact_version ?? null,
        selectableIndicatorIds: selectable
      });
      if (!planned.ok) return { ok: false, message: planned.reason };
      setAppliedVersionId(versionId);
      activate(planned.plan.scenario);
      if (planned.plan.pilotIndicatorId) setPilotLocalContext(planned.plan.pilotIndicatorId);
      else clearPilotLocalContext();
      return { ok: true, message: `Restored. Results were recalculated from the saved inputs.${planned.plan.pilotContextNote ? ` ${planned.plan.pilotContextNote}` : ""}` };
    },
    changeScope: next => {
      if (next === scope || writePending.current) return;
      storeScopePreference(storageForScope("device"), next);
      setScope(next);
      setAppliedVersionId(null);
      // Scopes are independent libraries: switching never copies, moves or merges anything.
      setLibrary(loadLibrary(storageForScope(next)));
    }
  }), [
    catalog, scope, library.problem, linkedFamily, linkedVersion, hasUnsavedChanges, saveContext, commit, activate,
    scenario, localContext, setPilotLocalContext, clearPilotLocalContext
  ]);

  return <ScenarioLibraryContext.Provider value={value}>{children}</ScenarioLibraryContext.Provider>;
}

export function useScenarioLibrary(): ScenarioLibraryState {
  const value = useContext(ScenarioLibraryContext);
  if (!value) throw new Error("useScenarioLibrary must be used inside ScenarioLibraryProvider");
  return value;
}
