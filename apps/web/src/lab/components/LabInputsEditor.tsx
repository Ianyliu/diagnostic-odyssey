import { useEffect, useId, useState } from "react";
import { UNKNOWN_LABELS } from "../format";
import { labStore } from "../labStore";
import { UNKNOWN_KEYS, type LabPlan, type PlanPromise, type PromisePart, type UnknownKey } from "../model/plan";
import type { Lab } from "../useLab";

interface NumberFieldProps {
  readonly label: string;
  readonly value: number | null;
  readonly min: number;
  readonly max: number;
  readonly unit?: string | undefined;
  readonly hideLabel?: boolean;
  /** An empty field switches the limit off instead of being an error. */
  readonly optional?: boolean;
  readonly onCommit: (value: number | null) => void;
}

/** Keeps what was typed until it is a usable number; only usable numbers reach the lab. */
export function NumberField({ label, value, min, max, unit, hideLabel = false, optional = false, onCommit }: NumberFieldProps) {
  const id = useId();
  const shown = value === null ? "" : String(Number(value.toFixed(2)));
  const [draft, setDraft] = useState(shown);
  useEffect(() => { setDraft(current => (current.trim() !== "" && Number(current) === Number(shown) ? current : shown)); }, [shown]);
  const parse = (text: string): number | null | undefined => {
    if (text.trim() === "") return optional ? null : undefined;
    const parsed = Number(text);
    return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : undefined;
  };
  const invalid = parse(draft) === undefined;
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
          placeholder={optional ? "no limit" : undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={event => {
            setDraft(event.target.value);
            const next = parse(event.target.value);
            if (next !== undefined) onCommit(next);
          }}
          onBlur={() => { if (invalid) setDraft(shown); }}
        />
        {unit && unit !== "$" && <span aria-hidden="true">{unit}</span>}
      </span>
      {invalid && <small id={`${id}-error`} className="lab-field-error">Enter a number from {min.toLocaleString("en-US")} to {max.toLocaleString("en-US")}.</small>}
    </div>
  );
}

const PROMISE_FIELDS: readonly { part: PromisePart; label: string; unit?: string; scale: number; max: number }[] = [
  { part: "minPeople", label: "Serve at least", unit: "people", scale: 1, max: 1e8 },
  { part: "maxTurnedAway", label: "Turn away no more than", unit: "%", scale: 100, max: 100 },
  { part: "maxCostPerPerson", label: "Cost per person served, at most", unit: "$", scale: 1, max: 1e9 },
  { part: "maxBudget", label: "Total cost, at most", unit: "$", scale: 1, max: 1e12 }
];

/** The lab's one set of inputs, sorted by what kind of number each is. */
export function LabInputsEditor({ lab }: { lab: Lab }) {
  const { plan, world, ranges, promise, state } = lab;
  const setPlan = (patch: Partial<LabPlan>) => labStore.set({ plan: { ...plan, ...patch } });
  const setWorld = (patch: Partial<Pick<typeof world, "eligible" | "uptake">>) =>
    labStore.set({ world: { eligible: world.eligible, uptake: world.uptake, ...patch } });
  const setRange = (key: UnknownKey, end: "low" | "high", value: number) =>
    labStore.set({ ranges: { ...state.ranges, [key]: { ...ranges[key], [end]: value } } });
  const setPromise = (part: PromisePart, value: number | null) =>
    labStore.set({ promise: { ...promise, [part]: value } as PlanPromise });

  const display: Readonly<Record<UnknownKey, { scale: number; unit?: string; max: number }>> = {
    uptake: { scale: 100, unit: "%", max: 100 },
    eligible: { scale: 1, max: 1e8 },
    delivery: { scale: 100, unit: "%", max: 200 },
    unitCost: { scale: 100, unit: "%", max: 500 }
  };

  return (
    <div className="lab-inputs">
      <fieldset className="is-chosen">
        <legend>What you choose</legend>
        <NumberField label="Places" value={plan.places} min={0} max={1e8} onCommit={value => setPlan({ places: value ?? 0 })} />
        <NumberField label="Running cost" unit="$" value={plan.fixedCost} min={0} max={1e12} onCommit={value => setPlan({ fixedCost: value ?? 0 })} />
        <NumberField label="Planned cost per person" unit="$" value={plan.costPerPerson} min={0} max={1e9} onCommit={value => setPlan({ costPerPerson: value ?? 0 })} />
        <NumberField label="Length" unit="months" value={plan.months} min={1} max={60} onCommit={value => setPlan({ months: value ?? 1 })} />
      </fieldset>

      <fieldset className="is-unknown">
        <legend>What you don’t know</legend>
        <p className="lab-inputs-note">Nothing in the reviewed evidence sets these. Give your best guess, then how wrong it could be.</p>
        {UNKNOWN_KEYS.map((key, index) => {
          const { scale, unit, max } = display[key];
          const editable = key === "uptake" || key === "eligible";
          return (
            <div key={key} className="lab-unknown" role="group" aria-label={UNKNOWN_LABELS[key]}>
              <span className="lab-unknown-name">{UNKNOWN_LABELS[key]}{!editable && <small> as a share of plan</small>}</span>
              <div className="lab-unknown-fields">
                <NumberField hideLabel={index > 0} label="Lowest" unit={unit} value={ranges[key].low * scale} min={0} max={world[key] * scale} onCommit={value => setRange(key, "low", (value ?? 0) / scale)} />
                {editable
                  ? <NumberField hideLabel={index > 0} label="Best guess" unit={unit} value={world[key] * scale} min={0} max={max} onCommit={value => setWorld({ [key]: (value ?? 0) / scale })} />
                  : <div className="lab-field"><span className="sr-only">Best guess</span><span className="lab-field-fixed">100%</span></div>}
                <NumberField hideLabel={index > 0} label="Highest" unit={unit} value={ranges[key].high * scale} min={world[key] * scale} max={max} onCommit={value => setRange(key, "high", (value ?? 0) / scale)} />
              </div>
            </div>
          );
        })}
      </fieldset>

      <fieldset className="is-promised">
        <legend>What you promise</legend>
        <p className="lab-inputs-note">The plan works only while all of these hold. Clear a field to drop it.</p>
        {PROMISE_FIELDS.map(({ part, label, unit, scale, max }) => (
          <NumberField
            key={part} label={label} unit={unit} optional min={0} max={max}
            value={promise[part] === null ? null : promise[part] * scale}
            onCommit={value => setPromise(part, value === null ? null : value / scale)}
          />
        ))}
      </fieldset>
    </div>
  );
}
