import { Link, useLocation } from "react-router-dom";
import { canExportEstimate } from "@diagnostic-odyssey/contracts";
import { getConditionAdapter } from "@diagnostic-odyssey/condition-adapters";
import { useArtifact } from "../data/ArtifactContext";
import { isDataRequestCurrentForScenario } from "../data/dataRequestTemplates";
import { isNationalFindingRequestCurrent } from "../data/nationalFindingRequests";
import { describeScenario } from "../data/scenarioPresentation";
import { useScenarioLibrary } from "../data/ScenarioLibraryContext";
import { activeStageView, routeFirstViews, stageViewsForPath } from "../data/workspaceNavigation";
import { useEditionDrawer } from "./EditionDrawerContext";
import { strategyLabHome, useDesign } from "../design/designStore";
import { UncertaintyLensToggle } from "./UncertaintyLens";
import "./WorkspaceContextStrip.css";

/**
 * The bar under the header on workspace routes. On the left, everything that belongs to the current
 * stage: its other views and supporting tools, or the sections of a long page. On the right, the
 * view option that applies here and one "Scope" disclosure holding which edition, population and
 * evidence layers are loaded and the fact that the workspace lives in this browser tab only. It
 * reports loaded state; it is not a readiness score and never combines the layers.
 */
export function WorkspaceContextStrip({ advisorAvailable = false }: { advisorAvailable?: boolean }) {
  const {
    bundle,
    localContext,
    localContextStatus,
    selectedLocalContextIds,
    scenario,
    analystDataRequests
  } = useArtifact();
  const { pathname } = useLocation();
  const { openEdition } = useEditionDrawer();
  const library = useScenarioLibrary();
  const routeFirst = strategyLabHome(useDesign()) !== "/pilot";

  if (!bundle) return null;

  const released = stageViewsForPath(pathname, { advisorAvailable });
  const views = routeFirst ? routeFirstViews(pathname, released) : released;
  const activeView = views ? activeStageView(pathname, views) : null;
  // The lens re-ranks reviewed estimates, so it is offered where those are listed and nowhere else.
  const showLens = pathname.startsWith("/burden");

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
    ? analystDataRequests.filter(request =>
      isDataRequestCurrentForScenario(request, scenario) && isNationalFindingRequestCurrent(request, bundle)
    ).length
    : 0;
  const scenarioLabel = !scenario
    ? "No valid scenario"
    : library.linkedFamily && library.linkedVersion
      ? `${library.linkedFamily.currentName} · v${library.linkedVersion.revision}${library.hasUnsavedChanges ? " (edited)" : ""}`
      : describeScenario(scenario).label;

  return (
    <div className="workspace-context">
      <div className="workspace-context-inner">
        {views ? (
          <nav className="stage-views" aria-label={views.label}>
            {views.views.map(view =>
              view.kind === "section" ? (
                <a key={view.to} className="stage-view is-section" href={view.to}>{view.label}</a>
              ) : (
                <Link
                  key={view.to}
                  to={view.to}
                  className={"stage-view" + (activeView === view.to ? " is-current" : "")}
                  aria-current={activeView === view.to ? "page" : undefined}
                >
                  {view.label}
                  {view.tag && <span className="stage-view-tag">{view.tag}</span>}
                </Link>
              )
            )}
          </nav>
        ) : (
          // A route with no views of its own (Data requests) names the scenario its content depends on.
          <p className="stage-note">
            <span>Applied scenario</span> {scenarioLabel}
          </p>
        )}

        <div className="workspace-context-tools">
          {showLens && <UncertaintyLensToggle />}
          <details className="workspace-context-session">
            <summary>
              <span className="workspace-context-session-mark" aria-hidden="true" />
              <span className="workspace-context-scope">Edition 01 · </span>
              <span>Session only<span className="workspace-context-session-detail"> · not saved</span></span>
            </summary>
            <aside className="workspace-context-session-panel" aria-label="Workspace scope and session state">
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
              <p>
                <strong>This workspace lives in this browser tab.</strong> Selections, assumptions, data
                requests and flags are cleared when the tab is reloaded or closed, and a new tab starts from the defaults.
                Only scenarios you explicitly save in Strategy Lab are kept.
              </p>
              <p>
                To keep a record, print or export from the Planning Brief. The JSON companion is an archival
                record of the Brief; it cannot be re-imported to restore a session.
              </p>
              <Link className="text-button" to="/brief#brief-export-actions">Go to the Planning Brief to export →</Link>
              <Link className="text-button" to="/pilot#pilot-saved">Save the scenario in Strategy Lab →</Link>
              <button type="button" className="text-button" aria-haspopup="dialog" onClick={() => openEdition()}>
                Coverage and roadmap: editions and what each can support →
              </button>
            </aside>
          </details>
        </div>
      </div>
    </div>
  );
}
