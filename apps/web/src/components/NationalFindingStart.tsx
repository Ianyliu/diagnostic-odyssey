import { useState } from "react";
import { WorkspaceDisclosure } from "./WorkspaceDisclosure";
import {
  NATIONAL_FINDING_NO_SCALING_SENTENCE,
  buildNationalFindingCitation,
  formatNationalCitationFigure,
  nationalFindingDataRequestId,
  type EligibleNationalFinding
} from "../data/nationalFindingRequests";
import type { ArtifactBundle } from "@diagnostic-odyssey/contracts";

/**
 * "Start from a national finding" on the Data Requests page, the feature's only home
 * (docs/specs/national-finding-data-request.md, section 6). Creating is always an explicit action;
 * arriving with ?finding=<estimate_id> only preselects.
 */
export function NationalFindingStart({
  bundle,
  findings,
  preselectedId,
  requestState,
  onCreate,
  onGoTo
}: {
  bundle: ArtifactBundle;
  findings: EligibleNationalFinding[];
  preselectedId: string | null;
  requestState: (requestId: string) => "absent" | "current" | "stale";
  onCreate: (estimateId: string) => void;
  onGoTo: (requestId: string) => void;
}) {
  const initial = findings.find(finding => finding.estimate.estimate_id === preselectedId) ?? findings[0];
  const [choice, setChoice] = useState<string | null>(initial?.estimate.estimate_id ?? null);
  const active = findings.find(finding => finding.estimate.estimate_id === choice) ?? initial;
  if (!active) return null;

  const requestId = nationalFindingDataRequestId(active.estimate.estimate_id);
  const state = requestState(requestId);

  return (
    <WorkspaceDisclosure
      id="national-finding-start"
      className="national-finding-start"
      title="Start from a national finding"
      summary={`${findings.length} reviewed national findings can start a local data request`}
    >
      <h2 id="national-finding-picker" tabIndex={-1}>Choose a national finding</h2>
      <p className="national-finding-intro">
        Each request asks a local data owner for aggregate data. The national estimate is cited as context only: it is not a West Virginia or local value and does not scale to one. Only findings where a local operational request is actionable are listed.
      </p>
      <fieldset className="national-finding-options">
        <legend>Eligible national findings</legend>
        {findings.map(({ template, estimate }) => (
          <label className="national-finding-option" key={estimate.estimate_id}>
            <input
              type="radio"
              name="national-finding"
              value={estimate.estimate_id}
              checked={active.estimate.estimate_id === estimate.estimate_id}
              onChange={() => setChoice(estimate.estimate_id)}
            />
            <span>
              <strong>{template.shortLabel}</strong>
              <small>{estimate.label}</small>
              <small className="national-finding-figure">National · {formatNationalCitationFigure(estimate)}</small>
            </span>
          </label>
        ))}
      </fieldset>

      <section className="national-finding-preview" aria-labelledby="national-finding-preview-heading">
        <h3 id="national-finding-preview-heading">Request preview · {active.template.shortLabel}</h3>
        <dl>
          <div><dt>Decision to resolve</dt><dd>{active.template.decisionQuestion}</dd></div>
          <div><dt>Question for the local data owner</dt><dd>{active.template.targetQuestion}</dd></div>
          <div><dt>Likely owner</dt><dd>{active.template.likelySourceOwner}. Availability is unconfirmed.</dd></div>
          <div><dt>Data to ask for</dt><dd>{active.template.granularityTimeWindow}. No identifiers or row-level records.</dd></div>
        </dl>
        <div className="national-finding-context">
          <p className="national-finding-context-label">National context · not a local value</p>
          <p>{buildNationalFindingCitation(bundle, active.estimate)} {NATIONAL_FINDING_NO_SCALING_SENTENCE}</p>
        </div>
      </section>

      <div className="national-finding-actions">
        {state === "absent" ? (
          <button className="button" type="button" onClick={() => onCreate(active.estimate.estimate_id)}>
            Create data request
          </button>
        ) : (
          <button className="button secondary" type="button" onClick={() => onGoTo(requestId)}>
            Go to this request
          </button>
        )}
        <small>
          {state === "absent"
            ? "New requests start included in the Planning Brief; you can clear the checkbox on the request."
            : state === "stale"
              ? "This request exists but its national citation is stale; refresh it on the request."
              : "A request from this finding already exists."}
        </small>
      </div>
    </WorkspaceDisclosure>
  );
}
