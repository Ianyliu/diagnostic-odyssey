import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  figureFromAssumption,
  figureMark,
  formatAssumption,
  INPUT_BOUNDS,
  inputMark,
  pilotInputFields,
  setScenario,
  tryInput,
  type PilotNumericField
} from "@kit";
import { useWorkspace } from "../workspace.tsx";

/** Reach is shown and typed in percent; the scenario stores a proportion. */
const scaleOf = (field: PilotNumericField) => (field === "reach" ? 100 : 1);

function parseEntry(text: string): number | null {
  const clean = text.replace(/[$,%\s]/g, "");
  return /^(\d+(\.\d*)?|\.\d+)$/.test(clean) ? Number(clean) : null;
}

function explain(field: PilotNumericField, issues: readonly { path: string; message: string }[]): string {
  const label = pilotInputFields.find(entry => entry.key === field)?.label ?? field;
  if (field === "reach") return "Intended reach must be between 0% and 100%.";
  if (issues.some(issue => /window/.test(issue.path))) return "The planning window cannot be longer than the baseline window.";
  return `${label}: ${issues[0]?.message ?? "not a valid value"}.`;
}

interface PenFieldProps {
  readonly field: PilotNumericField;
  /** Reports why an entry was not applied, or null once the field is valid again. */
  readonly onProblem: (field: PilotNumericField, message: string | null) => void;
}

/**
 * An assumption written in pen: a native text field set inside the sentence. Type a value, step it
 * with the arrow keys, or drag it sideways. An entry that would make the plan invalid is not applied.
 */
export function PenField({ field, onProblem }: PenFieldProps) {
  const { state, current, update } = useWorkspace();
  const [draft, setDraft] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<{ x: number; start: number; active: boolean } | null>(null);
  const scale = scaleOf(field);
  const shown = formatAssumption(field, state.scenario);
  const label = pilotInputFields.find(entry => entry.key === field)?.label ?? field;
  const displayed = () => Number((current().scenario[field] * scale).toFixed(6));
  const step = Number((INPUT_BOUNDS[field].step * scale).toFixed(6));

  const commit = (display: number): boolean => {
    const outcome = tryInput(current().scenario, field, display / scale);
    if (outcome.applied) {
      update(previous => setScenario(previous, outcome.scenario));
      setBad(false);
      onProblem(field, null);
      return true;
    }
    setBad(true);
    onProblem(field, explain(field, outcome.issues));
    return false;
  };

  const onChange = (text: string) => {
    if (document.activeElement === input.current) setDraft(text);
    const parsed = parseEntry(text);
    if (parsed === null) {
      setBad(true);
      onProblem(field, `${label}: enter a number.`);
      return;
    }
    commit(parsed);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const direction = event.key === "ArrowUp" ? 1 : -1;
    const next = Math.max(0, Number((displayed() + direction * step * (event.shiftKey ? 10 : 1)).toFixed(6)));
    if (commit(next)) setDraft(null);
  };

  const onPointerDown = (event: PointerEvent<HTMLInputElement>) => {
    drag.current = { x: event.clientX, start: displayed(), active: false };
  };
  const onPointerMove = (event: PointerEvent<HTMLInputElement>) => {
    const gesture = drag.current;
    if (!gesture || (event.buttons & 1) === 0) return;
    const distance = event.clientX - gesture.x;
    if (!gesture.active && Math.abs(distance) > 5) {
      gesture.active = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (!gesture.active) return;
    event.preventDefault();
    const next = Math.max(0, Number((gesture.start + Math.round(distance / 8) * step).toFixed(6)));
    if (commit(next)) setDraft(null);
  };
  const onPointerUp = (event: PointerEvent<HTMLInputElement>) => {
    if (drag.current?.active && event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    drag.current = null;
  };

  const text = draft ?? shown;
  return (
    <input
      ref={input}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      spellCheck={false}
      className={`pen${bad ? " is-bad" : ""}`}
      size={Math.max(1, text.length)}
      value={text}
      aria-label={`${label}, your assumption`}
      aria-invalid={bad}
      aria-describedby="pen-problems"
      title="Type a value, use the arrow keys, or drag sideways"
      {...figureMark(figureFromAssumption(field, state.scenario))}
      {...inputMark(field, scale)}
      onChange={event => onChange(event.target.value)}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onBlur={() => {
        setDraft(null);
        setBad(false);
        onProblem(field, null);
      }}
    />
  );
}
