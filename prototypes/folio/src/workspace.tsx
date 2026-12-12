import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import {
  createWorkspace,
  evaluate,
  listLocalFigures,
  listNationalFigures,
  loadCountyCandidateFlagged,
  loadEvidence,
  type Evaluation,
  type Evidence,
  type FlaggedCountyCandidate,
  type LocalFigure,
  type NationalFigure,
  type WorkspaceState
} from "@kit";

export interface Workspace {
  readonly evidence: Evidence;
  readonly county: FlaggedCountyCandidate;
  readonly national: readonly NationalFigure[];
  readonly nationalById: ReadonlyMap<string, NationalFigure>;
  readonly local: readonly LocalFigure[];
  readonly localById: ReadonlyMap<string, LocalFigure>;
  readonly state: WorkspaceState;
  /** The latest state, for event handlers that fire between renders. */
  readonly current: () => WorkspaceState;
  readonly evaluation: Evaluation;
  readonly update: (change: (state: WorkspaceState) => WorkspaceState) => void;
  /** The figure whose full record is open in the margin, if any. */
  readonly pinned: string | null;
  readonly pin: (id: string | null) => void;
  /** True once the reader has changed something; turns on the change highlight. */
  readonly edited: boolean;
}

const WorkspaceContext = createContext<Workspace | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [evidence] = useState(loadEvidence);
  const [county] = useState(loadCountyCandidateFlagged);
  const [state, setState] = useState(() => createWorkspace(evidence));
  const [pinned, setPinned] = useState<string | null>(null);
  const [edited, setEdited] = useState(false);
  const latest = useRef(state);
  latest.current = state;

  const update = useCallback((change: (state: WorkspaceState) => WorkspaceState) => {
    latest.current = change(latest.current);
    setState(latest.current);
    setEdited(true);
  }, []);
  const current = useCallback(() => latest.current, []);
  const pin = useCallback((id: string | null) => setPinned(previous => (previous === id ? null : id)), []);

  const value = useMemo<Workspace>(() => {
    const national = listNationalFigures(evidence.bundle);
    const local = listLocalFigures(evidence.local);
    return {
      evidence,
      county,
      national,
      nationalById: new Map(national.map(entry => [entry.figure.id, entry])),
      local,
      localById: new Map(local.map(entry => [entry.figure.id, entry])),
      state,
      current,
      evaluation: evaluate(state.scenario),
      update,
      pinned,
      pin,
      edited
    };
  }, [evidence, county, state, current, update, pinned, pin, edited]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): Workspace {
  const workspace = useContext(WorkspaceContext);
  if (!workspace) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return workspace;
}
