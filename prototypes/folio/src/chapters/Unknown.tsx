import {
  availableRequests,
  isRequestCurrent,
  listEvidenceGaps,
  listNationalFindingStarts,
  NATIONAL_FINDING_NO_SCALING_SENTENCE,
  nationalFindingRequestId,
  pilotInputFields,
  refreshRequest,
  removeRequest,
  REQUEST_SCOPE_NOTE,
  requestFromNationalFinding,
  requestFromSensitivity,
  requestOrigin,
  SENSITIVITY_FIELDS,
  sensitivityRequestStatus,
  toggleRequestInBrief,
  upsertRequest,
  type DataRequest,
  type SensitivityField
} from "@kit";
import { Blank, Figure } from "../Figure.tsx";
import { Block, ChapterHeading } from "../parts.tsx";
import { useWorkspace } from "../workspace.tsx";

const ASSUMPTION_NAMES: Readonly<Record<SensitivityField, string>> = {
  capacity: "program capacity",
  reach: "intended reach",
  alternative_window_months: "the planning window"
};

function originLine(request: DataRequest): string {
  const origin = requestOrigin(request);
  if (origin.kind === "sensitivity") return `Raised by your assumption about ${ASSUMPTION_NAMES[origin.field]}.`;
  if (origin.kind === "national-finding") return "Raised by a national figure. It asks for the local equivalent; it does not scale the national figure.";
  return "A request template from the reviewed release.";
}

/** A drafted request, set as a short letter to the person who could answer it. */
function Letter({ request }: { request: DataRequest }) {
  const { state, evidence, update } = useWorkspace();
  const included = state.briefRequestIds.includes(request.request_id);
  const current = isRequestCurrent(state, evidence, request);
  const mine = state.analystRequests.some(item => item.request_id === request.request_id);
  return (
    <Block
      className="letter-block"
      margin={
        <div className="letter-status">
          <p className="note-text">{originLine(request)}</p>
          <p className="note-text">
            {!current ? "Out of date: the plan has changed since this was drafted, so it is left out of the brief until refreshed." : included ? "Included in the brief." : "Left out of the brief."}
          </p>
        </div>
      }
    >
      <article className={`letter${current ? "" : " is-stale"}`} aria-label={`Request: ${request.target_question}`}>
        <p className="letter-to"><span className="letter-key">To</span> {request.likely_source_owner}</p>
        <h4 className="letter-question">{request.target_question}</h4>
        <p className="letter-key">Why it matters</p>
        <p className="letter-body">{request.rationale}</p>
        <p className="letter-key">What to ask for</p>
        <ul className="letter-fields">
          {request.fields_needed.map(field => <li key={field}>{field}</li>)}
        </ul>
        <p className="letter-key">Level of detail</p>
        <p className="letter-body">{request.granularity_time_window}</p>
        <p className="letter-key">Privacy</p>
        <p className="letter-body">{request.feasibility_privacy_notes}</p>
        <p className="letter-actions">
          <label className="check">
            <input type="checkbox" checked={included} onChange={() => update(previous => toggleRequestInBrief(previous, evidence, request.request_id))} />
            Include in brief
          </label>
          {!current && mine ? (
            <button type="button" className="link-button" onClick={() => update(previous => refreshRequest(previous, evidence, request.request_id))}>Refresh for the plan as it stands</button>
          ) : null}
          {mine ? (
            <button type="button" className="link-button" onClick={() => update(previous => removeRequest(previous, request.request_id))}>Remove</button>
          ) : null}
        </p>
      </article>
    </Block>
  );
}

export function Unknown() {
  const { state, evidence, county, update } = useWorkspace();
  const starts = listNationalFindingStarts(evidence);
  const gaps = listEvidenceGaps(evidence, county);
  const requests = availableRequests(state, evidence);
  return (
    <section id="ch-unknown" className="chapter" aria-labelledby="title-unknown">
      <div className="inner">
        <ChapterHeading id="unknown">What nobody has measured</ChapterHeading>
        <Block>
          <p>
            Two kinds of thing are missing, and they are not alike. Some are facts about this place that someone local could look up. Others are open
            questions that only reviewed research can settle. A request can reach the first kind and not the second.
          </p>
        </Block>

        <h3 className="passage-title" id="askable">A local data owner could answer these</h3>
        <Block margin={<p className="note-text">{REQUEST_SCOPE_NOTE}</p>}>
          <ul className="askable">
            {SENSITIVITY_FIELDS.map(field => {
              const status = sensitivityRequestStatus(state, field);
              const template = requestFromSensitivity(state.scenario, field);
              return (
                <li key={field}>
                  <p className="ask-question">{template.target_question}</p>
                  <p className="ask-from">
                    Raised by your assumption: {pilotInputFields.find(entry => entry.key === field)?.label.toLowerCase() ?? field}.{" "}
                    {status === "absent" ? (
                      <button type="button" className="link-button" onClick={() => update(current => upsertRequest(current, requestFromSensitivity(current.scenario, field)))}>Ask for it</button>
                    ) : status === "current" ? (
                      <span className="ask-state">Drafted below.</span>
                    ) : (
                      <span className="ask-state">Drafted, now out of date.</span>
                    )}
                  </p>
                </li>
              );
            })}
            {starts.map(start => {
              const requestId = nationalFindingRequestId(start.estimate.estimate_id);
              const drafted = state.analystRequests.some(item => item.request_id === requestId);
              return (
                <li key={start.template.estimateId}>
                  <p className="ask-question">{start.template.decisionQuestion}</p>
                  <p className="ask-from">
                    Raised by a national figure, <NationalFromEstimate id={start.estimate.estimate_id} />.{" "}
                    {drafted ? (
                      <span className="ask-state">Drafted below.</span>
                    ) : (
                      <button
                        type="button"
                        className="link-button"
                        onClick={() =>
                          update(current => {
                            const request = requestFromNationalFinding(evidence, start.estimate.estimate_id);
                            return request ? upsertRequest(current, request) : current;
                          })
                        }
                      >
                        Ask for the local equivalent
                      </button>
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
          <p className="fine-print">{NATIONAL_FINDING_NO_SCALING_SENTENCE}</p>
        </Block>

        {requests.length > 0 ? (
          <>
            <h3 className="passage-title" id="letters">{requests.length === 1 ? "The request you have drafted" : `The ${requests.length} requests you have drafted`}</h3>
            {requests.map(request => <Letter key={request.request_id} request={request} />)}
          </>
        ) : null}

        <h3 className="passage-title" id="unanswerable">No request can answer these</h3>
        <Block>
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
        </Block>
      </div>
    </section>
  );
}

function NationalFromEstimate({ id }: { id: string }) {
  const { nationalById } = useWorkspace();
  const entry = nationalById.get(id);
  return entry ? <Figure figure={entry.figure} noun={<span className="ask-label">{entry.figure.label.toLowerCase()}</span>} /> : <Blank id={id}>not in this release</Blank>;
}
