import { Link } from "react-router-dom";
import {
  isRequestCurrent,
  listEvidenceGaps,
  listNationalFindingStarts,
  nationalFindingRequestId,
  refreshRequest,
  removeRequest,
  REQUEST_SCOPE_NOTE,
  requestFromNationalFinding,
  requestFromSensitivity,
  SENSITIVITY_FIELDS,
  toggleRequestInBrief,
  upsertRequest,
  type DataRequest,
  type SensitivityField
} from "@kit";
import { Bracket } from "./Figure";
import { useStore, type SlipSide } from "./store";

/** Plain wording of the three questions behind the tested assumptions. */
export const ASSUMPTION_QUESTIONS: Readonly<Record<SensitivityField, { title: string; question: string }>> = {
  capacity: { title: "Capacity", question: "How many participants can the program really take?" },
  reach: { title: "Reach", question: "What share of eligible people can it really find and enrol?" },
  alternative_window_months: { title: "Timing", question: "How long does recognition to referral take here today?" }
};

interface Question {
  readonly key: string;
  readonly title: string;
  readonly question: string;
  readonly request: DataRequest | null;
  readonly side: SlipSide;
  readonly lit: boolean;
  readonly draft: () => DataRequest | null;
}

/** One drafted request: a slip of paper addressed to whoever could answer. */
export function Slip({ request, full, fixed = false }: { request: DataRequest; full: boolean; fixed?: boolean }) {
  const { state, evidence, update, arrivals } = useStore();
  const current = isRequestCurrent(state, evidence, request);
  const inBrief = state.briefRequestIds.includes(request.request_id);
  const side = arrivals[request.request_id] ?? "right";
  const status = !current ? "Out of date: the plan has changed since this was drafted" : inBrief ? "In the brief" : "Left out of the brief";
  return (
    <article className={`slip${fixed ? "" : ` from-${side}`}${current ? "" : " is-stale"}`} aria-label={`Request: ${request.target_question}`}>
      <p className="slip-to"><span className="slip-key">To</span> {request.likely_source_owner}</p>
      <p className="slip-question">{request.target_question}</p>
      {full && (
        <dl className="slip-body">
          <div><dt>Why it matters</dt><dd>{request.rationale}</dd></div>
          <div><dt>What to ask for</dt><dd><ul>{request.fields_needed.map(field => <li key={field}>{field}</li>)}</ul></dd></div>
          <div><dt>Level and period</dt><dd>{request.granularity_time_window}</dd></div>
          <div><dt>Privacy</dt><dd>{request.feasibility_privacy_notes}</dd></div>
        </dl>
      )}
      {fixed
        ? null
        : (
          <p className="slip-status">
            <span>{status}.</span>
            {full && current && (
              <label className="cite">
                <input type="checkbox" checked={inBrief} onChange={() => update(now => toggleRequestInBrief(now, evidence, request.request_id))} />
                Include in brief
              </label>
            )}
            {!current && <button type="button" className="link" onClick={() => update(now => refreshRequest(now, evidence, request.request_id))}>Refresh</button>}
            {full && <button type="button" className="link" onClick={() => update(now => removeRequest(now, request.request_id))}>Remove</button>}
          </p>
        )}
    </article>
  );
}

export function Seam({ working }: { working: boolean }) {
  const { evidence, county, state, result, update, noteArrival } = useStore();
  const find = (id: string) => state.analystRequests.find(request => request.request_id === id) ?? null;

  const fromPlan: Question[] = SENSITIVITY_FIELDS.map(field => {
    const template = requestFromSensitivity(state.scenario, field);
    return {
      key: field,
      title: ASSUMPTION_QUESTIONS[field].title,
      question: ASSUMPTION_QUESTIONS[field].question,
      request: find(template.request_id),
      side: "right" as const,
      lit: field === "capacity" && result.capacity_gap > 0,
      draft: () => template
    };
  });
  const fromEvidence: Question[] = listNationalFindingStarts(evidence).map(start => ({
    key: start.estimate.estimate_id,
    title: start.template.shortLabel,
    question: start.template.decisionQuestion,
    request: find(nationalFindingRequestId(start.estimate.estimate_id)),
    side: "left" as const,
    lit: false,
    draft: () => requestFromNationalFinding(evidence, start.estimate.estimate_id)
  }));
  const gaps = listEvidenceGaps(evidence, county);
  // Headings step down one level at a time from the register title: h1 in focus, h2 otherwise.
  const Part = working ? "h2" : "h3";
  const Sub = working ? "h3" : "h4";

  const ask = (question: Question) => {
    const request = question.draft();
    if (!request) return;
    noteArrival(request.request_id, question.side);
    update(current => upsertRequest(current, request));
  };

  const entry = (question: Question) => (
    <li key={question.key} className={`ask${question.lit ? " is-lit" : ""}${question.request ? " is-asked" : ""}`}>
      <div className="ask-row">
        <p className="ask-title">{question.title}</p>
        {!question.request && !question.lit && (
          <button type="button" className="link link-ask" aria-label={`Ask about ${question.title.toLowerCase()}`} onClick={() => ask(question)}>Ask</button>
        )}
      </div>
      {(working || question.lit) && <p className="ask-question">{question.question}</p>}
      {question.lit && <p className="ask-lit">Your plan turns on this number. Nobody has measured it here.</p>}
      {question.lit && !question.request && (
        <p className="ask-state"><button type="button" className="button button-ink" onClick={() => ask(question)}>Draft the request</button></p>
      )}
      {question.request && <Slip request={question.request} full={working} />}
    </li>
  );

  return (
    <>
      <section className="seam-part" aria-labelledby="seam-ask">
        <Part className="part-title" id="seam-ask">Ask locally</Part>
        <p className="seam-note">{REQUEST_SCOPE_NOTE}</p>
        <Sub className="sub-title">About the plan's assumptions</Sub>
        <ul className="ask-list">{fromPlan.map(entry)}</ul>
        <Sub className="sub-title">About a national finding</Sub>
        <ul className="ask-list">{fromEvidence.map(entry)}</ul>
        {!working && state.analystRequests.length > 0 && <p className="band-more"><Link className="link" to="/not-known">Open the drafted requests in full</Link></p>}
      </section>
      <section className="seam-part seam-gaps" aria-labelledby="seam-gaps">
        <Part className="part-title" id="seam-gaps">No request can answer</Part>
        <ul className="gap-list">
          {gaps.map(gap => (
            <li key={gap.id} className="gap" data-do-class="missing" data-do-id={gap.id}>
              <Bracket />
              <div className="gap-words">
                <p className="gap-title">{gap.title}</p>
                {working && <p className="gap-statement">{gap.statement}</p>}
                <p className="gap-closure" data-do-part="qualifier">{gap.closureText}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
