import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import type { Scenario } from "@diagnostic-odyssey/contracts";
import { DetailDrawer } from "./DetailDrawer";
import { useMismatchFlags } from "../data/MismatchFlagsContext";
import {
  FLAG_NOTE_LIMIT,
  FLAG_REASON_LABELS,
  checkFlagDraft,
  flagReasonsFor,
  listPilotFlagTargets,
  type FlagDraftProblem,
  type FlagReason,
  type FlagTarget
} from "../data/mismatchFlags";
import "./FlagMismatch.css";

/** The one form for every flag. Remount it (key) when the target changes. */
export function FlagMismatchForm({ target }: { target: FlagTarget }) {
  const { addFlag } = useMismatchFlags();
  const [reason, setReason] = useState<FlagReason | null>(null);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<FlagDraftProblem | null>(null);
  const [saved, setSaved] = useState(false);
  const savedRef = useRef<HTMLParagraphElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const reasonsRef = useRef<HTMLFieldSetElement>(null);
  const id = useId();
  const noteRequired = reason === "other" || target.kind === "missing-evidence";

  useEffect(() => { if (saved) savedRef.current?.focus(); }, [saved]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = checkFlagDraft(target, reason, note);
    setProblem(found);
    if (found) {
      if (found.field === "note") noteRef.current?.focus();
      else reasonsRef.current?.querySelector("input")?.focus();
      return;
    }
    if (reason && addFlag(target, reason, note)) setSaved(true);
  };

  if (saved) {
    return (
      <div className="flag-saved">
        <p ref={savedRef} tabIndex={-1}><strong>Flag saved.</strong> No figure changed. It stays in this browser tab until you reload or close it.</p>
        <Link className="text-button" to="/data-requests#flagged-mismatches">See your flags</Link>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            setReason(null);
            setNote("");
            setSaved(false);
          }}
        >
          Flag something else here
        </button>
      </div>
    );
  }

  return (
    <form className="flag-form" onSubmit={submit} noValidate>
      <fieldset ref={reasonsRef} aria-describedby={problem?.field === "reason" ? `${id}-problem` : undefined}>
        <legend>What doesn’t match?</legend>
        {flagReasonsFor(target.kind).map(item => (
          <label key={item}>
            <input
              type="radio"
              name={`${id}-reason`}
              value={item}
              checked={reason === item}
              onChange={() => {
                setReason(item);
                setProblem(null);
              }}
            />
            <span>{FLAG_REASON_LABELS[item]}</span>
          </label>
        ))}
      </fieldset>
      <div className="flag-note">
        <label htmlFor={`${id}-note`}>What do you see instead? {!noteRequired && <span>(optional)</span>}</label>
        <textarea
          ref={noteRef}
          id={`${id}-note`}
          rows={3}
          maxLength={FLAG_NOTE_LIMIT}
          value={note}
          required={noteRequired}
          aria-invalid={problem?.field === "note" || undefined}
          aria-describedby={`${id}-hint${problem?.field === "note" ? ` ${id}-problem` : ""}`}
          onChange={event => {
            setNote(event.target.value);
            setProblem(null);
          }}
        />
        <small id={`${id}-hint`}>Describe the problem, not a person. Leave out names, contact details, record numbers and anyone’s health story.</small>
      </div>
      {problem && <p className="flag-problem" id={`${id}-problem`} role="alert">{problem.message}</p>}
      <button type="submit" className="button secondary">Save flag</button>
    </form>
  );
}

/** Closed by default at the end of a provenance drawer, so the source is read first. */
export function FlagMismatchDisclosure({ target }: { target: FlagTarget }) {
  return (
    <details className="flag-disclosure" key={target.id}>
      <summary>Flag a mismatch</summary>
      <p>Tell us where this doesn’t fit what you see. A flag never changes the figure.</p>
      <FlagMismatchForm target={target} />
    </details>
  );
}

/** Strategy Lab: choose the planning input first, then the same form. */
export function FlagPilotDrawer({ open, scenario, onClose }: { open: boolean; scenario: Scenario; onClose: () => void }) {
  const targets = listPilotFlagTargets(scenario);
  const [choice, setChoice] = useState(targets[0]?.id ?? "");
  const selectId = useId();
  const target = targets.find(item => item.id === choice) ?? targets[0];
  if (!target) return null;
  return (
    <DetailDrawer open={open} eyebrow="Applied scenario" title="Flag a mismatch" onClose={onClose}>
      <p className="flag-intro">Tell us which planning input doesn’t fit what you see. A flag never changes the scenario; edit the input for that.</p>
      <div className="flag-target">
        <label htmlFor={selectId}>Planning input</label>
        <select id={selectId} value={target.id} onChange={event => setChoice(event.target.value)}>
          {targets.map(item => <option key={item.id} value={item.id}>{item.label}: {item.shown}</option>)}
        </select>
      </div>
      <FlagMismatchForm key={target.id} target={target} />
    </DetailDrawer>
  );
}
