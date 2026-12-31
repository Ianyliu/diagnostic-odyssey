import { useEffect, useId, useState, type ReactNode } from "react";
import { ARRIVAL_LABELS, OPENING_LABELS, PROMISE_LABELS, UNKNOWN_LABELS, joinWords, lowerFirst, money } from "../format";
import { chooseArrivals, chooseOpening, choosePlaces, editPlan, keepExample, setCoreShare, setRange } from "../labEdits";
import { labStore } from "../labStore";
import type { ArrivalPattern, StaffingPattern } from "../model/calendar";
import { UNKNOWN_KEYS, coreShare, type LabPlan, type PlanPromise, type PromisePart, type UnknownKey } from "../model/plan";
import type { Lab } from "../useLab";

interface NumberFieldProps {
  readonly label: string;
  readonly value: number | null;
  readonly min: number;
  readonly max: number;
  readonly unit?: string | undefined;
  readonly hideLabel?: boolean;
  /** An empty field is allowed and means "none"; the placeholder says what that is. */
  readonly empty?: string;
  readonly onCommit: (value: number | null) => void;
}

/**
 * Keeps what was typed until it is a usable number; only usable numbers reach the lab. The message stays
 * until then, too: removing it on leaving the field would move the page under the next click.
 */
export function NumberField({ label, value, min, max, unit, hideLabel = false, empty, onCommit }: NumberFieldProps) {
  const id = useId();
  const shown = value === null ? "" : String(Number(value.toFixed(2)));
  const [draft, setDraft] = useState(shown);
  useEffect(() => { setDraft(current => (current.trim() !== "" && Number(current) === Number(shown) ? current : shown)); }, [shown]);
  const parse = (text: string): number | null | undefined => {
    if (text.trim() === "") return empty === undefined ? undefined : null;
    const parsed = Number(text);
    return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : undefined;
  };
  const invalid = parse(draft) === undefined;
  const limit = (bound: number) => bound.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return (
    <div className="lab-field">
      <label htmlFor={id} className={hideLabel ? "sr-only" : undefined}>{label}</label>
      <span className="lab-field-input">
        {unit === "$" && <span aria-hidden="true">$</span>}
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={draft}
          placeholder={empty}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={event => {
            setDraft(event.target.value);
            const next = parse(event.target.value);
            if (next !== undefined) onCommit(next);
          }}
        />
        {unit && unit !== "$" && <span aria-hidden="true">{unit}</span>}
      </span>
      {invalid && <small id={`${id}-error`} className="lab-field-error">Enter a number from {limit(min)} to {limit(max)}.{shown !== "" && ` Still using ${unit === "$" ? "$" : ""}${limit(Number(shown))}.`}</small>}
    </div>
  );
}

/** How each unknown is typed: shares as percentages, cost in dollars, people as a count. */
export function unknownUnits(key: UnknownKey, plan: LabPlan): { readonly scale: number; readonly unit?: string; readonly max: number } {
  if (key === "eligible") return { scale: 1, max: 1e8 };
  if (key === "uptake") return { scale: 100, unit: "%", max: 100 };
  if (key === "delivery") return { scale: 100, unit: "%", max: 200 };
  return plan.costPerPerson > 0 ? { scale: plan.costPerPerson, unit: "$", max: plan.costPerPerson * 10 } : { scale: 100, unit: "%", max: 1000 };
}

const PROMISE_FIELDS: readonly { part: PromisePart; label: string; unit?: string; scale: number; max: number }[] = [
  { part: "minPeople", label: PROMISE_LABELS.minPeople, unit: "people", scale: 1, max: 1e8 },
  { part: "maxLeft", label: PROMISE_LABELS.maxLeft, unit: "%", scale: 100, max: 100 },
  { part: "maxCostPerPerson", label: PROMISE_LABELS.maxCostPerPerson, unit: "$", scale: 1, max: 1e9 },
  { part: "maxBudget", label: PROMISE_LABELS.maxBudget, unit: "$", scale: 1, max: 1e12 }
];

/** Marks a number as an example until the analyst changes it or decides, on its own, to keep it. */
export function Example({ name, onKeep, bare = false }: { name: string; onKeep: () => void; bare?: boolean }) {
  return <span className="lab-example">{!bare && "example "}<button type="button" className="text-button" aria-label={`Keep the example for ${name}`} onClick={onKeep}>Keep</button></span>;
}

function Select({ label, value, onChange, example, children }: { label: string; value: string; onChange: (value: string) => void; example: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <div className="lab-select">
      <span><label htmlFor={id}>{label}</label> {example}</span>
      <select id={id} value={value} onChange={event => onChange(event.target.value)}>{children}</select>
    </div>
  );
}

function Fold({ brief, title, children }: { brief: boolean; title: string; children: ReactNode }) {
  return brief ? <details className="lab-fold"><summary>{title}</summary><div>{children}</div></details> : <>{children}</>;
}

/** The lab's one set of inputs, sorted by what kind of number each is. `brief` folds away all but the main ones. */
export function LabInputsEditor({ lab, brief = false }: { lab: Lab; brief?: boolean }) {
  const { plan, world, ranges, promise, examples } = lab;
  const row = (key: UnknownKey, labelled: boolean) => {
    const { scale, unit, max } = unknownUnits(key, plan);
    return (
            <div key={key} className="lab-unknown" role="group" aria-label={UNKNOWN_LABELS[key]}>
              <span className="lab-unknown-name">{UNKNOWN_LABELS[key]} {examples.ranges.includes(key) && <Example name={`the range for ${lowerFirst(UNKNOWN_LABELS[key])}`} onKeep={() => keepExample(key)} />}</span>
              <div className="lab-unknown-fields">
                <NumberField hideLabel={!labelled} label="Lowest" unit={unit} value={ranges[key].low * scale} min={0} max={world[key] * scale} onCommit={value => setRange(lab, key, { ...ranges[key], low: (value ?? 0) / scale })} />
                <NumberField hideLabel={!labelled} label="Best guess" unit={unit} value={world[key] * scale} min={0} max={max} onCommit={value => editPlan(lab, { world: { [key]: (value ?? 0) / scale } })} />
                <NumberField hideLabel={!labelled} label="Highest" unit={unit} value={ranges[key].high * scale} min={world[key] * scale} max={max} onCommit={value => setRange(lab, key, { ...ranges[key], high: (value ?? 0) / scale })} />
              </div>
            </div>
    );
  };
  return (
    <div className="lab-inputs">
      <fieldset className="is-chosen">
        <legend>What you choose</legend>
        <NumberField label="Places" value={plan.places} min={0} max={1e8} onCommit={value => choosePlaces(lab, value ?? 0)} />
        <NumberField label="Running cost" unit="$" value={plan.fixedCost} min={0} max={1e12} onCommit={value => editPlan(lab, { plan: { fixedCost: value ?? 0 } })} />
        <NumberField label="Planned cost per person" unit="$" value={plan.costPerPerson} min={0} max={1e9} onCommit={value => editPlan(lab, { plan: { costPerPerson: value ?? 0 } })} />
        <Fold brief={brief} title="Length, opening and how running cost splits">
        <NumberField label="Length" unit="months" value={plan.months} min={1} max={60} onCommit={value => editPlan(lab, { plan: { months: Math.round(value ?? 1) } })} />
        <Select label="Places are" value={lab.byHand ? "hand" : lab.state.staffing} onChange={value => chooseOpening(lab, value as StaffingPattern)} example={examples.timing.includes("opening") ? <Example name="when places open" onKeep={() => keepExample("opening")} /> : null}>
          {(Object.keys(OPENING_LABELS) as StaffingPattern[]).map(key => <option key={key} value={key}>{OPENING_LABELS[key]}</option>)}
          {lab.byHand && <option value="hand" disabled>Set by hand, month by month</option>}
        </Select>
        <div className="lab-split">
          <NumberField label="Running cost that is the same at any size" unit="%" value={Math.round(coreShare(plan) * 1000) / 10} min={0} max={100} onCommit={value => setCoreShare(lab, (value ?? 0) / 100)} />
          <p className="lab-inputs-note">The rest, {money(plan.rate)} a place, comes and goes with places. {examples.running && <Example name="how running cost splits" onKeep={() => keepExample("running")} />}</p>
        </div>
        </Fold>
      </fieldset>

      <fieldset className="is-unknown">
        <legend>What you don’t know</legend>
        <p className="lab-inputs-note">Nothing in the reviewed evidence sets these. Give your best guess, then how wrong it could be.</p>
        {row("uptake", true)}
        <Fold brief={brief} title="Eligibility, staffing, cost and arrivals">
          {UNKNOWN_KEYS.filter(key => key !== "uptake").map((key, index) => row(key, brief && index === 0))}
          <Select label="People come forward" value={lab.state.arrivals} onChange={value => chooseArrivals(value as ArrivalPattern)} example={examples.timing.includes("arrivals") ? <Example name="when people arrive" onKeep={() => keepExample("arrivals")} /> : null}>
            {(Object.keys(ARRIVAL_LABELS) as ArrivalPattern[]).map(key => <option key={key} value={key}>{ARRIVAL_LABELS[key]}</option>)}
          </Select>
        </Fold>
      </fieldset>

      <fieldset className="is-promised">
        <legend>What you promise</legend>
        <p className="lab-inputs-note">The plan works only while all of these hold. Except the first, each is an upper limit. Clear one to drop it. </p>
        {examples.promise.length > 0 && (
          <p className="lab-inputs-note">{examples.promise.length === 4 ? "All four are examples." : `Still ${examples.promise.length === 1 ? "an example" : "examples"}: ${joinWords(examples.promise.map(part => lowerFirst(PROMISE_LABELS[part])))}.`} <Example bare name="the promise" onKeep={() => keepExample("promise")} /></p>
        )}
        {PROMISE_FIELDS.map(({ part, label, unit, scale, max }) => (
          <NumberField
            key={part} label={label} unit={unit} empty="no limit" min={0} max={max}
            value={promise[part] === null ? null : promise[part] * scale}
            onCommit={value => labStore.set({ promise: { ...promise, [part]: value === null ? null : value / scale } satisfies PlanPromise })}
          />
        ))}
      </fieldset>
    </div>
  );
}
