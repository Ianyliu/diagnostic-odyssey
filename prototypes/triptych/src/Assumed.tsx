import { useId, useState } from "react";
import { Link } from "react-router-dom";
import {
  applyPreset,
  compare,
  compareSaved,
  figureFromAssumption,
  figureMark,
  formatAssumption,
  formatResult,
  INPUT_BOUNDS,
  INPUT_FIELDS,
  inputMark,
  listPresets,
  listSavedVersions,
  matchingPreset,
  PLANNING_DEFAULTS_DESCRIPTION,
  PLANNING_DEFAULTS_LABEL,
  requestFromSensitivity,
  restoreVersion,
  saveScenarioAs,
  sensitivity,
  SENSITIVITY_FIELDS,
  SENSITIVITY_NOTE,
  sensitivityRequestStatus,
  setScenario,
  upsertRequest,
  withInput,
  type PilotNumericField,
  type ResultKey,
  type Scenario,
  type ScenarioResult,
  type SensitivityField
} from "@kit";
import { MiniStrip, PlanDiagram } from "./PlanDiagram";
import { axisStop, PEOPLE_STOPS } from "./scales";
import { ASSUMPTION_QUESTIONS } from "./Seam";
import { useStore } from "./store";

const UNIT_WORDS: Readonly<Record<PilotNumericField, string>> = {
  eligible_population: "people",
  reach: "of those eligible",
  capacity: "participants",
  baseline_window_months: "months",
  alternative_window_months: "months",
  horizon_months: "months",
  fixed_cost: "",
  per_participant_cost: "each"
};
const TABLE_KEYS: readonly ResultKey[] = ["reached_participants", "capacity_gap", "program_resource_requirement", "difference_person_months"];
const TABLE_HEADS: Readonly<Record<string, string>> = {
  reached_participants: "Served",
  capacity_gap: "Over capacity",
  program_resource_requirement: "Required",
  difference_person_months: "Person-month difference"
};
const isSensitivityField = (field: PilotNumericField): field is SensitivityField => (SENSITIVITY_FIELDS as readonly string[]).includes(field);

/** One planning input: a pencil figure on a writing line, its slider, and a way to ask about it. */
function WritingLine({ field }: { field: PilotNumericField }) {
  const { state, setInput, inputIssues, update, noteArrival, setActiveField } = useStore();
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const scenario = state.scenario;
  const figure = figureFromAssumption(field, scenario);
  const scale = field === "reach" ? 100 : 1;
  const bounds = INPUT_BOUNDS[field];
  const max = field === "alternative_window_months" ? Math.min(bounds.max, scenario.baseline_window_months) : bounds.max;
  const issue = inputIssues[field];

  const onText = (text: string) => {
    setDraft(text);
    const cleaned = text.replace(/[^0-9.eE+-]/g, "");
    setInput(field, cleaned === "" ? Number.NaN : Number(cleaned) / scale);
  };
  const status = isSensitivityField(field) ? sensitivityRequestStatus(state, field) : null;
  const ask = () => {
    if (!isSensitivityField(field)) return;
    const request = requestFromSensitivity(scenario, field);
    noteArrival(request.request_id, "right");
    update(current => upsertRequest(current, request));
  };

  return (
    <div className={`wline${issue ? " has-issue" : ""}`} {...figureMark(figure)}>
      <span className="wline-head">
        <label className="wline-label" htmlFor={id}>{figure.label}</label>
        {status === "absent" && <button type="button" className="link link-ask wline-ask" onClick={ask}>Not measured here: ask</button>}
        {status === "current" && <span className="wline-ask wline-asked">Asked</span>}
        {status === "stale" && <button type="button" className="link link-ask wline-ask" onClick={ask}>Asked, now out of date: refresh</button>}
      </span>
      <span className="wline-entry">
        <input id={id} className="wline-field num" type="text" inputMode="decimal" autoComplete="off" spellCheck={false}
          value={draft ?? figure.valueText} onChange={event => onText(event.target.value)}
          onFocus={() => setActiveField(field)} onBlur={() => { setDraft(null); setActiveField(null); }}
          aria-invalid={issue ? true : undefined} {...inputMark(field, scale)} />
        <span className="wline-unit">{UNIT_WORDS[field]}</span>
      </span>
      <input className="wline-slider" type="range" aria-label={`${figure.label}, slider`}
        min={bounds.min * scale} max={max * scale} step={bounds.step * scale} value={Number((scenario[field] * scale).toFixed(6))}
        onFocus={() => setActiveField(field)} onBlur={() => setActiveField(null)}
        onChange={event => { setDraft(null); setInput(field, Number(event.target.value) / scale); }} />
      {issue && <p className="wline-issue" role="alert">Not applied: {issue}.</p>}
    </div>
  );
}

function testLabel(field: SensitivityField, scenario: Scenario): string {
  return formatAssumption(field, scenario) + (field === "alternative_window_months" ? " months" : "");
}

/** Marked cells for one hypothetical or saved plan. Ids carry a prefix so they are never mistaken for the applied plan. */
function ResultCells({ prefix, result }: { prefix: string; result: ScenarioResult | null }) {
  return (
    <>
      {TABLE_KEYS.map(key => (
        <td key={key} data-label={TABLE_HEADS[key]} className={key === "capacity_gap" && result && result.capacity_gap > 0 ? "num is-over" : "num"}>
          {result
            ? <span data-do-class="scenario-result" data-do-id={`${prefix}:${key}`} data-do-part="value" data-do-raw={String(result[key])}>{formatResult(key, result)}</span>
            : "not calculated"}
        </td>
      ))}
    </>
  );
}

function TestOne({ scenario }: { scenario: Scenario }) {
  const [field, setField] = useState<SensitivityField>("capacity");
  const { points, error } = sensitivity(scenario, field);
  const capacities = points.map(point => (field === "capacity" ? point.input_value : scenario.capacity));
  const axisMax = axisStop(Math.max(scenario.eligible_population, ...capacities, 1) * 1.04, PEOPLE_STOPS);
  return (
    <section className="work" aria-labelledby="work-test">
      <h2 className="part-title" id="work-test">Test one assumption</h2>
      <p className="work-note">{SENSITIVITY_NOTE}</p>
      <div className="choice" role="group" aria-label="Assumption to test">
        {SENSITIVITY_FIELDS.map(option => (
          <button key={option} type="button" aria-pressed={option === field} onClick={() => setField(option)}>{ASSUMPTION_QUESTIONS[option].title}</button>
        ))}
      </div>
      {error
        ? <p className="wline-issue">{error}</p>
        : (
          <div className="table-wrap">
            <table className="strips">
              <thead>
                <tr><th scope="col">If {ASSUMPTION_QUESTIONS[field].title.toLowerCase()} were</th><th scope="col">To scale</th>{TABLE_KEYS.map(key => <th scope="col" key={key}>{TABLE_HEADS[key]}</th>)}</tr>
              </thead>
              <tbody>
                {points.map(point => {
                  const tested = withInput(scenario, field, point.input_value);
                  const current = Math.abs(point.input_value - scenario[field]) < 1e-9;
                  return (
                    <tr key={point.input_value} className={current ? "is-current" : undefined}>
                      <th scope="row">
                        <span className="num" data-do-class="assumption" data-do-id={`test:${field}:${point.input_value}`}>{testLabel(field, tested)}</span>
                        {current && <span className="current-tag"> the plan now</span>}
                      </th>
                      <td>
                        <MiniStrip eligible={tested.eligible_population} intended={point.result.intended_reach} served={point.result.reached_participants}
                          capacity={tested.capacity} axisMax={axisMax} label={`Plan to scale with ${ASSUMPTION_QUESTIONS[field].title.toLowerCase()} at ${testLabel(field, tested)}`} />
                      </td>
                      <ResultCells prefix={`test:${field}:${point.input_value}`} result={point.result} />
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
    </section>
  );
}

function OtherDrafts({ scenario }: { scenario: Scenario }) {
  const { update } = useStore();
  const rows = compare(scenario);
  const axisMax = axisStop(Math.max(...rows.map(row => Math.max(row.scenario.eligible_population, row.scenario.capacity)), 1) * 1.04, PEOPLE_STOPS);
  return (
    <section className="work" aria-labelledby="work-drafts">
      <h2 className="part-title" id="work-drafts">Other drafts</h2>
      <p className="work-note">Side by side on one scale, in no order of merit.</p>
      <div className="table-wrap">
        <table className="strips">
          <thead>
            <tr><th scope="col">Draft</th><th scope="col">To scale</th>{TABLE_KEYS.map(key => <th scope="col" key={key}>{TABLE_HEADS[key]}</th>)}<th scope="col"><span className="visually-hidden">Use</span></th></tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id} className={row.isCurrent ? "is-current" : undefined}>
                <th scope="row">{row.label}{row.isCurrent && <span className="current-tag"> the plan now</span>}</th>
                <td>
                  {row.result && <MiniStrip eligible={row.scenario.eligible_population} intended={row.result.intended_reach} served={row.result.reached_participants}
                    capacity={row.scenario.capacity} axisMax={axisMax} label={`${row.label} to scale`} />}
                </td>
                <ResultCells prefix={`draft:${row.id}`} result={row.result} />
                <td>
                  {row.preset && !row.isCurrent && (
                    <button type="button" className="link" onClick={() => update(current => setScenario(current, applyPreset(current.scenario, row.preset?.id ?? "")))}>Start from this</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function KeepDraft() {
  const { state, evidence, update } = useStore();
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pinned, setPinned] = useState<readonly string[]>([]);
  const saved = listSavedVersions(state);
  const nameId = useId();

  const save = () => {
    const randomUUID = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? () => crypto.randomUUID() : null;
    const outcome = saveScenarioAs(state, evidence, name, new Date().toISOString(), randomUUID);
    if (!outcome.ok) { setMessage(outcome.reason); return; }
    update(() => outcome.state);
    setMessage(`Kept as "${outcome.version.nameAtSave}" for this session.`);
    setName("");
  };
  const restore = (versionId: string) => {
    const outcome = restoreVersion(state, evidence, versionId);
    if (!outcome.ok) { setMessage(outcome.reason); return; }
    update(() => outcome.state);
    setMessage("Restored.");
  };
  const togglePin = (versionId: string) => {
    setPinned(current => current.includes(versionId) ? current.filter(id => id !== versionId) : current.length >= 3 ? current : [...current, versionId]);
  };
  const live = pinned.filter(id => saved.some(version => version.versionId === id));
  const comparison = live.length >= 2 ? compareSaved(state, live) : null;

  return (
    <section className="work" aria-labelledby="work-keep">
      <h2 className="part-title" id="work-keep">Keep this draft</h2>
      <p className="work-note">Kept drafts last for this session only. Each is a fixed copy of the eight assumptions.</p>
      <p className="keep-form">
        <label htmlFor={nameId}>Name</label>
        <input id={nameId} type="text" value={name} onChange={event => setName(event.target.value)} maxLength={80} />
        <button type="button" className="button button-ink" onClick={save}>Keep</button>
      </p>
      {message && <p className="keep-message" role="status">{message}</p>}
      {saved.length > 0 && (
        <ul className="keep-list">
          {saved.map(version => (
            <li key={version.versionId}>
              <span className="keep-name">{version.name}{version.isApplied && <span className="current-tag"> the plan now</span>}</span>
              <label className="cite">
                <input type="checkbox" checked={pinned.includes(version.versionId)} onChange={() => togglePin(version.versionId)} />
                Pin beside others
              </label>
              {!version.isApplied && <button type="button" className="link" onClick={() => restore(version.versionId)}>Restore</button>}
            </li>
          ))}
        </ul>
      )}
      {comparison && !comparison.ok && <p className="keep-message">{comparison.reason}</p>}
      {comparison && comparison.ok && (
        <div className="table-wrap">
          <table className="ledger pinned">
            <thead>
              <tr>
                <th scope="col"><span className="visually-hidden">Line</span></th>
                {comparison.columns.map(column => <th scope="col" key={column.versionId}>{column.label.replace(" · ", ", ")}</th>)}
              </tr>
            </thead>
            <tbody>
              {INPUT_FIELDS.map(field => (
                <tr key={field}>
                  <th scope="row">{figureFromAssumption(field, state.scenario).label}</th>
                  {comparison.columns.map(column => <td key={column.versionId} className="num pencil">{formatAssumption(field, column.scenario)}</td>)}
                </tr>
              ))}
              {TABLE_KEYS.map((key, index) => (
                <tr key={key} className={index === 0 ? "ledger-break" : undefined}>
                  <th scope="row">= {TABLE_HEADS[key]}</th>
                  {comparison.columns.map(column => (
                    <td key={column.versionId} className={key === "capacity_gap" && column.result && column.result.capacity_gap > 0 ? "num is-over" : "num pencil"}>
                      {column.result
                        ? <span data-do-class="scenario-result" data-do-id={`kept:${column.versionId}:${key}`} data-do-part="value" data-do-raw={String(column.result[key])}>{formatResult(key, column.result)}</span>
                        : "not calculated"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {saved.length > 0 && live.length < 2 && <p className="work-note">Pin two or three kept drafts to read them side by side.</p>}
    </section>
  );
}

export function Assumed({ working }: { working: boolean }) {
  const { state, result, update, setInput, activeField } = useStore();
  const scenario = state.scenario;
  const active = matchingPreset(scenario);
  const Part = working ? "h2" : "h3";
  return (
    <>
      <p className="defaults-label">{PLANNING_DEFAULTS_LABEL}</p>
      {working && <p className="defaults-note">{PLANNING_DEFAULTS_DESCRIPTION}</p>}
      <div className="drafts" role="group" aria-label="Starting drafts">
        <span className="drafts-lead">Start from</span>
        {listPresets().map(preset => (
          <button key={preset.id} type="button" aria-pressed={active?.id === preset.id}
            onClick={() => update(current => setScenario(current, applyPreset(current.scenario, preset.id)))}>
            {preset.label}
          </button>
        ))}
      </div>
      <PlanDiagram scenario={scenario} result={result} onInput={setInput} active={activeField} />
      <section className="wlines" aria-labelledby="wlines-title">
        <Part className="part-title" id="wlines-title">The eight assumptions</Part>
        <div className="wlines-grid">
          {INPUT_FIELDS.map(field => <WritingLine key={field} field={field} />)}
        </div>
      </section>
      {working
        ? (
          <>
            <TestOne scenario={scenario} />
            <OtherDrafts scenario={scenario} />
            <KeepDraft />
          </>
        )
        : <p className="band-more"><Link className="link" to="/assumed">Test one assumption, read other drafts, keep this one</Link></p>}
    </>
  );
}
