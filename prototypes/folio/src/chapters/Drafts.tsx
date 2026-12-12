import { useState, type FormEvent, type ReactNode } from "react";
import {
  applyPreset,
  compare,
  compareSaved,
  formatAssumption,
  formatResult,
  listSavedVersions,
  pilotInputFields,
  RESULT_COPY,
  restoreVersion,
  resultMark,
  saveScenarioAs,
  setScenario,
  type PilotNumericField,
  type ResultKey,
  type Scenario,
  type ScenarioResult
} from "@kit";
import { Block } from "../parts.tsx";
import { useWorkspace } from "../workspace.tsx";

interface DraftColumn {
  readonly id: string;
  readonly title: string;
  readonly scenario: Scenario;
  readonly result: ScenarioResult | null;
  readonly isYours: boolean;
  readonly action?: ReactNode;
}

const INPUT_ROWS: readonly PilotNumericField[] = [
  "eligible_population", "reach", "capacity", "baseline_window_months", "alternative_window_months", "horizon_months", "fixed_cost", "per_participant_cost"
];
const RESULT_ROWS: readonly ResultKey[] = ["reached_participants", "capacity_gap", "program_resource_requirement", "difference_person_months"];

/** Drafts side by side with equal weight. Values that differ from your draft are set in ink; the rest recede. No order of merit. */
function DraftTable({ caption, columns }: { caption: string; columns: readonly DraftColumn[] }) {
  const yours = columns.find(column => column.isYours) ?? null;
  return (
    <div className="draft-scroll">
      <table className="ftable ftable-drafts">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <td />
            {columns.map(column => (
              <th key={column.id} scope="col" className={column.isYours ? "is-yours" : undefined}>
                {column.title}
                {column.isYours ? <span className="draft-yours"> your draft</span> : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {INPUT_ROWS.map(field => (
            <tr key={field}>
              <th scope="row">{pilotInputFields.find(entry => entry.key === field)?.label ?? field}</th>
              {columns.map(column => (
                <td key={column.id} className={`frow-value draft-pen${yours && yours.scenario[field] === column.scenario[field] && !column.isYours ? " is-same" : ""}`}>
                  <span data-do-class="assumption" data-do-id={`draft:${column.id}:${field}`}>{formatAssumption(field, column.scenario)}</span>
                </td>
              ))}
            </tr>
          ))}
          {RESULT_ROWS.map(key => (
            <tr key={key} className="draft-result">
              <th scope="row"><span aria-hidden="true">= </span>{RESULT_COPY[key].label}</th>
              {columns.map(column => (
                <td key={column.id} className={`frow-value draft-calc${yours?.result && column.result && yours.result[key] === column.result[key] && !column.isYours ? " is-same" : ""}`}>
                  {column.result ? (
                    <span {...resultMark(key, column.result[key])} data-do-id={`draft:${column.id}:${key}`}>{formatResult(key, column.result)}</span>
                  ) : (
                    <span className="blank-mark" aria-label="not calculated">[<span className="blank-space" />]</span>
                  )}
                </td>
              ))}
            </tr>
          ))}
          {columns.some(column => column.action) ? (
            <tr className="draft-actions">
              <td />
              {columns.map(column => <td key={column.id}>{column.action ?? null}</td>)}
            </tr>
          ) : null}
        </tbody>
      </table>
      <p className="draft-hint">Scroll sideways to see every draft.</p>
    </div>
  );
}

export function OtherDrafts() {
  const { state, update } = useWorkspace();
  const rows = compare(state.scenario);
  const columns: DraftColumn[] = rows.map(row => ({
    id: row.id,
    title: row.isPreset ? row.label : "Custom",
    scenario: row.scenario,
    result: row.result,
    isYours: row.isCurrent,
    ...(row.isPreset && !row.isCurrent
      ? {
          action: (
            <button type="button" className="link-button" onClick={() => update(current => setScenario(current, applyPreset(current.scenario, row.id)))}>
              Start from this one
            </button>
          )
        }
      : {})
  }));
  return (
    <>
      <h3 className="passage-title" id="other-drafts">Other drafts</h3>
      <Block wide>
        <p className="measure">
          The three starting drafts beside yours. They are set side by side, in no order of merit: nothing here says which is better. Where a value
          matches your draft it is greyed.
        </p>
        <DraftTable caption="Starting drafts and your draft" columns={columns} />
      </Block>
    </>
  );
}

export function SavedDrafts() {
  const { state, evidence, update } = useWorkspace();
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [picked, setPicked] = useState<readonly string[]>([]);
  const versions = listSavedVersions(state);

  const save = (event: FormEvent) => {
    event.preventDefault();
    const randomUUID = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? () => crypto.randomUUID() : null;
    const outcome = saveScenarioAs(state, evidence, name, new Date().toISOString().replace(/\.\d+Z$/, "Z"), randomUUID);
    if (!outcome.ok) {
      setMessage(outcome.reason);
      return;
    }
    update(() => outcome.state);
    setMessage(`Saved as "${outcome.version.nameAtSave}".`);
    setName("");
  };

  const comparison = picked.length >= 2 ? compareSaved(state, picked) : null;
  return (
    <>
      <h3 className="passage-title" id="keep-this-draft">Keep this draft</h3>
      <Block margin={<p className="note-text">Saved drafts are kept for this visit only. Each one is a fixed copy of the eight assumptions; the arithmetic is redone when you look at it.</p>}>
        <form className="save-form" onSubmit={save}>
          <label className="field">
            <span className="field-label">Name this draft</span>
            <input type="text" value={name} onChange={event => setName(event.target.value)} maxLength={80} autoComplete="off" />
          </label>
          <button type="submit" className="button button-quiet">Save draft</button>
        </form>
        <p className="save-message" role="status">{message}</p>
        {versions.length > 0 ? (
          <ul className="saved-list">
            {versions.map(version => (
              <li key={version.versionId}>
                <label className="saved-pick">
                  <input
                    type="checkbox"
                    checked={picked.includes(version.versionId)}
                    disabled={!picked.includes(version.versionId) && picked.length >= 3}
                    onChange={event => setPicked(current => (event.target.checked ? [...current, version.versionId] : current.filter(id => id !== version.versionId)))}
                  />
                  <span className="saved-name">{version.name}</span>
                </label>
                <span className="saved-state">{version.isApplied ? "matches the draft above" : "differs from the draft above"}</span>
                <button
                  type="button"
                  className="link-button"
                  disabled={version.isApplied}
                  onClick={() => {
                    const outcome = restoreVersion(state, evidence, version.versionId);
                    if (outcome.ok) update(() => outcome.state);
                    setMessage(outcome.ok ? `Restored "${version.name}".` : outcome.reason);
                  }}
                >
                  Restore
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {versions.length > 0 ? <p className="fine-print">Tick two or three saved drafts to set them side by side.</p> : null}
      </Block>
      {comparison ? (
        <Block wide>
          {comparison.ok ? (
            <DraftTable
              caption="Saved drafts side by side"
              columns={comparison.columns.map(column => ({
                id: column.versionId,
                title: versions.find(version => version.versionId === column.versionId)?.name ?? "Saved draft",
                scenario: column.scenario,
                result: column.result,
                isYours: false
              }))}
            />
          ) : (
            <p className="save-message">{comparison.reason}</p>
          )}
        </Block>
      ) : null}
    </>
  );
}
