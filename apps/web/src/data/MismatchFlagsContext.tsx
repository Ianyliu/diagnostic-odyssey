import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import {
  createFlag,
  resolveFlag,
  type FlagOutcome,
  type FlagReason,
  type FlagRoute,
  type FlagSessionFacts,
  type FlagTarget,
  type MismatchFlag
} from "./mismatchFlags";

interface MismatchFlagsState {
  readonly flags: readonly MismatchFlag[];
  /** False when the draft was refused; the form shows why. */
  readonly addFlag: (target: FlagTarget, reason: FlagReason, note: string) => boolean;
  readonly routeFlag: (flagId: string, route: FlagRoute) => void;
  readonly resolve: (flagId: string, outcome: FlagOutcome, facts: FlagSessionFacts) => void;
  readonly reopen: (flagId: string) => void;
  readonly remove: (flagId: string) => void;
}

const MismatchFlagsContext = createContext<MismatchFlagsState | null>(null);

const timestamp = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

/** Its own store, apart from evidence, scenario and request state. Lives in memory for this tab only. */
export function MismatchFlagsProvider({ children }: { children: ReactNode }) {
  const [flags, setFlags] = useState<readonly MismatchFlag[]>([]);
  const nextNumber = useRef(1);

  const value = useMemo<MismatchFlagsState>(() => {
    const change = (flagId: string, update: (flag: MismatchFlag) => MismatchFlag) =>
      setFlags(current => current.map(flag => flag.flag_id === flagId ? update(flag) : flag));
    return {
      flags,
      addFlag: (target, reason, note) => {
        const flag = createFlag(target, reason, note, `session.flag.${nextNumber.current}`, timestamp());
        if (!flag) return false;
        nextNumber.current += 1;
        setFlags(current => [...current, flag]);
        return true;
      },
      routeFlag: (flagId, route) => change(flagId, flag => ({ ...flag, route })),
      resolve: (flagId, outcome, facts) => change(flagId, flag => resolveFlag(flag, outcome, facts, timestamp()) ?? flag),
      reopen: flagId => change(flagId, flag => ({ ...flag, resolution: null })),
      remove: flagId => setFlags(current => current.filter(flag => flag.flag_id !== flagId))
    };
  }, [flags]);

  return <MismatchFlagsContext.Provider value={value}>{children}</MismatchFlagsContext.Provider>;
}

export function useMismatchFlags(): MismatchFlagsState {
  const value = useContext(MismatchFlagsContext);
  if (!value) throw new Error("useMismatchFlags must be used inside MismatchFlagsProvider");
  return value;
}
