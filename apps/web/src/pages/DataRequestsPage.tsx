import { describeScenario } from "../data/scenarioPresentation";
import "./DataRequestsPage.css";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { WorkspaceDisclosure } from "../components/WorkspaceDisclosure";
import { useArtifact } from "../data/ArtifactContext";
import { acquisitionResolver } from "@diagnostic-odyssey/acquisition-hints";
import { AcquisitionGuidanceStatus } from "../components/AcquisitionGuidanceCard";
import { buildDataRequestHandoff } from "../data/dataRequestHandoff";
import {
  createSensitivityDataRequest,
  isDataRequestCurrentForScenario,
  sensitivityFieldFromDataRequestId
} from "../data/dataRequestTemplates";
import {
  formatMechanismLabel,
  formatPathwayStepLabel
} from "../data/pathwayBoundary";
import { FlaggedMismatches } from "../components/FlaggedMismatches";
import { NationalFindingStart } from "../components/NationalFindingStart";
import { focusTarget } from "../data/fragmentNavigation";
import {
  buildNationalFindingRequestView,
  createNationalFindingDataRequest,
  isNationalFindingRequestCurrent,
  listEligibleNationalFindings
} from "../data/nationalFindingRequests";

function focusRequestHeading(requestId: string) {
  requestAnimationFrame(() => {
    const heading = document.getElementById(`request-title-${requestId}`);
    if (!heading) return;
    focusTarget(heading);
    heading.scrollIntoView({ block: "start" });
  });
}

export function DataRequestsPage() {
  const [announcement, setAnnouncement] = useState("");
  const [searchParams] = useSearchParams();
  const {
    bundle,
    localContext,
    localContextStatus,
    scenario,
    scenarioResult,
    analystDataRequests,
    availableDataRequests,
    briefDataRequestIds,
    selectedDataRequests,
    upsertAnalystDataRequest,
    toggleDataRequestForBrief,
    selectAllDataRequestsForBrief,
    clearDataRequestsForBrief,
    removeAnalystDataRequest,
    attachAcquisitionHint,
    removeAcquisitionHint
  } = useArtifact();
  if (!bundle) return null;

  const analystIds = new Set(analystDataRequests.map(request => request.request_id));
  const reviewedBurdenCount = bundle.burden_domains.reduce((sum, d) => sum + d.measures.length, 0);
  const localCount = localContextStatus === "loaded" ? (localContext?.indicators.length ?? 0) : 0;
  const staleSelectedCount = Math.max(0, briefDataRequestIds.length - selectedDataRequests.length);
  const eligibleFindings = listEligibleNationalFindings(bundle);
  const preselectedFinding = searchParams.get("finding");
  const nationalRequestState = (requestId: string) => {
    const existing = analystDataRequests.find(request => request.request_id === requestId);
    if (!existing) return "absent" as const;
    return isNationalFindingRequestCurrent(existing, bundle) ? "current" as const : "stale" as const;
  };

  return (
    <section className="page page-stack data-requests-page">
      <header className="page-heading">
        <h1 id="data-requests-heading" tabIndex={-1}>Turn uncertainty into a concrete request</h1>
        <p>
          Use planning requests to identify what to verify with a local data owner. Review which requests to include before exporting the Brief.
        </p>
        <p className="micro-caption">
          Request status reflects whether it matches the applied scenario. Confirm source availability and reporting periods with the local owner.
        </p>
      </header>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</p>

      {/* Three-column epistemic summary strip: Known / Assumed / Unknown */}
      <div className="request-epistemic-strip" aria-label="Workspace evidence, assumptions, and open gaps">
        <div className="request-epistemic-cell is-known">
          <span>Known</span>
          <strong>{reviewedBurdenCount} national · {localCount} local</strong>
          <small>Published MEPS, HRSA &amp; ACS records</small>
        </div>
        <div className="request-epistemic-cell is-assumed">
          <span>Assumed</span>
          <strong>{scenarioResult ? "Active scenario" : "Invalid draft"}</strong>
          <small>{scenario ? describeScenario(scenario).label : "No scenario loaded"}</small>
        </div>
        <div className="request-epistemic-cell is-unknown">
          <span>Unknown</span>
          <strong>{selectedDataRequests.length} ready{staleSelectedCount > 0 ? ` · ${staleSelectedCount} stale` : ""}</strong>
          <small>Operational unknowns scoped for local verification</small>
        </div>
      </div>

      {eligibleFindings.length > 0 && (
        <NationalFindingStart
          key={preselectedFinding ?? ""}
          bundle={bundle}
          findings={eligibleFindings}
          preselectedId={preselectedFinding}
          requestState={nationalRequestState}
          onCreate={estimateId => {
            const request = createNationalFindingDataRequest(bundle, estimateId);
            if (!request) {
              setAnnouncement("This national finding is not eligible in the loaded reviewed release. No request was created.");
              return;
            }
            upsertAnalystDataRequest(request);
            setAnnouncement("Data request created from a national finding and included in the Planning Brief. The national estimate is cited as context, not as a local value.");
            focusRequestHeading(request.request_id);
          }}
          onGoTo={focusRequestHeading}
        />
      )}

      {availableDataRequests.length === 0 ? (
        <div className="empty-state">
          <strong>No data requests have been created or loaded.</strong>
          <p>Stress-test a Strategy Lab assumption first, then create a request for the operational information that would reduce that uncertainty, or start from a national finding above.</p>
          <Link className="button secondary" to="/pilot#sensitivity">Open sensitivity explorer</Link>
        </div>
      ) : (
        <>
          {availableDataRequests.length >= 2 && (
            <div className="selection-actions" role="group" aria-label="Data request selection controls">
              <button
                className="button secondary"
                type="button"
                onClick={() => {
                  selectAllDataRequestsForBrief();
                  setAnnouncement("All available data requests selected. Stale requests remain excluded from the Brief.");
                }}
                disabled={availableDataRequests.every(request => briefDataRequestIds.includes(request.request_id))}
              >
                Select all
              </button>
              <button
                className="button secondary"
                type="button"
                onClick={() => {
                  clearDataRequestsForBrief();
                  setAnnouncement("All data requests deselected.");
                }}
                disabled={briefDataRequestIds.length === 0}
              >
                Select none
              </button>
            </div>
          )}

          <div className="data-request-grid" role="group" aria-label="Available data requests">
            {availableDataRequests.map(request => {
              const isAnalystRequest = analystIds.has(request.request_id);
              const selected = briefDataRequestIds.includes(request.request_id);
              const sensitivityField = sensitivityFieldFromDataRequestId(request.request_id);
              const national = isAnalystRequest ? buildNationalFindingRequestView(request, bundle) : null;
              const stale = isAnalystRequest && (
                (sensitivityField !== null && !isDataRequestCurrentForScenario(request, scenario)) ||
                (national !== null && !national.current)
              );
              const handoff = isAnalystRequest ? buildDataRequestHandoff(request, scenarioResult ? scenario : null) : null;
              const acquisition = acquisitionResolver.resolve(request, bundle.context, scenarioResult ? scenario : null);
              const attachable = isAnalystRequest && acquisitionResolver.attach(request, bundle.context, scenarioResult ? scenario : null).state === "reviewed";

              return (
                <article className="card data-request-sheet" key={request.request_id}>
                  <header className="request-sheet-heading">
                    <div>
                      <p className="visual-kicker">{national ? "Session request from a national finding" : isAnalystRequest ? "Session planning request" : "Loaded request template"}</p>
                      <h2 id={`request-title-${request.request_id}`}>{request.target_question}</h2>
                    </div>
                    <div className="request-sheet-states" role="group" aria-label="Freshness and Brief selection">
                      <span className={`status ${stale ? "status-warning" : "status-neutral"}`}>
                        {national
                          ? (stale ? "Stale: cited national estimate changed" : "Current for reviewed release")
                          : stale ? "Stale for applied scenario" : isAnalystRequest ? "Current for applied scenario" : "Template"}
                      </span>
                      <span className={`status ${!selected ? "status-neutral" : stale ? "status-gap" : "status-selection"}`}>
                        {!selected
                          ? "Not selected for Brief"
                          : stale
                            ? "Selected · excluded until refreshed"
                            : "Included in Brief"}
                      </span>
                    </div>
                  </header>

                  {handoff && (
                    <section className="request-handoff" aria-labelledby={`request-decision-${request.request_id}`}>
                      <h3 id={`request-decision-${request.request_id}`}>Decision to resolve</h3>
                      <p>{handoff.decisionQuestion}</p>
                      <div className="request-rationale">
                        <h3>{stale ? "Why this request was created · earlier assumptions" : "Why this data would matter"}</h3>
                        <p>{request.rationale}</p>
                      </div>
                      {handoff.current ? (
                        <details className="technical-disclosure request-applied-inputs">
                          <summary>Exact applied Strategy Lab assumptions</summary>
                          <p>Analyst inputs, not reviewed evidence. Review these together when deciding whether to collect data.</p>
                          <dl className="data-request-details">
                            {handoff.appliedInputs.map(input => (
                              <div key={input.key}><dt>{input.label}</dt><dd>{input.value}</dd></div>
                            ))}
                          </dl>
                        </details>
                      ) : (
                        <p className="request-stale-guidance">
                          The applied scenario changed. Review its inputs before refreshing the request. Refresh updates the wording and keeps your selection.
                        </p>
                      )}
                    </section>
                  )}

                  {national && (
                    <section className="request-handoff" aria-labelledby={`request-decision-${request.request_id}`}>
                      <h3 id={`request-decision-${request.request_id}`}>Decision to resolve</h3>
                      <p>{national.decisionQuestion ?? request.target_question}</p>
                      <div className="request-rationale request-national-context">
                        <h3>{national.current ? "National context · not a local value" : "Why this request was created · earlier national context"}</h3>
                        <p>{request.rationale}</p>
                      </div>
                      {!national.current && (
                        <p className="request-stale-guidance">
                          {national.refreshable
                            ? "The cited national estimate changed in the loaded reviewed release. Refresh updates the citation and keeps your selection."
                            : "The cited national estimate is no longer eligible in the loaded reviewed release. Remove this request or start from another finding."}
                        </p>
                      )}
                    </section>
                  )}

                  <p className="request-owner"><strong>Likely owner:</strong> {request.likely_source_owner}. Availability is unconfirmed.</p>

                  <WorkspaceDisclosure id={`request-details-${request.request_id}`} title="Request details & collection guidance">
                    <section className="request-next-step" aria-labelledby={`request-next-${request.request_id}`}>
                      <h3 id={`request-next-${request.request_id}`}>Next step with the local data owner</h3>
                      <ol>
                        <li>Confirm who owns this question and which local source system can supply the fields and time window below.</li>
                        <li>Agree on the minimum necessary aggregate summary, definitions, reporting period, and small-cell protections before collection. Keep identifiers, row-level dates, and linkage with the local steward; do not send them to this app.</li>
                        <li>If the summary is unavailable or incomplete, document the gap with the owner and revise the planning assumption or pilot scope. Rerun sensitivity before using the request in the Brief.</li>
                      </ol>
                      <p>Collection guidance is a planning checklist, not an approved system mapping or a quantified value-of-information estimate. Including a request in the Brief does not send it to anyone.</p>
                      <Link className="text-button" to="/pilot#sensitivity">Review assumptions and sensitivity</Link>
                    </section>

                    <dl className="data-request-details">
                      <div><dt>Pathway step</dt><dd>{formatPathwayStepLabel(request.pathway_step)}</dd></div>
                      {request.target_mechanism && <div><dt>Target mechanism</dt><dd>{formatMechanismLabel(request.target_mechanism)}</dd></div>}
                      <div><dt>Granularity / time window</dt><dd>{request.granularity_time_window}</dd></div>
                      <div className="request-fields"><dt>Fields needed</dt><dd>{request.fields_needed.join(", ")}</dd></div>
                    </dl>
                    {!handoff && !national && (
                      <div className="request-rationale">
                        <h3>Why collect it</h3>
                        <p>{request.rationale}</p>
                      </div>
                    )}
                    <details className="technical-disclosure request-privacy">
                      <summary>Feasibility and privacy</summary>
                      <p>{request.feasibility_privacy_notes}</p>
                    </details>
                    <AcquisitionGuidanceStatus resolution={acquisition} />
                    {attachable && acquisition.state !== "reviewed" && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => {
                          setAnnouncement(attachAcquisitionHint(request.request_id)
                            ? "Reviewed acquisition guidance attached. Brief selection is unchanged."
                            : "Acquisition guidance is unavailable; the request is unchanged.");
                        }}
                      >
                        {Object.hasOwn(request, "acquisition_hint") ? "Refresh acquisition guidance" : "Attach reviewed acquisition guidance"}
                      </button>
                    )}
                    {isAnalystRequest && Object.hasOwn(request, "acquisition_hint") && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => {
                          removeAcquisitionHint(request.request_id);
                          setAnnouncement("Acquisition guidance removed. Brief selection is unchanged.");
                        }}
                      >
                        Remove acquisition guidance
                      </button>
                    )}
                    {isAnalystRequest && (
                      <button
                        className="text-button"
                        type="button"
                        onClick={() => {
                          removeAnalystDataRequest(request.request_id);
                          setAnnouncement("Session request removed.");
                          requestAnimationFrame(() =>
                            (document.getElementById("request-summary") ?? document.getElementById("data-requests-heading"))?.focus()
                          );
                        }}
                      >
                        Remove session request
                      </button>
                    )}
                  </WorkspaceDisclosure>

                  <div className="data-request-actions">
                    <label className="brief-selection">
                      <input
                        type="checkbox"
                        aria-labelledby={`request-title-${request.request_id} request-action-${request.request_id}`}
                        checked={selected}
                        onChange={() => {
                          toggleDataRequestForBrief(request.request_id);
                          setAnnouncement(selected
                            ? "Request removed from Planning Brief selection."
                            : stale
                              ? "Request selected, but stale information is excluded from the Brief until refreshed."
                              : "Request selected for Planning Brief.");
                        }}
                      />
                      <span>
                        <strong id={`request-action-${request.request_id}`}>Include in Brief</strong>
                        <small>
                          {!selected
                            ? "Not selected for Brief; check to include this request when current."
                            : stale
                              ? national
                                ? "Selected. This request is excluded from exports until you refresh its national citation."
                                : "Selected. This request is excluded from exports until you refresh it for the applied scenario."
                              : "Included in the Planning Brief."}
                        </small>
                      </span>
                    </label>
                    <div className="request-sheet-controls">
                      {stale && sensitivityField && scenario && scenarioResult && (
                        <button
                          className="text-button"
                          type="button"
                          onClick={() => {
                            upsertAnalystDataRequest(createSensitivityDataRequest(scenario, sensitivityField));
                            setAnnouncement("Data request refreshed for the applied scenario. Its Brief selection is unchanged.");
                          }}
                        >
                          Refresh data request
                        </button>
                      )}
                      {stale && national?.refreshable && (
                        <button
                          className="text-button"
                          type="button"
                          onClick={() => {
                            const refreshed = createNationalFindingDataRequest(bundle, national.estimateId);
                            if (refreshed) upsertAnalystDataRequest(refreshed);
                            setAnnouncement("Data request refreshed from the loaded reviewed release. Its Brief selection is unchanged.");
                          }}
                        >
                          Refresh data request
                        </button>
                      )}
                      {stale && sensitivityField && scenario && !scenarioResult && (
                        <span className="data-request-refresh-blocked">
                          Fix the Strategy Lab inputs before refreshing this request.
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {availableDataRequests.length > 0 && (
        <div id="request-summary" tabIndex={-1} className="request-footer-actions">
          <span>
            <strong>{selectedDataRequests.length}</strong> current request{selectedDataRequests.length === 1 ? "" : "s"} eligible for the Planning Brief.
            {staleSelectedCount > 0
              ? ` ${staleSelectedCount} selected ${staleSelectedCount === 1 ? "request needs" : "requests need"} a refresh before export.`
              : ""}
          </span>
          <Link className="button" to="/brief">Open Planning Brief →</Link>
        </div>
      )}

      <FlaggedMismatches announce={setAnnouncement} />
    </section>
  );
}
