import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { PILOT_STRATEGY_PRESETS } from "../../data/planningScenarioDefaults";
import { count, money, percent } from "../format";
import { choosePlaces, editPlan } from "../labEdits";
import { evaluate } from "../model/plan";
import type { Lab } from "../useLab";
import { NumberField } from "./LabInputsEditor";

interface Control {
  readonly label: string;
  readonly kind: "chosen" | "assumed";
  readonly value: number;
  readonly most: number;
  readonly limit: number;
  readonly least?: number;
  readonly step: number;
  readonly unit?: string;
  readonly say: (value: number) => string;
  readonly set: (value: number) => void;
}

/**
 * The plan as the sliders and totals of an ordinary scenario tool, for anyone who would rather start there.
 * They change the same plan as the sentence, so the route below follows either.
 */
export function ScenarioControls({ lab }: { lab: Lab }) {
  const { plan, world } = lab;
  const outcome = evaluate(plan, world);
  const controls: readonly Control[] = [
    { label: "People eligible", kind: "assumed", value: world.eligible, most: 40_000, limit: 1e8, step: 100, say: count, set: value => editPlan(lab, { world: { eligible: Math.round(value) } }) },
    { label: "Share who come forward", kind: "assumed", value: world.uptake * 100, most: 100, limit: 100, step: 1, unit: "%", say: value => percent(value / 100), set: value => editPlan(lab, { world: { uptake: value / 100 } }) },
    { label: "Places", kind: "chosen", value: plan.places, most: 10_000, limit: 1e8, step: 50, say: count, set: value => choosePlaces(lab, Math.round(value)) },
    { label: "Months", kind: "chosen", value: plan.months, most: 36, limit: 60, least: 1, step: 1, say: value => `${count(value)} months`, set: value => editPlan(lab, { plan: { months: Math.round(value) } }) },
    { label: "Running cost", kind: "chosen", value: plan.fixedCost, most: 1_000_000, limit: 1e12, step: 10_000, unit: "$", say: money, set: value => editPlan(lab, { plan: { fixedCost: value } }) },
    { label: "Cost per person", kind: "chosen", value: plan.costPerPerson, most: 1_000, limit: 1e9, step: 10, unit: "$", say: money, set: value => editPlan(lab, { plan: { costPerPerson: value } }) }
  ];
  return (
    <div className="lab-controls">
      <div className="lab-controls-presets" role="group" aria-label="Start from an example plan">
        <span>Start from</span>
        {PILOT_STRATEGY_PRESETS.map(({ id, label, values }) => {
          const active = plan.places === values.capacity && plan.months === values.horizon_months && plan.fixedCost === values.fixed_cost && plan.costPerPerson === values.per_participant_cost && world.eligible === values.eligible_population && world.uptake === values.reach;
          return (
            <button key={id} type="button" className="text-button" aria-pressed={active} onClick={() => editPlan(lab, {
              plan: { places: values.capacity, months: values.horizon_months, fixedCost: values.fixed_cost, costPerPerson: values.per_participant_cost },
              world: { eligible: values.eligible_population, uptake: values.reach }
            })}>{label}</button>
          );
        })}
      </div>
      <div className="lab-controls-grid">{controls.map(control => <Slider key={control.label} {...control} />)}</div>
      <dl className="lab-controls-totals" aria-live="polite">
        <div><dt>Come forward</dt><dd>{count(outcome.demand)}</dd></div>
        <div><dt>Served</dt><dd>{count(outcome.served)}</dd></div>
        <div className={outcome.left >= 0.5 ? "is-short" : undefined}><dt>Left without a place</dt><dd>{count(outcome.left)}</dd></div>
        <div><dt>Total cost</dt><dd>{money(outcome.cost)}</dd></div>
        <div><dt>Cost per person served</dt><dd>{outcome.served > 0 ? money(outcome.cost / outcome.served) : "—"}</dd></div>
      </dl>
      <p className="lab-quiet">Arithmetic on your own numbers, not a prediction. Sensitivity, saved scenarios and comparison are in the <Link to="/pilot">full scenario controls</Link>.</p>
    </div>
  );
}

function Slider({ label, kind, value, most, limit, least = 0, step, unit, say, set }: Control) {
  const id = useId();
  // The end stays put while a number is dragged, and only moves out for a number typed beyond it.
  const [end, setEnd] = useState(most);
  const top = Math.max(end, value);
  return (
    <div className={`lab-control is-${kind}`}>
      <NumberField label={label} unit={unit} value={value} min={least} max={limit} onCommit={next => { if (next === null) return; if (next > end) setEnd(Math.min(limit, next * 1.25)); set(next); }} />
      <label className="sr-only" htmlFor={id}>{label}, slider</label>
      <input id={id} type="range" min={least} max={top} step={step} value={value} aria-valuetext={say(value)} onChange={event => set(Number(event.target.value))} />
    </div>
  );
}
