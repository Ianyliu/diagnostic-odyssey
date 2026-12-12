import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import {
  createWorkspace,
  evaluate,
  loadCountyCandidateFlagged,
  loadEvidence,
  tryInput,
  type Evidence,
  type FlaggedCountyCandidate,
  type PilotNumericField,
  type ScenarioResult,
  type WorkspaceState
} from "@kit";

/** Which side of the seam a request slip was sent from: the evidence (left) or the plan (right). */
export type SlipSide = "left" | "right";

interface Store {
  readonly evidence: Evidence;
  readonly county: FlaggedCountyCandidate;
  readonly state: WorkspaceState;
  /** Engine outputs for the applied scenario, which is always valid. */
  readonly result: ScenarioResult;
  readonly update: (change: (state: WorkspaceState) => WorkspaceState) => void;
  /** Apply one planning input if the result is a valid scenario; otherwise keep the plan and report why. */
  readonly setInput: (field: PilotNumericField, value: number) => void;
  readonly inputIssues: Readonly<Partial<Record<PilotNumericField, string>>>;
  /** The planning input whose writing line has keyboard focus; the diagram shows it on the matching handle. */
  readonly activeField: PilotNumericField | null;
  readonly setActiveField: (field: PilotNumericField | null) => void;
  readonly arrivals: Readonly<Record<string, SlipSide>>;
  readonly noteArrival: (requestId: string, side: SlipSide) => void;
}

const StoreContext = createContext<Store | null>(null);
const evidence = loadEvidence();
const county = loadCountyCandidateFlagged();

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<WorkspaceState>(() => createWorkspace(evidence));
  const [inputIssues, setInputIssues] = useState<Partial<Record<PilotNumericField, string>>>({});
  const [arrivals, setArrivals] = useState<Record<string, SlipSide>>({});
  const [activeField, setActiveField] = useState<PilotNumericField | null>(null);
  const lastResult = useRef<ScenarioResult | null>(null);

  const evaluation = evaluate(state.scenario);
  if (evaluation.ok) lastResult.current = evaluation.result;
  const result = lastResult.current;
  if (!result) throw new Error("The starting plan could not be calculated.");

  // The latest state, readable synchronously: a drag sends several edits between two renders.
  const latest = useRef(state);
  latest.current = state;

  const update = useCallback((change: (current: WorkspaceState) => WorkspaceState) => {
    const next = change(latest.current);
    latest.current = next;
    setState(next);
  }, []);

  const setInput = useCallback((field: PilotNumericField, value: number) => {
    const outcome = tryInput(latest.current.scenario, field, value);
    if (outcome.applied) {
      const next = { ...latest.current, scenario: outcome.scenario };
      latest.current = next;
      setState(next);
    }
    setInputIssues(issues => {
      const next = { ...issues };
      if (outcome.applied) delete next[field];
      else next[field] = outcome.issues.map(issue => issue.message).join("; ") || "not a valid value";
      return next;
    });
  }, []);

  const noteArrival = useCallback((requestId: string, side: SlipSide) => {
    setArrivals(current => ({ ...current, [requestId]: side }));
  }, []);

  const store = useMemo<Store>(
    () => ({ evidence, county, state, result, update, setInput, inputIssues, activeField, setActiveField, arrivals, noteArrival }),
    [state, result, update, setInput, inputIssues, activeField, arrivals, noteArrival]
  );
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore must be used inside StoreProvider");
  return store;
}
