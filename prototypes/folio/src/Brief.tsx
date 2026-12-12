import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  BRIEF_HEADLINE_BOUNDARY,
  briefJson,
  composeBrief,
  DOMAIN_PLAIN_NAMES,
  exportJsonMark,
  figureFromAssumption,
  figureFromEstimate,
  figureFromLocalRecord,
  figureFromResult,
  figureMark,
  INPUT_FIELDS,
  listEvidenceGaps,
  listHeadlineFigures,
  negationScope,
  PLANNING_BRIEF_HEADING,
  PLANNING_DEFAULTS_LABEL,
  qualifierMark,
  REQUEST_SCOPE_NOTE,
  RESULT_COPY,
  valueMark,
  type ResultKey
} from "@kit";
import { Blank, Figure, FigureRow } from "./Figure.tsx";
import { useWorkspace } from "./workspace.tsx";

const RESULTS: readonly ResultKey[] = [
  "intended_reach",
  "reached_participants",
  "capacity_gap",
  "program_resource_requirement",
  "fixed_program_cost",
  "variable_program_cost",
  "difference_person_months"
];

/** The issued brief: the application's own composed brief, typeset as a document. */
export function Brief() {
  const { state, evidence, county, national } = useWorkspace();
  const brief = useMemo(() => composeBrief(state, evidence), [state, evidence]);
  useEffect(() => {
    // A block body: newer browsers return a promise from scrollTo, and an effect must not return one.
    window.scrollTo(0, 0);
  }, []);

  const year = brief.context.evidence_year;
  const included = new Set(brief.burden_findings.map(estimate => estimate.estimate_id));
  const headlines = listHeadlineFigures(evidence.bundle).filter(headline => included.has(headline.estimate.estimate_id));
  const domains = [...new Set(national.map(entry => entry.domainId))];
  const domainOf = new Map(national.map(entry => [entry.figure.id, entry.domainId]));
  const gaps = listEvidenceGaps(evidence, county);
  const place = evidence.local.geography.geography_name;
  const generated = new Date(brief.generated_at);

  const download = () => {
    const url = URL.createObjectURL(new Blob([briefJson(brief)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${brief.artifact_version}-planning-brief.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <main id="main" tabIndex={-1} className="brief">
      <div className="brief-page">
        <header className="brief-head">
          <p className="brief-kind">Planning brief, {place}</p>
          <h1 className="brief-title">{PLANNING_BRIEF_HEADING}</h1>
          <dl className="brief-meta">
            <dt>Issued</dt>
            <dd>
              <time dateTime={brief.generated_at}>{generated.toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" })}</time>
            </dd>
            <dt>National evidence</dt>
            <dd>{brief.artifact_version}</dd>
            <dt>Local context</dt>
            <dd>{brief.context.local_context_id ?? "none cited"}</dd>
          </dl>
          <p className="brief-actions">
            <button type="button" className="button" onClick={() => window.print()}>Print or save as PDF</button>
            <button type="button" className="button button-quiet" onClick={download} {...exportJsonMark()}>Download JSON</button>
            <Link className="button button-quiet" to="/c/assumed">Back to the draft</Link>
          </p>
        </header>

        <section className="brief-section" aria-labelledby="brief-measured">
          <h2 id="brief-measured">What is measured</h2>
          <dl className="brief-headlines">
            {headlines.map(headline => (
              <div key={headline.figure.id}>
                <dt><Figure figure={headline.figure} /></dt>
                <dd>{headline.figure.label}</dd>
              </div>
            ))}
          </dl>
          <p className="brief-boundary">{BRIEF_HEADLINE_BOUNDARY}</p>
        </section>

        <section className="brief-section" aria-labelledby="brief-boundaries">
          <h2 id="brief-boundaries">How to read every figure in this brief</h2>
          <ul className="brief-warnings" {...negationScope()}>
            {brief.warnings.map(warning => <li key={warning}>{warning}</li>)}
          </ul>
        </section>

        <section className="brief-section" aria-labelledby="brief-assumed">
          <h2 id="brief-assumed">What is assumed</h2>
          <p className="defaults-label">{PLANNING_DEFAULTS_LABEL}</p>
          {brief.scenario ? (
            <>
              <table className="ftable brief-table">
                <caption>The eight planning assumptions. Each is yours; none is a finding.</caption>
                <tbody>
                  {INPUT_FIELDS.map(field => {
                    const figure = figureFromAssumption(field, brief.scenario!.input);
                    return (
                      <tr key={field} className="brow" {...figureMark(figure)}>
                        <th scope="row">{figure.label}</th>
                        <td className="frow-value brief-pen"><span {...valueMark(figure)}>{figure.valueText}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <table className="ftable brief-table">
                <caption>What follows from them, by arithmetic</caption>
                <tbody>
                  {RESULTS.map(key => {
                    const figure = figureFromResult(key, brief.scenario!.input, brief.scenario!.result);
                    return (
                      <tr key={key} className="brow" {...figureMark(figure)}>
                        <th scope="row">{figure.label}</th>
                        <td className="frow-value brief-calc">
                          <span aria-hidden="true">= </span>
                          <span {...valueMark(figure)}>{figure.valueText}</span>
                        </td>
                        <td className="frow-note">
                          <span className="brief-qualifier" {...qualifierMark()}>{figure.qualifiers.join("; ")}.</span>{" "}
                          <span className="brief-formula">Worked out as {RESULT_COPY[key].formula}.</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          ) : (
            <p>The assumptions do not make a valid plan, so no plan is included.</p>
          )}
        </section>

        <section className="brief-section" aria-labelledby="brief-unknown">
          <h2 id="brief-unknown">What is not known</h2>
          <h3>Asked of local data owners</h3>
          {brief.data_requests.length === 0 ? (
            <p>No request is included in this brief.</p>
          ) : (
            <ol className="brief-requests">
              {brief.data_requests.map(request => (
                <li key={request.request_id}>
                  <p className="brief-request-question">{request.target_question}</p>
                  <p><span className="letter-key">To</span> {request.likely_source_owner}</p>
                  <p>{request.rationale}</p>
                  <p><span className="letter-key">Asks for</span> {request.fields_needed.join("; ")}.</p>
                  <p><span className="letter-key">Privacy</span> {request.feasibility_privacy_notes}</p>
                </li>
              ))}
            </ol>
          )}
          <p className="fine-print">{REQUEST_SCOPE_NOTE}</p>
          <h3>Not measured, and not something a request can supply</h3>
          <ul className="gaps">
            {gaps.map(gap => (
              <li key={gap.id}>
                <Blank id={gap.id} />
                <p className="gap-title">{gap.title}</p>
                <p className="gap-text">{gap.statement}</p>
                <p className="gap-closure">{gap.closureText}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="brief-section brief-appendix" aria-labelledby="brief-national">
          <h2 id="brief-national">Appendix A. National findings, {year}</h2>
          <table className="ftable">
            <thead>
              <tr>
                <th scope="col">Measure</th>
                <th scope="col" className="frow-value">Estimate</th>
                <th scope="col">Range</th>
                <th scope="col">Read it as</th>
              </tr>
            </thead>
            {domains.map(domainId => {
              const rows = brief.burden_findings.filter(estimate => domainOf.get(estimate.estimate_id) === domainId);
              if (rows.length === 0) return null;
              return (
                <tbody key={domainId}>
                  <tr className="ftable-group">
                    <th colSpan={4} scope="colgroup">{DOMAIN_PLAIN_NAMES[domainId] ?? domainId}</th>
                  </tr>
                  {rows.map(estimate => {
                    const figure = figureFromEstimate(estimate, year);
                    return <FigureRow key={figure.id} figure={figure} label={figure.label} nested={figure.nestedIn !== null} drawRange={false} />;
                  })}
                </tbody>
              );
            })}
          </table>
        </section>

        <section className="brief-section brief-appendix" aria-labelledby="brief-local">
          <h2 id="brief-local">Appendix B. Local context cited, {place}</h2>
          {brief.local_context.length === 0 ? (
            <p>No local indicator is cited in this brief.</p>
          ) : (
            <table className="ftable">
              <thead>
                <tr>
                  <th scope="col">Indicator</th>
                  <th scope="col" className="frow-value">Value</th>
                  <th scope="col">Margin</th>
                  <th scope="col">Read it as</th>
                </tr>
              </thead>
              <tbody>
                {brief.local_context.map(record => {
                  const figure = figureFromLocalRecord(record, evidence.local.manifest.artifact_version);
                  return <FigureRow key={figure.id} figure={figure} label={figure.label} drawRange={false} />;
                })}
              </tbody>
            </table>
          )}
        </section>

        <footer className="brief-foot">
          <p>
            Composed by the application&rsquo;s own brief logic from the reviewed release. The JSON file is the same brief in machine-readable form.
          </p>
        </footer>
      </div>
    </main>
  );
}
