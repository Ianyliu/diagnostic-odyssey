import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  citeAllLocal,
  citeNoLocal,
  DOMAIN_PLAIN_NAMES,
  listEvidenceGaps,
  listHeadlineFigures,
  listLocalFigures,
  listNationalFigures,
  listNationalFindingStarts,
  LOCAL_GROUP_NAMES,
  nationalFindingRequestId,
  negationScope,
  requestFromNationalFinding,
  setLocalCited,
  upsertRequest,
  type LocalFigure,
  type NationalFigure
} from "@kit";
import { CountyAnnex } from "./CountyAnnex";
import { Bracket, Figure } from "./Figure";
import { buildScales, type Scale } from "./scales";
import { useStore } from "./store";

const PERCENT: Scale = { min: 0, max: 100 };

/** Plainer names for the two lead HRSA counts; every other row keeps its artifact label. */
const LEAD_LABELS: Readonly<Record<string, string>> = {
  "wv.hrsa.primary-care.designated-distinct-count": "Primary care shortage designations (HRSA)",
  "wv.hrsa.mental-health.designated-distinct-count": "Mental health shortage designations (HRSA)"
};

function FigureRecord({ entry }: { entry: NationalFigure }) {
  const { figure, estimate } = entry;
  return (
    <div className="record">
      <dl>
        <div><dt>Who it describes</dt><dd>{estimate.denominator}. {figure.population}.</dd></div>
        {figure.boundary && <div><dt>What it covers</dt><dd>{figure.boundary}</dd></div>}
        <div><dt>What it says</dt><dd>{figure.allowed}</dd></div>
        <div {...negationScope()}>
          <dt>It does not mean</dt>
          <dd><ul>{figure.prohibited.map(text => <li key={text}>{text}</li>)}</ul></dd>
        </div>
        {figure.limitations.length > 0 && (
          <div><dt>Limits</dt><dd><ul>{figure.limitations.map(text => <li key={text}>{text}</li>)}</ul></dd></div>
        )}
        <div>
          <dt>Source</dt>
          <dd>
            {figure.sourceLocator
              ? <a href={figure.sourceLocator} rel="noreferrer noopener" target="_blank">{figure.sourceRef}</a>
              : figure.sourceRef}
            , reviewed artifact {figure.artifactVersion}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export function Measured({ working }: { working: boolean }) {
  const { evidence, county, state, update, noteArrival } = useStore();
  const [openRecord, setOpenRecord] = useState<string | null>(null);

  const national = useMemo(() => listNationalFigures(evidence.bundle), [evidence]);
  const scales = useMemo(() => buildScales(national.map(entry => entry.figure)), [national]);
  const headlines = useMemo(() => listHeadlineFigures(evidence.bundle), [evidence]);
  const local = useMemo(() => listLocalFigures(evidence.local), [evidence]);
  const starts = useMemo(() => new Set(listNationalFindingStarts(evidence).map(start => start.estimate.estimate_id)), [evidence]);
  const workGap = useMemo(() => listEvidenceGaps(evidence, county).find(gap => gap.id === "gap.work-function") ?? null, [evidence, county]);

  const context = evidence.bundle.context;
  const place = evidence.local.geography.geography_name;
  const cited = new Set(state.localSelection.indicatorIds);
  // Headings step down one level at a time from the register title: h1 in focus, h2 otherwise.
  const Part = working ? "h2" : "h3";
  const Sub = working ? "h3" : "h4";

  const ask = (estimateId: string) => {
    const request = requestFromNationalFinding(evidence, estimateId);
    if (!request) return;
    noteArrival(request.request_id, "left");
    update(current => upsertRequest(current, request));
  };

  const nationalRow = (entry: NationalFigure, nested: boolean) => {
    const id = entry.figure.id;
    const open = openRecord === id;
    const asked = state.analystRequests.some(request => request.request_id === nationalFindingRequestId(id));
    return (
      <div className="row" key={id}>
        <Figure figure={entry.figure} scale={scales.get(entry.figure.unit) ?? null} nested={nested}>
          <span className="row-actions">
            <button type="button" className="link" aria-expanded={open} onClick={() => setOpenRecord(open ? null : id)}>
              {open ? "Close the record" : "Record"}
            </button>
            {starts.has(id) && (asked
              ? <Link className="link" to="/not-known">Asked: see Not known</Link>
              : <button type="button" className="link link-ask" onClick={() => ask(id)}>Ask for the local equivalent</button>)}
          </span>
        </Figure>
        {open && <FigureRecord entry={entry} />}
      </div>
    );
  };

  const domains = [...new Set(national.map(entry => entry.domainId))];
  const localRow = (entry: LocalFigure) => {
    const id = entry.figure.id;
    return (
      <div className="row" key={id}>
        <Figure figure={entry.figure} scale={entry.figure.unit === "percent" ? PERCENT : null} label={working ? entry.figure.label : (LEAD_LABELS[id] ?? entry.figure.label)}>
          {working && (
            <label className="cite">
              <input type="checkbox" checked={cited.has(id)} onChange={event => update(current => setLocalCited(current, evidence, id, event.target.checked))} />
              Cite in brief
            </label>
          )}
        </Figure>
      </div>
    );
  };
  const groups: LocalFigure["group"][] = ["primary-care", "mental-health", "census"];

  return (
    <>
      <section className="band band-national" aria-labelledby="band-national">
        <Part className="part-title" id="band-national">United States, {context.evidence_year}</Part>
        <p className="band-note">
          AHRQ Medical Expenditure Panel Survey. Adults {context.age_range.replace("-", " to ")} who reported current Long COVID symptoms at their interview.
        </p>
        {!working && (
          <>
            {headlines.map(headline => (
              <Figure key={headline.figure.id} figure={headline.figure} size="headline" label={headline.plainLabel} scale={scales.get(headline.figure.unit) ?? null} />
            ))}
            <p className="band-more"><Link className="link" to="/measured">All {national.length} national measures, with their records</Link></p>
          </>
        )}
        {working && domains.map(domainId => {
          const entries = national.filter(entry => entry.domainId === domainId);
          const parents = entries.filter(entry => entry.figure.nestedIn === null);
          return (
            <div className="domain" key={domainId}>
              <Sub className="sub-title">{DOMAIN_PLAIN_NAMES[domainId] ?? entries[0]?.domainLabel}</Sub>
              {parents.map(parent => (
                <div key={parent.figure.id}>
                  {nationalRow(parent, false)}
                  {entries.filter(entry => entry.figure.nestedIn === parent.estimate.measure_id).map(child => nationalRow(child, true))}
                </div>
              ))}
            </div>
          );
        })}
        {working && workGap && (
          <div className="domain">
            <Sub className="sub-title">{workGap.title}</Sub>
            <div className="fig fig-missing fig-ledger" data-do-class="missing" data-do-id={workGap.id}>
              <div className="fig-num"><Bracket /></div>
              <div className="fig-words">
                <span className="fig-label">{workGap.statement}</span>
                <span className="fig-qual" data-do-part="qualifier">{workGap.closureText}</span>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="band band-local" aria-labelledby="band-local">
        <Part className="part-title" id="band-local">{place}</Part>
        <p className="band-note">Access to care, from HRSA and the Census. None of it measures Long COVID, and no national figure can be scaled down to the state.</p>
        {!working && (
          <>
            {local.filter(entry => entry.lead).map(localRow)}
            <p className="band-more"><Link className="link" to="/measured">All {local.length} state indicators</Link></p>
          </>
        )}
        {working && (
          <>
            <p className="cite-bar">
              <span>{cited.size} of {local.length} cited in the brief.</span>
              <button type="button" className="link" onClick={() => update(current => citeAllLocal(current, evidence))}>Cite all</button>
              <button type="button" className="link" onClick={() => update(current => citeNoLocal(current, evidence))}>Cite none</button>
            </p>
            {groups.map(group => (
              <div className="domain" key={group}>
                <Sub className="sub-title">{LOCAL_GROUP_NAMES[group]}</Sub>
                {local.filter(entry => entry.group === group).map(localRow)}
              </div>
            ))}
          </>
        )}
      </section>

      <section className="annex" aria-labelledby="band-annex">
        <Part className="part-title" id="band-annex">Awaiting review</Part>
        {working
          ? <CountyAnnex />
          : (
            <p className="annex-note">
              {county.candidate.geography.county_count} counties, {county.candidate.indicators.length} indicators published by CDC PLACES.
              Not reviewed, so none of it can be cited. <Link className="link" to="/measured">Look at the county map</Link>
            </p>
          )}
      </section>
    </>
  );
}
