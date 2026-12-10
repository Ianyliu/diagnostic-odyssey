import { Link } from "react-router-dom";
import { canExportEstimate } from "@diagnostic-odyssey/contracts";
import { getConditionAdapter } from "@diagnostic-odyssey/condition-adapters";
import { useArtifact } from "../data/ArtifactContext";
import { isDataRequestCurrentForScenario } from "../data/dataRequestTemplates";
import { describeScenario } from "../data/scenarioPresentation";
import { useScenarioLibrary } from "../data/ScenarioLibraryContext";
import "./WorkspaceContextStrip.css";

/**
 * Workspace scope strip: which edition, population and evidence layers the analyst is looking at,
 * and the fact that the workspace lives in this browser tab only. It reports loaded state; it is
 * not a readiness score and never combines the layers.
 */
export function WorkspaceContextStrip() {
  const {
    bundle,
    localContext,
    localContextStatus,
    selectedLocalContextIds,
    scenario,
    analystDataRequests
  } = useArtifact();

  const library = useScenarioLibrary();

  if (!bundle) return null;

  const reviewedMeasureCount = bundle.burden_domains
    .flatMap(domain => domain.measures)
    .filter(canExportEstimate).length;
  const conditionLabel =
    getConditionAdapter(bundle.context.condition_id)?.label ?? bundle.context.condition_id;
  const localLabel =
    localContextStatus === "loaded" && localContext
      ? `${localContext.geography.geography_name} · ${selectedLocalContextIds.length} of ${localContext.indicators.length} in Brief`
      : localContextStatus === "error"
        ? "Unavailable"
        : "Loading";
  const currentRequestCount = scenario
    ? analystDataRequests.filter(request => isDataRequestCurrentForScenario(request, scenario)).length
    : 0;
  const scenarioLabel = !scenario
    ? "No valid scenario"
    : library.linkedFamily && library.linkedVersion
      ? `${library.linkedFamily.currentName} · v${library.linkedVersion.revision}${library.hasUnsavedChanges ? " (edited)" : ""}`
      : describeScenario(scenario).label;

  return (
    <aside className="workspace-context" aria-label="Workspace scope and session state">
      <div className="workspace-context-inner">
        <dl className="workspace-context-facts">
          <div className="is-edition">
            <dt>Edition 01</dt>
            <dd>{conditionLabel} · adults {bundle.context.age_range}</dd>
          </div>
          <div className="is-reviewed">
            <dt>National evidence</dt>
            <dd>{reviewedMeasureCount} reviewed measures · {bundle.context.evidence_year}</dd>
          </div>
          <div className="is-context">
            <dt>Local context</dt>
            <dd>{localLabel}</dd>
          </div>
          <div className="is-assumption">
            <dt>Scenario</dt>
            <dd>
              {scenarioLabel}
              {currentRequestCount > 0 && ` · ${currentRequestCount} data ${currentRequestCount === 1 ? "request" : "requests"}`}
            </dd>
          </div>
        </dl>
        <details className="workspace-context-session">
          <summary>
            <span className="workspace-context-session-mark" aria-hidden="true" />
            <span>Session only<span className="workspace-context-session-detail"> · not saved</span></span>
          </summary>
          <div className="workspace-context-session-panel">
            <p>
              <strong>This workspace lives in this browser tab.</strong> Selections, assumptions and data
              requests are cleared when the tab is reloaded or closed, and a new tab starts from the defaults.
              Only scenarios you explicitly save in Strategy Lab are kept.
            </p>
            <p>
              To keep a record, print or export from the Planning Brief. The JSON companion is an archival
              record of the Brief; it cannot be re-imported to restore a session.
            </p>
            <Link className="text-button" to="/brief">Go to the Planning Brief to export →</Link>
            <Link className="text-button" to="/pilot#pilot-saved">Save the scenario in Strategy Lab →</Link>
          </div>
        </details>
      </div>
    </aside>
  );
}
