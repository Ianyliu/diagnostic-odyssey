import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { formatPilotInputHelper, type PilotNumericField } from "../model/app.ts";
import type { NationalFigure } from "../model/evidence.ts";
import { draftEvaluation } from "../model/workspace.ts";
import { hrefFor } from "../router.ts";
import { useStore } from "../state.tsx";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A short, causal-free emphasis when a value changes (Web Animations API; respects reduced motion). */
function useChangePulse<T extends HTMLElement>(value: string) {
  const ref = useRef<T>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!ref.current || reducedMotion() || typeof ref.current.animate !== "function") return;
    ref.current.animate([{ transform: "translateY(-3px)", opacity: 0.35 }, { transform: "none", opacity: 1 }], { duration: 320, easing: "cubic-bezier(0.2, 0.7, 0.1, 1)" });
  }, [value]);
  return ref;
}

/* ------------------------------------------------------------------ dialog shell ----------- */

/**
 * `request` changes on every open request, so a request that arrives in the same batch as a native
 * close (Escape, then a key) still re-runs the effect and reopens the dialog.
 */
export function CardDialog({ open, request = 0, onClose, labelledBy, children, className = "card-dialog" }: { open: boolean; request?: number; onClose: () => void; labelledBy: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open, request]);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={labelledBy}
      onClose={onClose}
      onCancel={onClose}
      onClick={event => { if (event.target === ref.current) onClose(); }}
    >
      {open ? children : null}
    </dialog>
  );
}

/* ------------------------------------------------------------------ black print: evidence -- */

export function EvidenceCard({ figure, open, request, onClose, resisted }: { figure: NationalFigure; open: boolean; request: number; onClose: () => void; resisted: boolean }) {
  const titleId = useId();
  return (
    <CardDialog open={open} request={request} onClose={onClose} labelledBy={titleId}>
      <div className="ev-card">
        <p className="kicker">Reviewed national estimate · MEPS 2024 · {figure.domainLabel}</p>
        <h2 id={titleId} className="serif">{figure.plain}</h2>
        <p><span className="big">{figure.figure}</span> <span className="muted">{figure.unitPhrase}</span></p>
        <p className="mono small muted">{figure.intervalText}</p>
        <p className="small muted">{figure.estimate.universe}. {figure.caution ?? ""}</p>
        <div className="locked" role="note">
          <span className="lock" aria-hidden="true" />
          <span>{resisted ? "This number is reviewed evidence, so it does not move. " : ""}Cite it; don't change it. The numbers in your colour are the ones you set.</span>
        </div>
        <div className="ev-card-actions">
          <a className="btn btn-quiet btn-small" href={hrefFor("known", `f=${encodeURIComponent(figure.id)}`)} onClick={onClose}>Source, interval and quoting rules</a>
          <button type="button" className="btn btn-solid btn-small" onClick={onClose}>Close</button>
        </div>
      </div>
    </CardDialog>
  );
}

const EDIT_KEYS = /^(?:[0-9.+-]|Backspace|Delete|ArrowUp|ArrowDown)$/;

/** Reviewed evidence. It opens its source, and any attempt to drag or type into it is refused. */
export function Ink({ figure, note, showUnit = false }: { figure: NationalFigure; note?: number; showUnit?: boolean }) {
  const [open, setOpenState] = useState(false);
  // Monotonic: every open request is a new value, even if a close was batched with it.
  const [request, setRequest] = useState(0);
  const setOpen = (next: boolean) => { setOpenState(next); if (next) setRequest(current => current + 1); };
  const [resisted, setResisted] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const press = useRef<{ x: number; moved: boolean } | null>(null);

  const resist = () => {
    setResisted(true);
    const element = ref.current;
    if (!element || reducedMotion() || typeof element.animate !== "function") return;
    element.animate(
      [{ transform: "translateX(0)" }, { transform: "translateX(-3px)" }, { transform: "translateX(3px)" }, { transform: "translateX(-2px)" }, { transform: "translateX(0)" }],
      { duration: 300, easing: "ease-out" }
    );
  };
  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    press.current = { x: event.clientX, moved: false };
    if (event.pointerType === "mouse") event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const current = press.current;
    if (current && !current.moved && Math.abs(event.clientX - current.x) > 6) { current.moved = true; resist(); }
  };
  const onPointerUp = () => { if (press.current?.moved) setOpen(true); press.current = null; };
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (EDIT_KEYS.test(event.key)) { event.preventDefault(); resist(); setOpen(true); }
  };
  return (
    <>
      <button
        ref={ref}
        type="button"
        className={`m-ink${resisted ? " is-resisting" : ""}`}
        data-evidence=""
        aria-haspopup="dialog"
        aria-label={`${figure.valueText}, ${figure.intervalText}. ${figure.plain}. Reviewed national evidence: opens its source.`}
        onClick={() => { if (!press.current?.moved) setOpen(true); }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { press.current = null; }}
        onKeyDown={onKeyDown}
      >
        <span data-fact={figure.id}>{figure.figure}</span>
        {showUnit ? <span className="unit"> {figure.unitPhrase}</span> : null}
        {note ? <sup aria-hidden="true">{note}</sup> : null}
      </button>
      <EvidenceCard figure={figure} open={open} request={request} onClose={() => { setOpen(false); setResisted(false); }} resisted={resisted} />
    </>
  );
}

/* ------------------------------------------------------------------ your colour: assumptions */

interface FieldSpec { min: number; max: number; step: number; big: number; label: string; show: (value: number) => string }

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const count = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** Scrub and keyboard bounds are interface conveniences only; production validation decides what applies. */
export const FIELD_SPECS: Record<PilotNumericField, FieldSpec> = {
  eligible_population: { min: 0, max: 60000, step: 500, big: 2500, label: "Potentially eligible adults", show: value => count.format(value) },
  reach: { min: 0, max: 100, step: 1, big: 5, label: "Intended reach (percent)", show: value => `${count.format(value)}%` },
  capacity: { min: 0, max: 20000, step: 100, big: 500, label: "Program capacity (participants)", show: value => count.format(value) },
  baseline_window_months: { min: 0, max: 36, step: 1, big: 3, label: "Baseline recognition window (months)", show: value => count.format(value) },
  alternative_window_months: { min: 0, max: 36, step: 1, big: 3, label: "Planning recognition window (months)", show: value => count.format(value) },
  horizon_months: { min: 1, max: 60, step: 1, big: 6, label: "Planning horizon (months)", show: value => count.format(value) },
  fixed_cost: { min: 0, max: 5000000, step: 10000, big: 50000, label: "Fixed program cost (USD)", show: value => money.format(value) },
  per_participant_cost: { min: 0, max: 5000, step: 25, big: 100, label: "Cost per participant (USD)", show: value => money.format(value) }
};

const parse = (raw: string): number | null => {
  const trimmed = raw.trim();
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
};
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const snap = (value: number, step: number) => Math.round(value / step) * step;

export function PencilEditor({ field, open, onClose }: { field: PilotNumericField; open: boolean; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const spec = FIELD_SPECS[field];
  const titleId = useId();
  const raw = state.draft[field];
  const value = parse(raw);
  const error = draftEvaluation(state).errors[field] ?? null;
  const set = (next: number) => dispatch({ type: "draft", field, raw: String(Number(next.toFixed(4))) });
  const helper = formatPilotInputHelper(field, raw);
  return (
    <CardDialog open={open} onClose={onClose} labelledBy={titleId} className="editor">
      <form method="dialog" className="editor-card" onSubmit={onClose}>
        <p className="kicker">Your assumption · not evidence</p>
        <h2 id={titleId}>{spec.label}</h2>
        <div className="editor-row">
          <button type="button" className="step" aria-label={`Decrease ${spec.label}`} onClick={() => set(clamp((value ?? 0) - spec.step, spec.min, spec.max))}>−</button>
          <input
            type="text"
            inputMode="decimal"
            aria-label={spec.label}
            aria-invalid={error ? true : undefined}
            value={raw}
            onChange={event => dispatch({ type: "draft", field, raw: event.target.value })}
          />
          <button type="button" className="step" aria-label={`Increase ${spec.label}`} onClick={() => set(clamp((value ?? 0) + spec.step, spec.min, spec.max))}>+</button>
        </div>
        <input
          type="range"
          aria-label={`${spec.label} slider`}
          min={spec.min}
          max={spec.max}
          step={spec.step}
          value={clamp(value ?? spec.min, spec.min, spec.max)}
          onChange={event => set(Number(event.target.value))}
        />
        {error ? <p className="err" role="alert">{error}</p> : <p className="hint">{helper ?? " "}</p>}
        <p className="hint">Checked by the production planning validator. Invalid drafts are not applied.</p>
        <button type="submit" className="btn btn-solid">Done</button>
      </form>
    </CardDialog>
  );
}

/** An assumption you set: keyboard spinbutton, drag to scrub, click or Enter for the editor. */
export function Pencil({ field, label }: { field: PilotNumericField; label?: string }) {
  const { state, dispatch } = useStore();
  const spec = FIELD_SPECS[field];
  const raw = state.draft[field];
  const value = parse(raw);
  const error = draftEvaluation(state).errors[field] ?? null;
  const [editing, setEditing] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const drag = useRef<{ x: number; start: number; moved: boolean } | null>(null);
  const shown = value === null ? raw || "—" : spec.show(value);
  const ref = useChangePulse<HTMLSpanElement>(shown);
  const max = field === "alternative_window_months" ? parse(state.draft.baseline_window_months) ?? spec.max : spec.max;

  const set = (next: number) => dispatch({ type: "draft", field, raw: String(Number(next.toFixed(4))) });
  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    const base = value ?? spec.min;
    const moves: Record<string, number> = { ArrowUp: spec.step, ArrowRight: spec.step, ArrowDown: -spec.step, ArrowLeft: -spec.step, PageUp: spec.big, PageDown: -spec.big };
    if (event.key in moves) { event.preventDefault(); set(clamp(snap(base, spec.step) + (moves[event.key] ?? 0), spec.min, max)); }
    else if (event.key === "Home") { event.preventDefault(); set(spec.min); }
    else if (event.key === "End") { event.preventDefault(); set(max); }
    else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setEditing(true); }
  };
  const onPointerDown = (event: PointerEvent<HTMLSpanElement>) => {
    if (event.button !== 0) return;
    drag.current = { x: event.clientX, start: value ?? spec.min, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLSpanElement>) => {
    const current = drag.current;
    if (!current) return;
    const dx = event.clientX - current.x;
    if (!current.moved && Math.abs(dx) < 4) return;
    if (!current.moved) { current.moved = true; setScrubbing(true); }
    set(clamp(snap(current.start, spec.step) + Math.round(dx / 7) * spec.step, spec.min, max));
  };
  const onPointerUp = () => {
    const current = drag.current;
    drag.current = null;
    setScrubbing(false);
    if (current && !current.moved) setEditing(true);
  };
  return (
    <>
      <span
        ref={ref}
        role="spinbutton"
        tabIndex={0}
        className={`m-pencil${scrubbing ? " is-scrubbing" : ""}${error ? " has-error" : ""}`}
        aria-label={`${label ?? spec.label}: your assumption`}
        aria-valuenow={value ?? undefined}
        aria-valuemin={spec.min}
        aria-valuemax={max}
        aria-valuetext={error ? `${shown}, not applied: ${error}` : shown}
        aria-invalid={error ? true : undefined}
        data-assumption={field}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { drag.current = null; setScrubbing(false); }}
      >
        {shown}
      </span>
      <PencilEditor field={field} open={editing} onClose={() => setEditing(false)} />
    </>
  );
}

/* ------------------------------------------------------------------ your colour: results --- */

/** A result worked out from your assumptions by the scenario engine. Shows its working on hover or focus. */
export function Result({ fact, text, working }: { fact: string; text: string; working: string }) {
  const id = useId();
  const ref = useChangePulse<HTMLSpanElement>(text);
  return (
    <span className="m-result" tabIndex={0} aria-describedby={id} data-result="">
      <span ref={ref} data-fact={fact}>{text}</span>
      <span className="working" role="tooltip" id={id}>Worked out by the planning engine from your assumptions: {working}.</span>
    </span>
  );
}

/* ------------------------------------------------------------------ blank: not known ------- */

export function Blank({ label = "not known", title, why, fill, asked = false }: { label?: string; title: string; why: string; fill?: string; asked?: boolean }) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  return (
    <>
      <button type="button" className={`m-blank${asked ? " is-asked" : ""}`} aria-haspopup="dialog" data-blank="" onClick={() => setOpen(true)}>
        {label}
      </button>
      <CardDialog open={open} onClose={() => setOpen(false)} labelledBy={titleId}>
        <div className="ev-card is-blank">
          <p className="kicker">Unknown · left blank on purpose</p>
          <h2 id={titleId} className="serif">{title}</h2>
          <p>{why}</p>
          {fill ? <p className="small muted"><b>What would fill it:</b> {fill}</p> : null}
          <div className="ev-card-actions">
            <a className="btn btn-quiet btn-small" href={hrefFor("unknown")} onClick={() => setOpen(false)}>Everything still unknown</a>
            <button type="button" className="btn btn-solid btn-small" onClick={() => setOpen(false)}>Close</button>
          </div>
        </div>
      </CardDialog>
    </>
  );
}

export function Legend() {
  return (
    <div className="legend" aria-label="How to read this page">
      <span><span className="sample-ink">6.8M</span> reviewed evidence: cite it</span>
      <span><span className="sample-you">25%</span> your assumption: change it</span>
      <span><span className="sample-result">= 3,000</span> worked out from your assumptions</span>
      <span><span className="sample-blank" aria-hidden="true" /> not known: ask for it</span>
    </div>
  );
}
