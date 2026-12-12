import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  briefJson,
  composeBrief,
  DOMAIN_PLAIN_NAMES,
  exportJsonMark,
  figureFromAssumption,
  figureFromEstimate,
  figureFromLocalRecord,
  figureFromResult,
  INPUT_FIELDS,
  listEvidenceGaps,
  listHeadlineFigures,
  listNationalFigures,
  negationScope,
  PLANNING_BRIEF_HEADING,
  PLANNING_DEFAULTS_LABEL,
  REQUEST_SCOPE_NOTE,
  type ResultKey
} from "@kit";
import { Bracket, Figure } from "./Figure";
import { buildScales, type Scale } from "./scales";
import { Slip } from "./Seam";
import { useStore } from "./store";

const PERCENT: Scale = { min: 0, max: 100 };
const RESULT_KEYS: readonly ResultKey[] = [
  "intended_reach", "reached_participants", "capacity_gap", "program_resource_requirement",
  "fixed_program_cost", "variable_program_cost", "baseline_person_months", "alternative_person_months", "difference_person_months"
];
const stamp = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeStyle: "short" });

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** The sheet folded onto one page: the same three registers, the same marks, in the same order. */
export function Brief() {
  const { state, evidence, county } = useStore();
  const brief = useMemo(() => composeBrief(state, evidence), [state, evidence]);
  const json = useMemo(() => briefJson(brief), [brief]);

  const year = brief.context.evidence_year;
  const included = new Set(brief.burden_findings.map(estimate => estimate.estimate_id));
  const headlines = listHeadlineFigures(evidence.bundle).filter(headline => included.has(headline.figure.id));
  const domainOf = new Map(listNationalFigures(evidence.bundle).map(entry => [entry.figure.id, entry.domainId]));
  const findings = brief.burden_findings.map(estimate => ({ estimate, figure: figureFromEstimate(estimate, year) }));
  const scales = buildScales(findings.map(finding => finding.figure));
  const domains = [...new Set(findings.map(finding => domainOf.get(finding.figure.id) ?? "other"))];
  const localVersion = brief.context.local_context_id ?? evidence.local.manifest.artifact_version;
  const gaps = listEvidenceGaps(evidence, county);
  const scenario = brief.scenario;

  return (
    <main className="brief">
      <div className="brief-actions">
        <button type="button" className="button button-ink" onClick={() => window.print()}>Print or save as PDF</button>
        <button type="button" className="button" onClick={() => download("planning-brief.json", json)} {...exportJsonMark()}>Download JSON</button>
        <Link className="button button-quiet" to="/">Back to the sheet</Link>
      </div>
      <article className="page">
        <header className="page-head">
          <h1>{PLANNING_BRIEF_HEADING}</h1>
          <p>Generated {stamp.format(new Date(brief.generated_at))}. National evidence {brief.artifact_version}.{brief.context.local_context_id ? ` Local context ${localVersion}.` : " No local context is cited."}</p>
        </header>

        <section className="page-part part-measured" aria-labelledby="brief-measured">
          <h2 id="brief-measured">Measured</h2>
          <p className="part-meaning">Reviewed national evidence for {year}, then reviewed access context for {evidence.local.geography.geography_name}. The two are never combined.</p>
          <div className="brief-headlines">
            {headlines.map(headline => <Figure key={headline.figure.id} figure={headline.figure} size="headline" label={headline.plainLabel} scale={scales.get(headline.figure.unit) ?? null} />)}
          </div>
          <h3>All national findings in this brief</h3>
          {domains.map(domainId => (
            <div className="domain" key={domainId}>
              <h4 className="sub-title">{DOMAIN_PLAIN_NAMES[domainId] ?? domainId}</h4>
              {findings.filter(finding => (domainOf.get(finding.figure.id) ?? "other") === domainId).map(finding => (
                <Figure key={finding.figure.id} figure={finding.figure} scale={scales.get(finding.figure.unit) ?? null} nested={finding.figure.nestedIn !== null} />
              ))}
            </div>
          ))}
          <h3>Local context cited</h3>
          {brief.local_context.length === 0
            ? <p className="part-empty">No local indicator is cited in this brief.</p>
            : (
              <div className="domain">
                {brief.local_context.map(record => {
                  const figure = figureFromLocalRecord(record, localVersion);
                  return <Figure key={figure.id} figure={figure} scale={figure.unit === "percent" ? PERCENT : null} />;
                })}
              </div>
            )}
        </section>

        <section className="page-part part-assumed" aria-labelledby="brief-assumed">
          <h2 id="brief-assumed">Assumed</h2>
          <p className="defaults-label">{PLANNING_DEFAULTS_LABEL}</p>
          {scenario
            ? (
              <div className="brief-columns">
                <div>
                  <h3>The eight assumptions</h3>
                  {INPUT_FIELDS.map(field => <Figure key={field} figure={figureFromAssumption(field, scenario.input)} />)}
                </div>
                <div>
                  <h3>What follows from them</h3>
                  {RESULT_KEYS.map(key => <Figure key={key} figure={figureFromResult(key, scenario.input, scenario.result)} />)}
                </div>
              </div>
            )
            : <p className="part-empty">No plan is included.</p>}
        </section>

        <section className="page-part part-not-known" aria-labelledby="brief-not-known">
          <h2 id="brief-not-known">Not known</h2>
          <h3>Requests to local data owners</h3>
          <p className="seam-note">{REQUEST_SCOPE_NOTE}</p>
          {brief.data_requests.length === 0
            ? <p className="part-empty">No request is included in this brief.</p>
            : brief.data_requests.map(request => <Slip key={request.request_id} request={request} full fixed />)}
          <h3>What no request can answer</h3>
          <ul className="gap-list">
            {gaps.map(gap => (
              <li key={gap.id} className="gap" data-do-class="missing" data-do-id={gap.id}>
                <Bracket />
                <div className="gap-words">
                  <p className="gap-title">{gap.title}</p>
                  <p className="gap-statement">{gap.statement}</p>
                  <p className="gap-closure" data-do-part="qualifier">{gap.closureText}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="page-part part-boundaries" aria-labelledby="brief-boundaries">
          <h2 id="brief-boundaries">How to read this brief</h2>
          <ul className="boundaries" {...negationScope()}>
            {brief.warnings.map(warning => <li key={warning}>{warning}</li>)}
          </ul>
          {brief.evidence_freshness && brief.evidence_freshness.length > 0 && (
            <>
              <h3>Sources and their dates</h3>
              <ul className="sources">
                {brief.evidence_freshness.map(entry => (
                  <li key={`${entry.source_ref}:${entry.artifact_version}`}>{entry.source_name}: {entry.observation_vintage}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      </article>
    </main>
  );
}
