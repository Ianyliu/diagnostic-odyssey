import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Estimate } from "@diagnostic-odyssey/contracts";
import { formatEstimateRange, formatIntervalLabel } from "../data/formatEstimateValue";
import "./InsightTools.css";

interface UncertaintyLensState {
  readonly on: boolean;
  readonly toggle: () => void;
}

const UncertaintyLensContext = createContext<UncertaintyLensState>({ on: false, toggle: () => {} });

/**
 * Uncertainty lens: one switch that makes every reviewed estimate lead with its published interval
 * and demotes the point value. It changes emphasis only. No number is recomputed, and estimates
 * without a published interval say so instead of showing a bare point.
 */
export function UncertaintyLensProvider({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (on) document.documentElement.dataset.uncertaintyLens = "on";
    else delete document.documentElement.dataset.uncertaintyLens;
    return () => { delete document.documentElement.dataset.uncertaintyLens; };
  }, [on]);
  const value = useMemo(() => ({ on, toggle: () => setOn(current => !current) }), [on]);
  return <UncertaintyLensContext.Provider value={value}>{children}</UncertaintyLensContext.Provider>;
}

export function useUncertaintyLens(): UncertaintyLensState {
  return useContext(UncertaintyLensContext);
}

export function UncertaintyLensToggle() {
  const { on, toggle } = useUncertaintyLens();
  return (
    <button
      type="button"
      className={"lens-toggle" + (on ? " is-on" : "")}
      aria-pressed={on}
      aria-label="Uncertainty lens"
      title="Show published intervals in place of point estimates"
      onClick={toggle}
    >
      <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
        <path d="M3 10h14" />
        <path d="M3 6.5v7M17 6.5v7" />
        <circle cx="10" cy="10" r="2.1" fill="currentColor" stroke="none" />
      </svg>
      <span>Uncertainty lens</span>
    </button>
  );
}

export function splitRangeUnit(range: string): [string, string | null] {
  const space = range.indexOf(" ");
  return space === -1 ? [range, null] : [range.slice(0, space), range.slice(space + 1)];
}

/**
 * A reviewed estimate's headline figure. With the lens off it renders `point` unchanged; with the
 * lens on it leads with the published interval and keeps the point as a caption.
 */
export function EstimateFigure({ estimate, point }: { estimate: Estimate; point: ReactNode }) {
  const { on } = useUncertaintyLens();
  if (!on || estimate.value === null) return <>{point}</>;
  const range = formatEstimateRange(estimate);
  if (range === null) {
    return (
      <span className="lens-figure">
        <span className="lens-point-only">{point}</span>
        <small className="lens-caption">No published interval</small>
      </span>
    );
  }
  // A range such as "13.5–41.5 hours/person/year" carries its unit after a space; keep the numbers
  // on one line at headline size and let the unit wrap beneath them.
  const [numbers, unit] = splitRangeUnit(range);
  return (
    <span className="lens-figure">
      <span className="lens-range">{numbers}</span>
      {unit && <small className="lens-unit">{unit}</small>}
      <small className="lens-caption">{formatIntervalLabel(estimate.interval_type)} · point estimate {point}</small>
    </span>
  );
}
