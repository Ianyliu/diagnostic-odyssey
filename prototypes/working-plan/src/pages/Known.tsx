import { useEffect, useState, type RefObject } from "react";
import type { LocalContextRecord } from "@diagnostic-odyssey/contracts";
import { getNationalFindingTemplate, nationalFindingEstimateIdFromDataRequestId } from "../model/app.ts";
import {
  familyScaleMax,
  formatGroundValue,
  groundGroups,
  isTotalRecord,
  quoteSentence,
  SHELVES,
  shortGroundLabel,
  type NationalFigure
} from "../model/evidence.ts";
import { selectedLocalContext } from "../model/workspace.ts";
import { hrefFor, type Route } from "../router.ts";
import { useStore } from "../state.tsx";
import { Whisker } from "../ui/charts.tsx";
import { Ink } from "../ui/materials.tsx";

function QuoteCard({ figure }: { figure: NationalFigure }) {
  const [copied, setCopied] = useState<string | null>(null);
  const sentence = quoteSentence(figure);
  const e = figure.estimate;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${sentence} Source: ${e.source_locator}; reviewed artifact ${e.artifact_version}.`);
      setCopied("Copied the sentence and its source.");
    } catch {
      setCopied("Copying is not available here; select the sentence and copy it.");
    }
  };
  return (
    <div className="quote sheet" id={`quote-${figure.id}`}>
      <div>
        <h4>Say it like this</h4>
        <p className="say">{sentence}</p>
        <p className="verbatim"><b>Precise wording from the reviewed release:</b> {e.allowed_interpretation}</p>
        <h4 className="dont-head">Not like this</h4>
        <ul className="dont" data-boundary="">
          {e.prohibited_interpretation.map(item => <li key={item}>{item}</li>)}
        </ul>
        <div className="quote-actions">
          <button type="button" className="btn btn-small btn-quiet" onClick={copy}>Copy the sentence</button>
          <span className="small muted" role="status">{copied ?? ""}</span>
        </div>
      </div>
      <div>
        <h4>Source</h4>
        <dl>
          <dt>Universe</dt><dd>{e.universe}</dd>
          <dt>Denominator</dt><dd>{e.denominator}</dd>
          <dt>Respondents</dt><dd>{e.unweighted_n ?? "—"} unweighted</dd>
          <dt>Interval</dt><dd>{e.interval_type}</dd>
          <dt>Method</dt><dd>{e.statistics_method}</dd>
          <dt>Weight</dt><dd>{e.weight_variable}</dd>
          <dt>Locator</dt><dd>{e.source_locator}</dd>
          <dt>Release</dt><dd>{e.artifact_version}</dd>
        </dl>
        <h4 className="limits-head">Limitations</h4>
        <ul className="limits">{e.limitations.map(item => <li key={item}>{item}</li>)}</ul>
      </div>
    </div>
  );
}

function FigureRow({ figure, figures, open, onToggle }: { figure: NationalFigure; figures: NationalFigure[]; open: boolean; onToggle: () => void }) {
  const { state, dispatch } = useStore();
  const parent = figure.parentId ? figures.find(candidate => candidate.id === figure.parentId) ?? null : null;
  const template = getNationalFindingTemplate(figure.id);
  const asked = state.analystDataRequests.some(request => nationalFindingEstimateIdFromDataRequestId(request.request_id) === figure.id);
  const featured = state.featured.includes(figure.id);
  return (
    <div className={`row${parent ? " is-nested" : ""}`} id={`row-${figure.id}`}>
      <div className="row-label">
        <h3>{figure.plain}</h3>
        <p className="official">{figure.official}</p>
        {parent ? <p className="nested-note">Part of “{parent.plain.toLowerCase()}” above. Already counted in it; do not add the two.</p> : null}
        {figure.caution && !parent ? <p className="nested-note muted">{figure.caution}</p> : null}
      </div>
      <div className="row-figure">
        <div className="figure-line"><Ink figure={figure} /><span className="unit">{figure.unitPhrase}</span></div>
        <Whisker figure={figure} max={familyScaleMax(figures, figure)} parent={parent} />
        <span className="ci">{figure.intervalText}{figure.typicalRange ? ` · Typical Range ${figure.typicalRange.p25}–${figure.typicalRange.p75}, median ${figure.typicalRange.p50}` : ""}</span>
      </div>
      <div className="row-actions">
        <button type="button" className="btn btn-small btn-quiet" aria-expanded={open} aria-controls={`quote-${figure.id}`} onClick={onToggle}>
          {open ? "Close quote card" : "Quote and source"}
        </button>
        <label className="feature-toggle">
          <input type="checkbox" checked={featured} onChange={() => dispatch({ type: "toggle-featured", estimateId: figure.id })} />
          Feature on the Brief
        </label>
      </div>
      {template ? (
        <div className="ask-local row-span">
          <p className="small"><span className="tag tag-blank">Local question</span> {template.decisionQuestion}</p>
          {asked
            ? <p className="small">Asked. <a className="linkish" href={hrefFor("unknown")}>See it under Unknown →</a></p>
            : <div><button type="button" className="btn btn-small btn-you" onClick={() => dispatch({ type: "add-national-request", estimateId: figure.id })}>Ask this locally</button> <span className="small muted">Creates a data request. The national figure is cited as context only.</span></div>}
        </div>
      ) : null}
      {open ? <QuoteCard figure={figure} /> : null}
    </div>
  );
}

function GroundRecord({ record, included, total }: { record: LocalContextRecord; included: boolean; total?: boolean }) {
  const { dispatch, pilotIndicatorId } = useStore();
  const attached = pilotIndicatorId === record.indicator_id;
  const value = typeof record.value === "number" ? record.value : null;
  const id = `ground-${record.indicator_id}`;
  const attach = (
    <button type="button" className="linkish attach" aria-pressed={attached} onClick={() => dispatch(attached ? { type: "clear-pilot-context" } : { type: "attach-pilot-context", indicatorId: record.indicator_id })}>
      {attached ? "Beside the plan ✓" : "Show beside the plan"}
    </button>
  );
  if (total) {
    return (
      <div className="ground-total">
        <input id={id} type="checkbox" checked={included} onChange={event => dispatch({ type: "local-context", indicatorId: record.indicator_id, selected: event.target.checked })} aria-label={`Include in Brief: ${record.label}`} />
        <span className="m-ground" data-fact={record.indicator_id}>{formatGroundValue(record)}</span>
        <label htmlFor={id} className="small">{record.label}</label>
        {attach}
      </div>
    );
  }
  const acs = record.unit === "percent";
  const formatted = formatGroundValue(record);
  const [figure, ...rest] = formatted.split(" ±");
  return (
    <div className="g-row">
      <input id={id} type="checkbox" checked={included} onChange={event => dispatch({ type: "local-context", indicatorId: record.indicator_id, selected: event.target.checked })} aria-label={`Include in Brief: ${record.label}`} />
      <label htmlFor={id} className="g-label">{acs ? record.label : shortGroundLabel(record)}</label>
      <span className="g-value m-ground" data-fact={record.indicator_id}>{rest.length ? <>{figure}<small> ±{rest.join(" ±")}</small></> : formatted}</span>
      <div className="g-viz" aria-hidden="true">
        {acs && value !== null ? (
          <span className="acs-bar">
            <b style={{ width: `${Math.min(100, value)}%` }} />
            {record.margin_of_error !== null ? <s style={{ left: `${Math.max(0, value - record.margin_of_error)}%`, width: `${Math.max(0.6, 2 * record.margin_of_error)}%` }} /> : null}
          </span>
        ) : value !== null && value > 0 ? (
          <span className="units">{Array.from({ length: Math.min(150, value) }, (_, index) => <i key={index} />)}</span>
        ) : <span className="units is-empty">none</span>}
      </div>
      <div className="g-attach">{attach}</div>
    </div>
  );
}

function Ground() {
  const { evidence, state, dispatch } = useStore();
  if (evidence.localContextStatus !== "loaded" || !evidence.localContext) {
    return (
      <section className="ground ground-frame" id="ground" aria-labelledby="ground-title">
        <h2 id="ground-title">West Virginia ground</h2>
        <p>The reviewed West Virginia context could not be loaded, so none is shown or exported. National evidence is unaffected. ({evidence.localContextError})</p>
      </section>
    );
  }
  const artifact = evidence.localContext;
  const selected = new Set(selectedLocalContext(evidence, state).map(record => record.indicator_id));
  return (
    <section className="ground ground-frame" id="ground" aria-labelledby="ground-title">
      <div className="ground-head">
        <p className="kicker"><span className="glyph glyph-ink" aria-hidden="true" /> Known · West Virginia ground · state level</p>
        <h2 id="ground-title">Where a pilot would run.</h2>
        <p className="lead">Reviewed statewide access conditions from HRSA and the 2024 Census ACS. They describe the setting, not Long COVID, and they never change or rescale the national figures. There are no county figures here.</p>
        <div className="ground-tools">
          <span className="tag" role="status">In the Brief: {selected.size} of {artifact.indicators.length}</span>
          <button type="button" className="btn btn-small btn-quiet" onClick={() => dispatch({ type: "local-context-all", selected: true })}>Include all</button>
          <button type="button" className="btn btn-small btn-quiet" onClick={() => dispatch({ type: "local-context-all", selected: false })}>Include none</button>
        </div>
      </div>
      <div className="ground-groups">
        {groundGroups(artifact).map(group => (
          <div className="ground-group" key={group.id} id={`ground-${group.id}`}>
            <h3>{group.title}</h3>
            <p>{group.note}</p>
            {group.records.filter(isTotalRecord).map(record => <GroundRecord key={record.indicator_id} record={record} included={selected.has(record.indicator_id)} total />)}
            {group.records.filter(record => !isTotalRecord(record)).map(record => <GroundRecord key={record.indicator_id} record={record} included={selected.has(record.indicator_id)} />)}
          </div>
        ))}
      </div>
      <p className="small muted ground-foot">Designation counts are distinct HRSA designations, not people, and not a calibrated severity scale. A missing designation is not evidence that there is no shortage.</p>
    </section>
  );
}

export function Known({ headingRef, route }: { headingRef: RefObject<HTMLHeadingElement | null>; route: Route }) {
  const { figures } = useStore();
  const focus = route.params.get("f");
  const [open, setOpen] = useState<Set<string>>(() => new Set(focus ? [focus] : []));
  useEffect(() => {
    if (!focus) return;
    setOpen(current => new Set([...current, focus]));
    window.requestAnimationFrame(() => document.getElementById(`row-${focus}`)?.scrollIntoView({ block: "start" }));
  }, [focus]);
  const toggle = (id: string) => setOpen(current => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  return (
    <div className="wrap page">
      <header className="page-head">
        <p className="kicker"><span className="glyph glyph-ink" aria-hidden="true" /> Known · evidence</p>
        <h1 ref={headingRef} tabIndex={-1}>What the evidence shows</h1>
        <p className="lead">Reviewed figures, printed in black. Each opens a card with its source and interval, and with how it can and cannot be quoted. National figures and West Virginia conditions sit on separate shelves and never mix.</p>
      </header>
      <div className="known-layout">
        <nav className="index" aria-label="On this page">
          <span className="kicker index-group">United States · national</span>
          {SHELVES.map(shelf => (
            <a key={shelf.id} href={`#shelf-${shelf.id}`} onClick={event => { event.preventDefault(); document.getElementById(`shelf-${shelf.id}`)?.scrollIntoView(); }}>
              {shelf.title}<span className="mono muted">{figures.filter(figure => figure.shelf === shelf.id).length}</span>
            </a>
          ))}
          <a href="#shelf-work" onClick={event => { event.preventDefault(); document.getElementById("shelf-work")?.scrollIntoView(); }}>Work and function<span className="mono muted">0</span></a>
          <span className="kicker index-group">West Virginia · state</span>
          <a href="#ground" onClick={event => { event.preventDefault(); document.getElementById("ground")?.scrollIntoView(); }}>Access conditions<span className="mono muted">34</span></a>
        </nav>
        <div>
          {SHELVES.map(shelf => (
            <section className="shelf" key={shelf.id} id={`shelf-${shelf.id}`} aria-labelledby={`shelf-title-${shelf.id}`}>
              <div className="shelf-head">
                <h2 id={`shelf-title-${shelf.id}`}>{shelf.title}</h2>
                <p>{shelf.question}</p>
              </div>
              {figures.filter(figure => figure.shelf === shelf.id).map(figure => (
                <FigureRow key={figure.id} figure={figure} figures={figures} open={open.has(figure.id)} onToggle={() => toggle(figure.id)} />
              ))}
            </section>
          ))}
          <section className="shelf" id="shelf-work" aria-labelledby="shelf-title-work">
            <div className="shelf-head"><h2 id="shelf-title-work">Work and function</h2><p>Not measured in this release.</p></div>
            <div className="work-blank">
              <span className="tag tag-blank">Not measured</span>
              <p>Edition 01 releases no work or function measures. This shelf stays empty rather than borrowing a figure from another measure.</p>
            </div>
          </section>
          <Ground />
        </div>
      </div>
    </div>
  );
}
