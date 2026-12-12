import { useCallback, useState } from "react";
import {
  applyPreset,
  formatResult,
  listPresets,
  matchingPreset,
  PLANNING_DEFAULTS_DESCRIPTION,
  PLANNING_DEFAULTS_LABEL,
  resultMark,
  setScenario,
  type PilotNumericField,
  type ResultKey,
  type ScenarioResult
} from "@kit";
import { Block, ChapterHeading } from "../parts.tsx";
import { useWorkspace } from "../workspace.tsx";
import { OtherDrafts, SavedDrafts } from "./Drafts.tsx";
import { PenField } from "./PenField.tsx";
import { PlanStrip } from "./PlanStrip.tsx";
import { Sensitivity } from "./Sensitivity.tsx";

/** One engine output set inside a sentence. It washes once when its value changes. */
function Calc({ k, result, over = false }: { k: ResultKey; result: ScenarioResult; over?: boolean }) {
  const { edited } = useWorkspace();
  return (
    <span key={result[k]} className={`calc${edited ? " is-fresh" : ""}${over ? " is-over" : ""}`} {...resultMark(k, result[k])}>
      {formatResult(k, result)}
    </span>
  );
}

export function Assumed() {
  const { state, evaluation, update } = useWorkspace();
  const [problems, setProblems] = useState<Partial<Record<PilotNumericField, string>>>({});
  const onProblem = useCallback((field: PilotNumericField, message: string | null) => {
    setProblems(current => {
      if ((current[field] ?? null) === message) return current;
      const next = { ...current };
      if (message === null) delete next[field];
      else next[field] = message;
      return next;
    });
  }, []);
  const active = matchingPreset(state.scenario);
  const presets = listPresets();
  const messages = Object.values(problems);
  const result = evaluation.ok ? evaluation.result : null;

  return (
    <section id="ch-assumed" className="chapter" aria-labelledby="title-assumed">
      <div className="inner">
        <ChapterHeading id="assumed">What we are assuming</ChapterHeading>
        <Block
          margin={
            <>
              <p className="note-text">{PLANNING_DEFAULTS_DESCRIPTION}</p>
              <p className="note-text">To change a figure in pen, select it and type, press the up or down arrow, or drag it sideways.</p>
            </>
          }
        >
          <p className="defaults-label">{PLANNING_DEFAULTS_LABEL}</p>
          <p className="starts">
            Start from{" "}
            {presets.map((preset, index) => (
              <span key={preset.id}>
                <button
                  type="button"
                  className="link-button"
                  aria-pressed={active?.id === preset.id}
                  onClick={() => update(current => setScenario(current, applyPreset(current.scenario, preset.id)))}
                >
                  {preset.label}
                </button>
                {index < presets.length - 2 ? ", " : index === presets.length - 2 ? " or " : "."}
              </span>
            ))}
          </p>
          <p className="plan">
            Suppose <PenField field="eligible_population" onProblem={onProblem} /> adults in the area could be eligible and the program intends to
            reach <PenField field="reach" onProblem={onProblem} /> of them. It can take <PenField field="capacity" onProblem={onProblem} />{" "}
            participants over <PenField field="horizon_months" onProblem={onProblem} /> months. It aims to shorten the time from recognition to
            referral from <PenField field="baseline_window_months" onProblem={onProblem} /> months to{" "}
            <PenField field="alternative_window_months" onProblem={onProblem} />. Running it costs <PenField field="fixed_cost" onProblem={onProblem} />{" "}
            plus <PenField field="per_participant_cost" onProblem={onProblem} /> for each participant.
          </p>
          <p id="pen-problems" className="pen-problems" role="status">
            {messages.length > 0 ? `Not applied. ${messages.join(" ")}` : ""}
          </p>
          {result ? (
            <>
              <PlanStrip scenario={state.scenario} result={result} />
              <ul className="results" aria-label="What follows from these assumptions">
                <li>
                  <span className="equals" aria-hidden="true">=</span>
                  It would intend to reach <Calc k="intended_reach" result={result} /> people and serve <Calc k="reached_participants" result={result} />
                  {result.capacity_gap === 0 ? (
                    <>
                      . <span className="calc-word" {...resultMark("capacity_gap", 0)}>Nobody</span> is left over capacity.
                    </>
                  ) : (
                    <>
                      , leaving <Calc k="capacity_gap" result={result} over /> people over capacity.
                    </>
                  )}
                </li>
                <li>
                  <span className="equals" aria-hidden="true">=</span>
                  It would require <Calc k="program_resource_requirement" result={result} />: <Calc k="fixed_program_cost" result={result} /> fixed and{" "}
                  <Calc k="variable_program_cost" result={result} /> that grows with participants. This is a requirement, not a saving.
                </li>
                <li>
                  <span className="equals" aria-hidden="true">=</span>
                  Your two windows differ by <Calc k="difference_person_months" result={result} /> person-months across the people served. That is
                  the windows you assumed, multiplied out. It is not an observed effect.
                </li>
              </ul>
            </>
          ) : (
            <p className="pen-problems">These assumptions do not make a valid plan yet.</p>
          )}
        </Block>
        <Sensitivity />
        <OtherDrafts />
        <SavedDrafts />
      </div>
    </section>
  );
}
