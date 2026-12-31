import { useId, useRef, useState, type KeyboardEvent } from "react";
import { choosePlaces, editPlan } from "../labEdits";
import { labStore } from "../labStore";
import type { PlanPromise } from "../model/plan";
import type { Lab } from "../useLab";

/** Two kinds only: what the planner decides, and what the planner guesses. */
export type NumberKind = "chosen" | "assumed";

interface InlineNumberProps {
  readonly label: string;
  readonly kind: NumberKind;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly prefix?: string;
  readonly suffix?: string;
  readonly onCommit: (value: number) => void;
}

const tidy = (value: number) => Number(value.toFixed(2));

/**
 * A number inside a sentence that can be typed over. Only usable numbers reach the plan; leaving the field
 * on anything else goes back to the last usable one.
 */
export function InlineNumber({ label, kind, value, min, max, step, prefix = "", suffix = "", onCommit }: InlineNumberProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const entering = useRef(false);
  const shown = tidy(value).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const parse = (text: string) => {
    const parsed = text.trim() === "" ? Number.NaN : Number(text.replaceAll(",", ""));
    return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : undefined;
  };
  const invalid = draft !== null && parse(draft) === undefined;
  const text = draft ?? shown;
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") { event.currentTarget.blur(); return; }
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const next = tidy(Math.min(max, Math.max(min, value + (event.key === "ArrowUp" ? step : -step))));
    setDraft(String(next));
    onCommit(next);
  };
  return (
    <span className={`lab-inline is-${kind}`}>
      {prefix && <span aria-hidden="true">{prefix}</span>}
      <input
        aria-label={label}
        inputMode="decimal"
        autoComplete="off"
        size={Math.max(1, text.length)}
        value={text}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? id : undefined}
        // The whole number is selected on the way in, so typing replaces it. The text must not change at
        // that moment, or the selection is lost and the first keys are added to the old number.
        onFocus={event => { setDraft(shown); entering.current = true; event.currentTarget.select(); }}
        onMouseUp={event => { if (entering.current) event.preventDefault(); entering.current = false; }}
        onBlur={() => setDraft(null)}
        onKeyDown={onKeyDown}
        onChange={event => {
          setDraft(event.target.value);
          const next = parse(event.target.value);
          if (next !== undefined) onCommit(next);
        }}
      />
      {suffix && <span aria-hidden="true">{suffix}</span>}
      {invalid && <small id={id} role="alert" className="lab-inline-error">{min.toLocaleString("en-US")} to {max.toLocaleString("en-US")}</small>}
    </span>
  );
}

/** The plan, and the terms it has to meet, as sentences whose numbers can be typed over. */
export function PlanSentence({ lab }: { lab: Lab }) {
  const { plan, world, promise } = lab;
  const promised = (part: keyof PlanPromise, value: number) => labStore.set({ promise: { ...labStore.get().promise, [part]: value } });
  const parts = [
    promise.minPeople !== null && <>serve at least <InlineNumber key="p" kind="chosen" label="Serve at least, people" value={promise.minPeople} min={0} max={1e8} step={50} onCommit={value => promised("minPeople", value)} /> people</>,
    promise.maxLeft !== null && <>leave no more than <InlineNumber key="l" kind="chosen" label="Leave without a place, percent" suffix="%" value={promise.maxLeft * 100} min={0} max={100} step={1} onCommit={value => promised("maxLeft", value / 100)} /> without a place</>,
    promise.maxCostPerPerson !== null && <>cost no more than <InlineNumber key="c" kind="chosen" label="Cost per person served" prefix="$" value={promise.maxCostPerPerson} min={0} max={1e9} step={10} onCommit={value => promised("maxCostPerPerson", value)} /> for each person served</>,
    promise.maxBudget !== null && <>cost no more than <InlineNumber key="b" kind="chosen" label="Total cost" prefix="$" value={promise.maxBudget} min={0} max={1e12} step={50_000} onCommit={value => promised("maxBudget", value)} /> in all</>
  ].filter(part => part !== false);
  return (
    <div className="lab-sentence">
      <p>
        <InlineNumber kind="chosen" label="Places" value={plan.places} min={0} max={1e8} step={50} onCommit={value => choosePlaces(lab, value)} /> places
        over <InlineNumber kind="chosen" label="Months" value={plan.months} min={1} max={60} step={1} onCommit={value => editPlan(lab, { plan: { months: Math.round(value) } })} /> months,
        costing <InlineNumber kind="chosen" label="Running cost" prefix="$" value={plan.fixedCost} min={0} max={1e12} step={10_000} onCommit={value => editPlan(lab, { plan: { fixedCost: value } })} /> to run
        and <InlineNumber kind="chosen" label="Cost per person" prefix="$" value={plan.costPerPerson} min={0} max={1e9} step={10} onCommit={value => editPlan(lab, { plan: { costPerPerson: value } })} /> per person.
        We expect <InlineNumber kind="assumed" label="Share who come forward, percent" suffix="%" value={world.uptake * 100} min={0} max={100} step={1} onCommit={value => editPlan(lab, { world: { uptake: value / 100 } })} /> of{" "}
        <InlineNumber kind="assumed" label="People eligible" value={world.eligible} min={0} max={1e8} step={500} onCommit={value => editPlan(lab, { world: { eligible: value } })} /> eligible people to come forward.
      </p>
      {parts.length > 0 && (
        <p className="lab-terms-line">
          To hold, it has to {parts.map((part, index) => <span key={index}>{index === 0 ? "" : index === parts.length - 1 ? " and " : ", "}{part}</span>)}.
        </p>
      )}
    </div>
  );
}
