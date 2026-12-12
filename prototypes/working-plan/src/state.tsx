import { createContext, useCallback, useContext, useMemo, useReducer, useState, type ReactNode } from "react";
import type { PlanningBrief } from "@diagnostic-odyssey/brief-core";
import type { ScenarioResult } from "@diagnostic-odyssey/contracts";
import { type LoadedLibrary } from "./model/app.ts";
import { loadEvidence, nationalFigures, type EvidenceState, type NationalFigure } from "./model/evidence.ts";
import {
  composeBrief,
  createWorkspace,
  pilotLocalContext,
  scenarioResultOf,
  workspaceReducer,
  type Workspace,
  type WorkspaceAction
} from "./model/workspace.ts";
import { loadSessionLibrary } from "./model/versions.ts";

interface Store {
  evidence: EvidenceState;
  figures: NationalFigure[];
  state: Workspace;
  dispatch: (action: WorkspaceAction) => void;
  result: ScenarioResult | null;
  brief: () => PlanningBrief;
  library: LoadedLibrary;
  setLibrary: (library: LoadedLibrary) => void;
  pilotIndicatorId: string | null;
}

const StoreContext = createContext<Store | null>(null);

type Loaded = { ok: true; evidence: EvidenceState; figures: NationalFigure[] } | { ok: false; error: string };

function load(): Loaded {
  try {
    const evidence = loadEvidence();
    return { ok: true, evidence, figures: nationalFigures(evidence.bundle) };
  } catch (cause) {
    return { ok: false, error: cause instanceof Error ? cause.message : String(cause) };
  }
}

const loaded = load();
export const loadFailure = loaded.ok ? null : loaded.error;

export function StoreProvider({ children }: { children: ReactNode }) {
  if (!loaded.ok) throw new Error(loaded.error);
  const { evidence, figures } = loaded;
  const reducer = useMemo(() => workspaceReducer(evidence), [evidence]);
  const [state, dispatch] = useReducer(reducer, evidence, createWorkspace);
  const [library, setLibrary] = useState<LoadedLibrary>(loadSessionLibrary);
  const result = useMemo(() => scenarioResultOf(state.scenario), [state.scenario]);
  // Composed on demand, like the production Brief: each call stamps the current instant.
  const brief = useCallback(() => composeBrief(evidence, state), [evidence, state]);
  const pilotIndicatorId = pilotLocalContext(evidence, state)?.indicator_id ?? null;
  const value = useMemo(
    () => ({ evidence, figures, state, dispatch, result, brief, library, setLibrary, pilotIndicatorId }),
    [evidence, figures, state, result, brief, library, pilotIndicatorId]
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore outside StoreProvider");
  return store;
}
