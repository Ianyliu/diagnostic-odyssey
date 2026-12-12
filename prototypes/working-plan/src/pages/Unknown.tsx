import type { ReactNode, RefObject } from "react";
import type { DataRequest } from "@diagnostic-odyssey/contracts";
import { createNationalFindingDataRequest, createSensitivityDataRequest, listEligibleNationalFindings, type SensitivityField } from "../model/app.ts";
import { figureById } from "../model/evidence.ts";
import { BLANK_KIND_LABEL, ELSEWHERE, standingBlanks } from "../model/unknowns.ts";
import { requestStatus, SENSITIVITY_FIELDS } from "../model/workspace.ts";
import { hrefFor } from "../router.ts";
import { useStore } from "../state.tsx";
import { Ink } from "../ui/materials.tsx";

const SENSITIVITY_TITLE: Record<SensitivityField, string> = {
  capacity: "Real capacity",
  reach: "Real reach",
  alternative_window_months: "Real timing"
};

function RequestCard({ preview, kicker, decision, citation }: { preview: DataRequest; kicker: string; decision?: string | null; citation?: ReactNode }) {
  const { evidence, state, dispatch } = useStore();
  const stored = state.analystDataRequests.find(request => request.request_id === preview.request_id) ?? null;
  const request = stored ?? preview;
  const status = stored ? requestStatus(evidence, state, stored) : null;
  const included = state.briefDataRequestIds.includes(request.request_id);
  const add = () => {
    const estimateId = request.request_id.startsWith("session.national-finding.") ? request.request_id.slice("session.national-finding.".length) : null;
    dispatch(estimateId ? { type: "add-national-request", estimateId } : { type: "add-sensitivity-request", field: request.request_id.slice("session.sensitivity.".length) as SensitivityField });
  };
  const titleId = `req-${request.request_id}`;
  return (
    <article className={`req${stored ? (status === "stale" ? " is-stale" : " is-asked") : ""}`} aria-labelledby={titleId} data-request={request.request_id}>
      <div className="req-top">
        <span className="kicker">{kicker}</span>
        {stored
          ? status === "stale" ? <span className="tag tag-you">Stale · not exported until refreshed</span> : <span className="tag tag-you">Asked · current</span>
          : <span className="tag tag-blank">Not asked</span>}
      </div>
      <h3 id={titleId}>{request.target_question}</h3>
      {decision ? <p className="decision"><b>Decision it informs:</b> {decision}</p> : null}
      {citation}
      <details>
        <summary>What to ask for, from whom</summary>
        <dl>
          <dt>Fields</dt><dd><ul>{request.fields_needed.map(item => <li key={item}>{item}</li>)}</ul></dd>
          <dt>Likely owner</dt><dd>{request.likely_source_owner}</dd>
          <dt>Time window</dt><dd>{request.granularity_time_window}</dd>
          <dt>Why</dt><dd>{request.rationale}</dd>
          <dt>Privacy</dt><dd>{request.feasibility_privacy_notes}</dd>
        </dl>
      </details>
      <div className="req-actions">
        {!stored ? <button type="button" className="btn btn-small btn-you" onClick={add}>Ask this</button> : (
          <>
            <label className="include">
              <input type="checkbox" checked={included} onChange={() => dispatch({ type: "toggle-request-in-brief", requestId: request.request_id })} />
              Include in Planning Brief
            </label>
            {status === "stale" ? <button type="button" className="btn btn-small btn-you" onClick={() => dispatch({ type: "refresh-request", requestId: request.request_id })}>Refresh for the current plan</button> : null}
            <button type="button" className="linkish small" onClick={() => dispatch({ type: "remove-request", requestId: request.request_id })}>Remove</button>
          </>
        )}
      </div>
      {stored && status === "stale" ? <p className="small">Your plan changed after you asked, so this question no longer matches it. Stale questions are left out of the Brief and its JSON until refreshed.</p> : null}
    </article>
  );
}

export function Unknown({ headingRef }: { headingRef: RefObject<HTMLHeadingElement | null> }) {
  const { evidence, figures, state } = useStore();
  const findings = listEligibleNationalFindings(evidence.bundle);
  const blanks = standingBlanks(evidence.bundle);
  return (
    <div className="wrap page">
      <header className="page-head">
        <p className="kicker"><span className="glyph glyph-blank" aria-hidden="true" /> Unknown · data requests</p>
        <h1 ref={headingRef} tabIndex={-1}>What nobody knows yet</h1>
        <p className="lead">A blank stays blank until someone measures it. Some blanks can be filled by asking a local data owner. Others need evidence or a method that does not exist yet. The two are kept apart.</p>
      </header>

      <section className="shelf" aria-labelledby="ask-title">
        <div className="shelf-head"><h2 id="ask-title">Questions you can ask a local data owner</h2><p>New questions start included in the Brief.</p></div>
        <p className="small muted section-note">From your Strategy Lab assumptions. Each question restates the assumption it would check.</p>
        <div className="req-grid">
          {SENSITIVITY_FIELDS.map(field => (
            <RequestCard key={field} preview={createSensitivityDataRequest(state.scenario, field)} kicker={`From Strategy Lab · ${SENSITIVITY_TITLE[field]}`} />
          ))}
        </div>
        <p className="small muted section-note">From national findings. The national figure is cited as context only; it is not a local value and does not scale to West Virginia.</p>
        <div className="req-grid">
          {findings.map(({ template, estimate }) => {
            const preview = createNationalFindingDataRequest(evidence.bundle, estimate.estimate_id);
            if (!preview) return null;
            const figure = figureById(figures, estimate.estimate_id);
            return (
              <RequestCard
                key={estimate.estimate_id}
                preview={preview}
                kicker={`From a national finding · ${template.shortLabel}`}
                decision={template.decisionQuestion}
                citation={<p className="citation">National context, not a local value: <Ink figure={figure} /> {figure.plain.toLowerCase()} ({figure.intervalText}).</p>}
              />
            );
          })}
        </div>
      </section>

      <section className="shelf" aria-labelledby="standing-title">
        <div className="shelf-head"><h2 id="standing-title">Blanks no local question can fill</h2><p>Kept blank on purpose.</p></div>
        <div className="standing">
          {blanks.map(blank => (
            <article className={`blank-box kind-${blank.kind}`} key={blank.id} aria-labelledby={`blank-${blank.id}`}>
              <span className="tag tag-blank kind"><span className="kind-glyph" aria-hidden="true" />{BLANK_KIND_LABEL[blank.kind]}</span>
              <h3 id={`blank-${blank.id}`}>{blank.question}</h3>
              <p className="small">{blank.why}</p>
              <p className="small muted"><b>What would fill it:</b> {blank.fill}</p>
            </article>
          ))}
        </div>
        <p className="small muted section-note">Three kinds of blank, kept apart: <b>evidence not admitted</b> (maturity: nothing has passed review), <b>no valid method yet</b> (no admissible way to produce the figure) and <b>not measured</b> (missing information).</p>
      </section>

      <section className="shelf" aria-labelledby="elsewhere-title">
        <div className="shelf-head"><h2 id="elsewhere-title">Not built in this prototype</h2><p>Where each would live in a full implementation.</p></div>
        <ul className="elsewhere">
          {ELSEWHERE.map(item => (
            <li key={item.name}>
              <span><b>{item.name}</b> <span className={`tag${item.status === "parked" ? " tag-blank" : ""}`}>{item.status}</span></span>
              <span className="small">{item.now}</span>
              <span className="small muted">Intended home: {item.home}</span>
            </li>
          ))}
        </ul>
        <p className="small"><a className="linkish" href={hrefFor("brief")}>Open the Planning Brief →</a></p>
      </section>
    </div>
  );
}
