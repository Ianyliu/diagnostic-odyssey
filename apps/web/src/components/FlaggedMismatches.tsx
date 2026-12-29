import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { FlagMismatchForm } from "./FlagMismatch";
import { WorkspaceDisclosure } from "./WorkspaceDisclosure";
import { useArtifact } from "../data/ArtifactContext";
import { useMismatchFlags } from "../data/MismatchFlagsContext";
import { createSensitivityDataRequest, sensitivityFieldFromDataRequestId } from "../data/dataRequestTemplates";
import { focusTarget } from "../data/fragmentNavigation";
import {
  FLAG_EXPORT_STATEMENT,
  FLAG_OUTCOME_LABELS,
  FLAG_REASON_LABELS,
  FLAG_ROUTE_LABELS,
  MISSING_EVIDENCE_TARGET,
  availableFlagOutcomes,
  currentPilotValue,
  flagHasReadyRequest,
  requestCoversFlag,
  serializeFlags,
  type FlagOutcome,
  type FlagRoute,
  type MismatchFlag
} from "../data/mismatchFlags";

const focusHeading = () => requestAnimationFrame(() => {
  const heading = document.getElementById("flagged-mismatches");
  if (heading) focusTarget(heading);
});

/** The only place flags are listed, routed, resolved and downloaded (docs/specs/flag-a-mismatch.md). */
export function FlaggedMismatches({ announce }: { announce: (message: string) => void }) {
  const { flags } = useMismatchFlags();
  const open = flags.filter(flag => flag.resolution === null);
  const resolved = flags.filter(flag => flag.resolution !== null);

  const download = () => {
    let url: string | undefined;
    const anchor = document.createElement("a");
    try {
      const now = new Date().toISOString();
      url = URL.createObjectURL(new Blob([serializeFlags(flags, now)], { type: "application/json" }));
      anchor.href = url;
      anchor.download = `diagnostic-odyssey-flags-${now.slice(0, 10)}.json`;
      document.body.append(anchor);
      anchor.click();
      announce("Download of your flags requested.");
    } catch {
      announce("The download could not start. Your flags are unchanged; try again.");
    } finally {
      anchor.remove();
      if (url) {
        const downloadUrl = url;
        setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      }
    }
  };

  return (
    <section className="flagged-mismatches" aria-labelledby="flagged-mismatches">
      <h2 id="flagged-mismatches" tabIndex={-1}>Flagged mismatches</h2>
      {flags.length === 0 ? (
        <p>Nothing flagged yet. When a figure or an assumption doesn’t fit what you see, use <strong>Flag a mismatch</strong> in its provenance or in <Link to="/pilot">Strategy Lab</Link>.</p>
      ) : (
        <p>{FLAG_EXPORT_STATEMENT}</p>
      )}

      {open.length > 0 && (
        <ul className="flag-list" aria-label="Open flags">
          {open.map(flag => <OpenFlag key={flag.flag_id} flag={flag} announce={announce} />)}
        </ul>
      )}

      {resolved.length > 0 && (
        <div className="flag-trace">
          <h3>What changed because of your flags</h3>
          <ul className="flag-list" aria-label="Resolved flags">
            {resolved.map(flag => <ResolvedFlag key={flag.flag_id} flag={flag} announce={announce} />)}
          </ul>
        </div>
      )}

      {flags.length > 0 && (
        <div className="flag-download">
          <button type="button" className="button secondary" onClick={download}>Download flags (JSON)</button>
          <small>Flags are not part of the Planning Brief and are not sent to anyone. Download them to share or keep them.</small>
        </div>
      )}

      <WorkspaceDisclosure id="flag-missing-evidence" title="Flag something that isn’t here">
        <FlagMismatchForm target={MISSING_EVIDENCE_TARGET} />
      </WorkspaceDisclosure>
    </section>
  );
}

function FlagSummary({ flag }: { flag: MismatchFlag }) {
  const { target } = flag;
  // A scenario id means nothing to a reader; it stays in the download.
  const version = target.kind === "national-estimate" || target.kind === "local-indicator" ? target.version : null;
  return (
    <>
      <h4>{target.label}</h4>
      <p>{FLAG_REASON_LABELS[flag.reason]}</p>
      {flag.note && <blockquote>{flag.note}</blockquote>}
      {target.kind !== "missing-evidence" && (
        <p className="flag-source">
          {target.shown !== null && <>Shown when flagged: {target.shown}. </>}
          Source: {target.source}{version ? ` (${version})` : ""}
        </p>
      )}
    </>
  );
}

function OpenFlag({ flag, announce }: { flag: MismatchFlag; announce: (message: string) => void }) {
  const { scenario, analystDataRequests } = useArtifact();
  const { routeFlag, resolve, remove } = useMismatchFlags();
  const [outcome, setOutcome] = useState<FlagOutcome | "">("");
  const id = useId();
  const facts = { scenario, requests: analystDataRequests };
  const outcomes = availableFlagOutcomes(flag, facts);
  const chosen = outcome !== "" && outcomes.includes(outcome) ? outcome : "";
  const now = currentPilotValue(flag.target, scenario);

  return (
    <li className="flag-item">
      <FlagSummary flag={flag} />
      {now !== null && now !== flag.target.shown && <p className="flag-source">Applied now: {now}.</p>}
      <div className="flag-controls">
        <div className="flag-target">
          <label htmlFor={`${id}-route`}>What should happen</label>
          <select id={`${id}-route`} value={flag.route} onChange={event => routeFlag(flag.flag_id, event.target.value as FlagRoute)}>
            {(Object.keys(FLAG_ROUTE_LABELS) as FlagRoute[]).map(route => (
              <option key={route} value={route}>{FLAG_ROUTE_LABELS[route]}</option>
            ))}
          </select>
        </div>
        <NextStep flag={flag} announce={announce} />
      </div>
      <div className="flag-controls">
        <div className="flag-target">
          <label htmlFor={`${id}-outcome`}>What came of it</label>
          <select id={`${id}-outcome`} value={chosen} onChange={event => setOutcome(event.target.value as FlagOutcome | "")}>
            <option value="">Still open</option>
            {outcomes.map(item => <option key={item} value={item}>{FLAG_OUTCOME_LABELS[item]}</option>)}
          </select>
        </div>
        <button
          type="button"
          className="button secondary"
          disabled={chosen === ""}
          aria-label={`Resolve flag on ${flag.target.label}`}
          onClick={() => {
            if (chosen === "") return;
            resolve(flag.flag_id, chosen, facts);
            announce("Flag resolved. See what changed below.");
            focusHeading();
          }}
        >
          Resolve
        </button>
        <button
          type="button"
          className="text-button"
          aria-label={`Remove flag on ${flag.target.label}`}
          onClick={() => {
            remove(flag.flag_id);
            announce("Flag removed.");
            focusHeading();
          }}
        >
          Remove
        </button>
      </div>
    </li>
  );
}

/** Says what the chosen route means and offers the ready-made request where one exists. Nothing is created without a click. */
function NextStep({ flag, announce }: { flag: MismatchFlag; announce: (message: string) => void }) {
  const { scenario, scenarioResult, analystDataRequests, upsertAnalystDataRequest } = useArtifact();
  const { target, route } = flag;
  if (route === "evidence-gap") return <p className="flag-next">Keep it for the next evidence review. The reviewed release stays as it is.</p>;
  if (route === "product-feedback") return <p className="flag-next">Download your flags and send the file to the product team.</p>;

  const existing = analystDataRequests.find(request => requestCoversFlag(request, target));
  if (existing) return <p className="flag-next"><a className="text-button" href={`#request-title-${existing.request_id}`}>Go to the data request</a></p>;
  if (!flagHasReadyRequest(target)) {
    return <p className="flag-next">There is no ready-made request for this one. Ask the local data owner directly.</p>;
  }
  if (target.kind === "national-estimate") {
    return (
      <p className="flag-next">
        <Link className="text-button" to={`/data-requests?finding=${encodeURIComponent(target.id)}#national-finding-picker`}>Start a data request</Link>
      </p>
    );
  }
  const field = sensitivityFieldFromDataRequestId(`session.sensitivity.${target.id}`);
  if (!field || !scenario || !scenarioResult) return <p className="flag-next">Fix the Strategy Lab inputs before creating a request.</p>;
  return (
    <p className="flag-next">
      <button
        type="button"
        className="text-button"
        onClick={() => {
          upsertAnalystDataRequest(createSensitivityDataRequest(scenario, field));
          announce("Data request created and included in the Planning Brief. The flag stays open until you resolve it.");
        }}
      >
        Create a data request
      </button>
    </p>
  );
}

function ResolvedFlag({ flag, announce }: { flag: MismatchFlag; announce: (message: string) => void }) {
  const { reopen, remove } = useMismatchFlags();
  if (!flag.resolution) return null;
  return (
    <li className="flag-item is-resolved">
      <FlagSummary flag={flag} />
      <p><strong>{FLAG_OUTCOME_LABELS[flag.resolution.outcome]}.</strong> {flag.resolution.what_changed}</p>
      <div className="flag-controls">
        <button
          type="button"
          className="text-button"
          aria-label={`Reopen flag on ${flag.target.label}`}
          onClick={() => {
            reopen(flag.flag_id);
            announce("Flag reopened.");
            focusHeading();
          }}
        >
          Reopen
        </button>
        <button
          type="button"
          className="text-button"
          aria-label={`Remove flag on ${flag.target.label}`}
          onClick={() => {
            remove(flag.flag_id);
            announce("Flag removed.");
            focusHeading();
          }}
        >
          Remove
        </button>
      </div>
    </li>
  );
}
