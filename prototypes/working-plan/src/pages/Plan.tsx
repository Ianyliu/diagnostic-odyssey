import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import type { ScenarioResult } from "@diagnostic-odyssey/contracts";
import { createPlanningScenarioDefaults, formatLocalContextValue, PILOT_STRATEGY_PRESETS, PLANNING_DEFAULTS_DESCRIPTION, PLANNING_DEFAULTS_LABEL, type PilotNumericField, type SensitivityField } from "../model/app.ts";
import { people, peopleField, personMonths, sensitivityTable, thresholdView, usd, workingFor } from "../model/planView.ts";
import { decodeSketch, encodeSketch } from "../model/sketchLink.ts";
import { restoreVersion, saveVersion } from "../model/versions.ts";
import { activePresetId, draftEvaluation, pilotLocalContext, SENSITIVITY_FIELDS, sensitivityStatus } from "../model/workspace.ts";
import { hrefFor, type Route } from "../router.ts";
import { useStore } from "../state.tsx";
import { MonthsBars, PeopleFieldView, ResourceBar, ThresholdChart } from "../ui/charts.tsx";
import { Pencil, Result } from "../ui/materials.tsx";

function LineError({ fields }: { fields: PilotNumericField[] }) {
  const { state } = useStore();
  const { errors } = draftEvaluation(state);
  const messages = fields.flatMap(field => errors[field] ? [errors[field]] : []);
  if (messages.length === 0) return null;
  return <p className="line-error" role="alert">Not applied: {messages.join(" ")}</p>;
}

function Worksheet({ result }: { result: ScenarioResult | null }) {
  const { state } = useStore();
  const s = state.scenario;
  const working = result ? workingFor(s, result) : null;
  const { formError, applied } = draftEvaluation(state);
  return (
    <article className="sheet worksheet" aria-labelledby="worksheet-title">
      <h2 id="worksheet-title" className="sr-only">The plan, line by line</h2>
      {!applied ? <p className="banner" role="status">The draft below has a value that cannot be applied. Results show the last applied plan. {formError ?? ""}</p> : null}
      <div className="line">
        <span className="line-no">01</span>
        <div className="line-text">
          We assume <Pencil field="eligible_population" /> adults in the catchment could be eligible for the pilot.
          <LineError fields={["eligible_population"]} />
        </div>
      </div>
      <div className="line">
        <span className="line-no">02</span>
        <div className="line-text">
          We aim to reach <Pencil field="reach" /> of them{result && working ? <>: <Result fact="plan.intended_reach" text={people(result.intended_reach)} working={working.intended} /> intended participants.</> : "."}
          <LineError fields={["reach"]} />
        </div>
      </div>
      <div className="line">
        <span className="line-no">03</span>
        <div className="line-text">
          The program has modeled capacity for <Pencil field="capacity" /> participants
          {result && working ? (
            <>, so <Result fact="plan.reached_participants" text={people(result.reached_participants)} working={working.reached} /> are within it
              {result.capacity_gap > 0
                ? <> and <Result fact="plan.capacity_gap" text={people(result.capacity_gap)} working={working.gap} /> intended participants are beyond it.</>
                : <> and <Result fact="plan.capacity_gap" text="0" working={working.gap} /> are beyond it.</>}
            </>
          ) : "."}
          <LineError fields={["capacity"]} />
          <p className="line-note">Beyond modeled capacity means the arithmetic cannot include them. It says nothing about what happens to those people.</p>
        </div>
      </div>
      <div className="line">
        <span className="line-no">04</span>
        <div className="line-text">
          Today we assume recognition and referral take about <Pencil field="baseline_window_months" /> months; with navigation support we plan for <Pencil field="alternative_window_months" />, over a <Pencil field="horizon_months" />-month horizon.
          {result && working ? <> For the participants within capacity that is <Result fact="plan.difference_person_months" text={personMonths(result.difference_person_months)} working={working.difference} /> of assumed difference in unresolved recognition time.</> : null}
          <LineError fields={["baseline_window_months", "alternative_window_months", "horizon_months"]} />
          <p className="line-note">An assumed difference, not an observed or predicted effect.</p>
        </div>
      </div>
      <div className="line">
        <span className="line-no">05</span>
        <div className="line-text">
          Running it would take <Pencil field="fixed_cost" /> plus <Pencil field="per_participant_cost" /> per participant
          {result && working ? <>: a resource requirement of <Result fact="plan.program_resource_requirement" text={usd(result.program_resource_requirement)} working={working.resources} />.</> : "."}
          <LineError fields={["fixed_cost", "per_participant_cost"]} />
          <p className="line-note">Planned spending on the program, not a saving or a return. Expanding capacity is not costed here.</p>
        </div>
      </div>
    </article>
  );
}

function Picture({ result }: { result: ScenarioResult | null }) {
  const { state, evidence } = useStore();
  const field = result ? peopleField(state.scenario.eligible_population, result) : null;
  const beside = pilotLocalContext(evidence, state);
  return (
    <aside className="sheet picture" aria-label="The plan, drawn">
      <div>
        <h2>People</h2>
        {field && result ? <PeopleFieldView field={field} result={result} /> : <p className="muted">Nothing to draw for this draft.</p>}
      </div>
      <div>
        <h2>Time to recognition</h2>
        {result ? <MonthsBars scenario={state.scenario} result={result} /> : null}
      </div>
      <div>
        <h2>Resources</h2>
        {result ? <ResourceBar result={result} /> : null}
      </div>
      {beside ? (
        <div className="citation">
          <p className="kicker">Beside the plan · West Virginia ground</p>
          <p><b>{beside.label}</b>: <span className="m-ground">{formatLocalContextValue(beside)}</span>. Implementation context only; it never changes the arithmetic.</p>
        </div>
      ) : (
        <p className="small muted">You can set a West Virginia condition beside the plan from <a className="linkish" href={`${hrefFor("known")}`}>Known › West Virginia ground</a>. It is context and never changes the arithmetic.</p>
      )}
      <p className="picture-note">Every mark here is drawn by the planning engine from your assumptions. It shows what the plan would require, not what it would achieve.</p>
    </aside>
  );
}

function AskButton({ field }: { field: SensitivityField }) {
  const { state, dispatch } = useStore();
  const status = sensitivityStatus(state, field);
  if (status === "absent") return <button type="button" className="btn btn-small btn-you" onClick={() => dispatch({ type: "add-sensitivity-request", field })}>Turn into a local question</button>;
  if (status === "stale") return (
    <>
      <span className="tag tag-you">Your plan changed since you asked</span>
      <button type="button" className="btn btn-small btn-you" onClick={() => dispatch({ type: "refresh-request", requestId: `session.sensitivity.${field}` })}>Refresh the question</button>
    </>
  );
  return <><span className="tag tag-you">Asked · current</span><a className="linkish small" href={hrefFor("unknown")}>See it under Unknown →</a></>;
}

function Sensitivity() {
  const { state } = useStore();
  return (
    <section className="moves" aria-labelledby="moves-title">
      <div className="section-head">
        <p className="kicker">Assumed · sensitivity</p>
        <h2 id="moves-title">Which assumption moves the plan most?</h2>
        <p>Each assumption is nudged one at a time by the production sensitivity rule; every other assumption stays put. When an output does not change, its row is greyed. The most influential assumptions are the ones worth turning into a local question.</p>
      </div>
      <div className="moves-grid">
        {SENSITIVITY_FIELDS.map(field => {
          const table = sensitivityTable(state.scenario, field);
          const rows: [string, keyof typeof table.moves, (r: ScenarioResult) => string][] = [
            ["Within modeled capacity", "reached", r => people(r.reached_participants)],
            ["Beyond modeled capacity", "gap", r => people(r.capacity_gap)],
            ["Assumed person-month difference", "difference", r => people(r.difference_person_months)],
            ["Resource requirement", "resources", r => usd(r.program_resource_requirement)]
          ];
          return (
            <article className="sheet sens" key={field} aria-labelledby={`sens-${field}`}>
              <div>
                <h3 id={`sens-${field}`}>{table.title}</h3>
                <p>{table.question}</p>
                <div className="sens-ask"><AskButton field={field} /></div>
              </div>
              {table.error ? <p role="alert">{table.error}</p> : (
                <div className="sens-table-wrap" data-scroll-region="" tabIndex={0} aria-label={`${table.title} sensitivity table`}>
                  <table>
                    <thead>
                      <tr><th scope="col"><span className="sr-only">Output</span></th>{table.columns.map(column => <th scope="col" key={column.input} className={column.current ? "is-current" : ""}>{column.inputLabel}{column.current ? <span className="sr-only"> (current)</span> : null}</th>)}</tr>
                    </thead>
                    <tbody>
                      {rows.map(([label, key, pick]) => (
                        <tr key={key} className={table.moves[key] ? "" : "flat"}>
                          <th scope="row">{label}</th>
                          {table.columns.map(column => <td key={column.input} className={column.current ? "is-current" : ""} data-fact={`sens.${field}.${column.input}.${key}`}>{pick(column.result)}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {table.error ? null : (
                <ol className="sens-list" aria-label={`${table.title}: each tested value`}>
                  {table.columns.map(column => (
                    <li key={column.input} className={column.current ? "is-current" : ""}>
                      <span className="sens-input">{column.inputLabel}{column.current ? " · current" : ""}</span>
                      <dl>
                        {rows.map(([label, key, pick]) => <div key={key} className={table.moves[key] ? "" : "flat"}><dt>{label}</dt><dd>{pick(column.result)}</dd></div>)}
                      </dl>
                    </li>
                  ))}
                </ol>
              )}
            </article>
          );
        })}
      </div>
      <Threshold />
    </section>
  );
}

function Threshold() {
  const { state } = useStore();
  const view = thresholdView(state.scenario);
  if ("unavailable" in view) return <article className="sheet threshold"><p>Capacity threshold unavailable: {view.unavailable}</p></article>;
  return (
    <article className="sheet threshold" aria-labelledby="threshold-title">
      <div>
        <h3 id="threshold-title">Capacity that covers every intended participant</h3>
        <p className="lead">Modeled capacity equal to intended reach: <b className="mono" data-fact="threshold.break_even">{people(view.breakEven)}</b>.</p>
        <p>Current modeled capacity is <b className="mono">{people(view.current)}</b>, which {view.sufficient ? "covers every intended participant" : "leaves some intended participants beyond it"}. Past the threshold, more capacity changes nothing in this arithmetic.</p>
      </div>
      <ThresholdChart view={view} />
    </article>
  );
}

function Versions() {
  const { evidence, state, dispatch, library, setLibrary, pilotIndicatorId } = useStore();
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const families = library.catalog.families;
  const save = (event: FormEvent) => {
    event.preventDefault();
    const outcome = saveVersion(evidence, library, state.scenario, pilotIndicatorId, name);
    setMessage(outcome.message);
    if (outcome.ok) {
      setLibrary(outcome.library);
      if (outcome.activated) dispatch({ type: "activate", scenario: outcome.activated });
      setName("");
    }
  };
  const restore = (versionId: string) => {
    const planned = restoreVersion(evidence, library, versionId);
    if (!planned.ok) { setMessage(planned.reason); return; }
    dispatch({ type: "activate", scenario: planned.plan.scenario });
    dispatch(planned.plan.pilotIndicatorId ? { type: "attach-pilot-context", indicatorId: planned.plan.pilotIndicatorId } : { type: "clear-pilot-context" });
    setMessage(`Restored. Results were recalculated from the saved inputs.${planned.plan.pilotContextNote ? ` ${planned.plan.pilotContextNote}` : ""}`);
  };
  const makeLink = async () => {
    const url = `${window.location.href.split("#")[0]}#/plan?sketch=${encodeSketch(state.scenario)}`;
    setLink(url);
    try { await navigator.clipboard.writeText(url); setMessage("Copied a link to these eight synthetic numbers."); } catch { setMessage("Select the link below and copy it."); }
  };
  const isSavedFamily = families.some(family => family.scenarioId === state.scenario.scenario_id);
  return (
    <section className="versions" aria-label="Keeping this sketch">
      <div className="sheet">
        <h3>Saved versions <span className="tag">this tab only</span></h3>
        <p className="small muted">The production saved-scenario library, in its default scope: kept in this browser tab, cleared when the tab closes. Names stay on this device; do not use sensitive names.</p>
        <form onSubmit={save}>
          {isSavedFamily ? null : <input type="text" value={name} onChange={event => setName(event.target.value)} aria-label="Name for this sketch" placeholder="Name this sketch" maxLength={80} />}
          <button type="submit" className="btn btn-small btn-quiet">{isSavedFamily ? "Save a new version" : "Save"}</button>
        </form>
        {families.length > 0 ? (
          <ol>
            {families.flatMap(family => family.versionIds.map((versionId, index) => (
              <li key={versionId}>
                <span>{family.currentName} <span className="mono muted">v{index + 1}</span></span>
                <button type="button" className="btn btn-small btn-quiet" onClick={() => restore(versionId)}>Restore</button>
              </li>
            )))}
          </ol>
        ) : null}
        <p className="status-line" role="status">{message}</p>
      </div>
      <div className="sheet">
        <h3>Link to these numbers <span className="tag tag-you">experimental</span></h3>
        <p className="small muted">A prototype convenience for synthetic sketches only. The link carries the eight numeric assumptions and nothing else: no names, requests or selections. It is not a way to keep real planning work; saved versions are.</p>
        <div className="experimental">
          <button type="button" className="btn btn-small btn-quiet" onClick={makeLink}>Copy a link to these synthetic numbers</button>
          {link ? <p className="small mono">{link}</p> : null}
        </div>
      </div>
    </section>
  );
}

export function Plan({ headingRef, route }: { headingRef: RefObject<HTMLHeadingElement | null>; route: Route }) {
  const { state, dispatch, result } = useStore();
  const sketch = route.params.get("sketch");
  const [fromLink, setFromLink] = useState<"applied" | "rejected" | null>(null);
  const appliedSketch = useRef<string | null>(null);
  useEffect(() => {
    if (!sketch || appliedSketch.current === sketch) return;
    appliedSketch.current = sketch;
    const scenario = decodeSketch(sketch, createPlanningScenarioDefaults());
    if (scenario) dispatch({ type: "activate", scenario });
    setFromLink(scenario ? "applied" : "rejected");
  }, [sketch, dispatch]);
  const active = activePresetId(state.scenario);
  return (
    <div className="wrap page">
      <header className="page-head">
        <p className="kicker"><span className="glyph glyph-you" aria-hidden="true" /> Assumed · Strategy Lab</p>
        <h1 ref={headingRef} tabIndex={-1}>Sketch a pilot</h1>
        <p className="lead">Everything in colour is yours: <span className="legend-inline">underlined numbers are assumptions you set; boxed numbers are worked out from them</span> by Diagnostic Odyssey's planning engine. None of it is evidence that the pilot would work.</p>
      </header>
      {fromLink === "applied" ? <p className="banner" role="status">Opened from an experimental link: these are synthetic assumptions, applied through the production validator. Nothing else came with the link.</p> : null}
      {fromLink === "rejected" ? <p className="banner" role="alert">That link's numbers could not be applied, so the plan is unchanged.</p> : null}
      <div className="presets" role="group" aria-label="Starting sketches">
        {PILOT_STRATEGY_PRESETS.map(preset => (
          <button type="button" key={preset.id} className="preset" aria-pressed={active === preset.id} onClick={() => dispatch({ type: "preset", presetId: preset.id })}>
            <strong>{preset.label}</strong>
            <span>{preset.summary}</span>
          </button>
        ))}
      </div>
      <p className="defaults-note"><b>{PLANNING_DEFAULTS_LABEL}.</b> {PLANNING_DEFAULTS_DESCRIPTION}</p>
      <div className="plan-grid">
        <Worksheet result={result} />
        <Picture result={result} />
      </div>
      <Sensitivity />
      <Versions />
    </div>
  );
}
