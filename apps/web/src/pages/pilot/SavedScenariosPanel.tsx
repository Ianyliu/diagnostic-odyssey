import { useEffect, useState, type FormEvent } from "react";
import { useArtifact } from "../../data/ArtifactContext";
import { formatMechanismLabel, formatPathwayStepLabel } from "../../data/pathwayBoundary";
import { useScenarioLibrary, type ActionResult } from "../../data/ScenarioLibraryContext";
import { pilotInputFields } from "../../data/pilotInputDraft";
import { formatPlanningCurrency, formatPlanningNumber } from "../../data/planningNumberFormatting.ts";
import {
  buildSavedComparison,
  describeSavedPilotContext,
  MAX_COMPARED_VERSIONS,
  type ComparisonColumn,
  type LoadedLocalContextLabels
} from "../../data/scenarioLibrary";
import { formatAppliedAssumption } from "../briefAssumptions";
import { formatSignedDelta, resultNumber } from "./pilotFormat";
import "./SavedScenariosPanel.css";

const savedAtFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

/** The four assumptions shown on sliders, used as a one-line summary of a saved version. */
const SUMMARY_FIELDS = pilotInputFields.filter(field =>
  ["reach", "capacity", "alternative_window_months", "per_participant_cost"].includes(field.key)
);

const OUTPUT_ROWS = [
  { key: "reached_participants", label: "Participants served", currency: false },
  { key: "capacity_gap", label: "Capacity gap", currency: false },
  { key: "difference_person_months", label: "Exposure difference (person-months)", currency: false },
  { key: "program_resource_requirement", label: "Resource requirement", currency: true }
] as const;

/** What each saved version was built on: its pathway target, local context and evidence releases. */
function basisRows(loaded: LoadedLocalContextLabels): readonly { key: string; label: string; value: (column: ComparisonColumn) => string }[] {
  return [
    { key: "step", label: "Target step", value: column => formatPathwayStepLabel(column.scenario.target_pathway_step) },
    { key: "mechanism", label: "Mechanism", value: column => formatMechanismLabel(column.scenario.mechanism) },
    { key: "context", label: "Local context attached", value: column => describeSavedPilotContext(column.pilotContext, loaded) },
    { key: "assumptions", label: "Planning assumption set", value: column => column.sources.planningAssumptionsVersion },
    { key: "national", label: "National evidence release", value: column => column.sources.nationalArtifactVersion },
    { key: "local", label: "Local evidence release", value: column => column.sources.localArtifactVersion ?? "Unavailable" }
  ];
}

function ComparisonTable({ columns }: { columns: readonly ComparisonColumn[] }) {
  const reference = columns[0]!;
  const { localContext } = useArtifact();
  const loaded: LoadedLocalContextLabels = {
    artifactVersion: localContext?.manifest.artifact_version ?? null,
    labelFor: id => localContext?.indicators.find(record => record.indicator_id === id)?.label
  };
  return (
    <div className="comparison-table-wrap" role="region" aria-label="Saved scenario comparison" tabIndex={0}>
      <table className="comparison-table saved-comparison-table">
        <caption className="sr-only">
          Inputs and recalculated outputs for the selected saved versions; differences are relative to {reference.label}
        </caption>
        <thead>
          <tr>
            <th scope="col">Quantity</th>
            {columns.map((column, index) => (
              <th key={column.versionId} scope="col">{column.label}{index === 0 && <small> reference</small>}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="saved-comparison-section"><th scope="rowgroup" colSpan={columns.length + 1}>Assumptions (saved inputs)</th></tr>
          {pilotInputFields.map(field => (
            <tr key={field.key}>
              <th scope="row">{field.label}</th>
              {columns.map((column, index) => (
                <td key={column.versionId} className={index > 0 && column.scenario[field.key] !== reference.scenario[field.key] ? "is-different" : undefined}>
                  {formatAppliedAssumption(column.scenario, field)}
                </td>
              ))}
            </tr>
          ))}
          <tr className="saved-comparison-section"><th scope="rowgroup" colSpan={columns.length + 1}>Outputs (recalculated now)</th></tr>
          {OUTPUT_ROWS.map(row => (
            <tr key={row.key}>
              <th scope="row">{row.label}</th>
              {columns.map((column, index) => {
                if (!column.result) {
                  return <td key={column.versionId}>Not recalculated: saved under a different calculation contract</td>;
                }
                const value = column.result[row.key];
                const delta = index === 0 || !reference.result ? null : formatSignedDelta(value - reference.result[row.key], row.currency);
                return (
                  <td key={column.versionId}>
                    {row.currency ? formatPlanningCurrency(value) : formatPlanningNumber(value, resultNumber)}
                    {delta && <small className="saved-delta"> {delta}</small>}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr className="saved-comparison-section"><th scope="rowgroup" colSpan={columns.length + 1}>Basis (as saved)</th></tr>
          {basisRows(loaded).map(row => (
            <tr key={row.key}>
              <th scope="row">{row.label}</th>
              {columns.map((column, index) => (
                <td key={column.versionId} className={index > 0 && row.value(column) !== row.value(reference) ? "is-different" : undefined}>
                  {row.value(column)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Shown instead of saving while an edited input is not applied: a save stores the applied inputs and would discard the draft. */
const DRAFT_NOT_SAVED: ActionResult = {
  ok: false,
  message: "Nothing was saved: an edited input above is not valid, so it is not applied. Correct it first; saving now would store the earlier applied values and discard your edits."
};

export function SavedScenariosPanel({ invalidDraft = false }: { invalidDraft?: boolean }) {
  const library = useScenarioLibrary();
  const [name, setName] = useState("");
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [renaming, setRenaming] = useState<{ scenarioId: string; value: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [compared, setCompared] = useState<string[]>([]);
  // Rename, Delete, Confirm and Keep replace one another, so the focused control unmounts on activation.
  // Focus moves to the control that takes its place (or to the section heading after a delete).
  const [focusTarget, setFocusTarget] = useState<string | null>(null);
  useEffect(() => {
    if (!focusTarget) return;
    document.getElementById(focusTarget)?.focus();
    setFocusTarget(null);
  }, [focusTarget]);

  const versionsById = new Map(library.catalog.versions.map(version => [version.versionId, version]));
  const presentCompared = compared.filter(versionId => versionsById.has(versionId));
  const comparison = presentCompared.length >= 2 ? buildSavedComparison(library.catalog, presentCompared) : null;

  const report = (result: ActionResult) => setFeedback(result);
  const submitNew = (event: FormEvent) => {
    event.preventDefault();
    if (invalidDraft) { report(DRAFT_NOT_SAVED); return; }
    void library.saveAsNew(name).then(result => {
      report(result);
      if (result.ok) setName("");
    });
  };
  const toggleCompared = (versionId: string) => {
    setCompared(current => {
      // Versions deleted or hidden by a scope switch no longer count towards the limit.
      const live = current.filter(id => versionsById.has(id));
      if (live.includes(versionId)) return live.filter(id => id !== versionId);
      return live.length >= MAX_COMPARED_VERSIONS ? live : [...live, versionId];
    });
  };

  return (
    <section id="pilot-saved" className="saved-scenarios" aria-labelledby="saved-scenarios-title">
      <div>
        <p className="visual-kicker">SAVED SCENARIOS</p>
        <h3 id="saved-scenarios-title" tabIndex={-1}>Save, version and restore planning assumptions</h3>
      </div>
      <p className="micro-caption">
        A scenario is saved only when you choose to save it. Each save is an unchangeable version of the inputs;
        results are recalculated whenever a version is restored or compared. Evidence, local-context selections for the
        Brief and data requests are not part of a saved scenario.
      </p>

      <div className="saved-scenarios-status" role="status">
        {library.linkedFamily && library.linkedVersion ? (
          <span className={`status ${library.hasUnsavedChanges ? "status-assumption" : "status-neutral"}`}>
            {library.linkedFamily.currentName} · v{library.linkedVersion.revision}{library.hasUnsavedChanges ? " · edited since save" : " · saved"}
          </span>
        ) : (
          <span className="status status-gap">Applied scenario is not saved</span>
        )}
      </div>

      <form className="saved-scenarios-save" onSubmit={submitNew}>
        <label htmlFor="saved-scenario-name">Name for a new saved scenario</label>
        <div>
          <input
            id="saved-scenario-name"
            value={name}
            maxLength={120}
            autoComplete="off"
            placeholder="For example, Regional plan with weekend clinic"
            onChange={event => setName(event.target.value)}
          />
          <button className="button" type="submit">Save as new scenario</button>
          {library.linkedFamily && (
            <button
              className="button secondary"
              type="button"
              aria-disabled={!library.hasUnsavedChanges}
              onClick={() => { if (invalidDraft) report(DRAFT_NOT_SAVED); else void library.saveVersion().then(report); }}
            >
              Save new version of {library.linkedFamily.currentName}
            </button>
          )}
        </div>
        <p className="micro-caption">Avoid names that identify a person or contain sensitive details: browser storage is not encrypted.</p>
      </form>

      <fieldset className="saved-scenarios-scope">
        <legend>Where saved scenarios are kept</legend>
        <label>
          <input type="radio" name="saved-scope" checked={library.scope === "session"} onChange={() => library.changeScope("session")} />
          <span><strong>This tab only</strong> Removed when the tab closes.</span>
        </label>
        <label>
          <input type="radio" name="saved-scope" checked={library.scope === "device"} onChange={() => library.changeScope("device")} />
          <span><strong>Keep on this device</strong> Stays in this browser until you delete it. Not synced or backed up.</span>
        </label>
        <p className="micro-caption">The two are separate libraries. Switching shows the other one; nothing is copied or merged.</p>
      </fieldset>

      {library.loadProblem && <p className="caution" role="alert">{library.loadProblem}</p>}
      {feedback && (
        <p className={feedback.ok ? "saved-feedback is-ok" : "saved-feedback is-error"} role={feedback.ok ? "status" : "alert"}>
          {feedback.message}
        </p>
      )}

      {library.catalog.families.length === 0 ? (
        <div className="empty-state">
          <strong>No saved scenarios in this library.</strong>
          <p>Set the assumptions above, name the scenario and save it to compare it with another later.</p>
        </div>
      ) : (
        <ul className="saved-family-list">
          {library.catalog.families.map(family => {
            const versions = family.versionIds.map(versionId => versionsById.get(versionId)!).reverse();
            const isLinked = library.linkedFamily?.scenarioId === family.scenarioId;
            const isRenaming = renaming?.scenarioId === family.scenarioId;
            // Repeated controls (Rename, Delete, Compare, Restore, Duplicate) keep their visible names and are
            // described by the scenario name and version they act on.
            const familyHeadingId = `saved-family-${family.scenarioId}`;
            const familyRef = isRenaming ? undefined : familyHeadingId;
            return (
              <li key={family.scenarioId} className={"saved-family" + (isLinked ? " is-linked" : "")}>
                <div className="saved-family-head">
                  {isRenaming ? (
                    <form
                      className="saved-rename"
                      onSubmit={event => {
                        event.preventDefault();
                        void library.rename(family.scenarioId, renaming.value).then(result => {
                          report(result);
                          if (result.ok) {
                            setRenaming(null);
                            setFocusTarget(`saved-rename-${family.scenarioId}`);
                          }
                        });
                      }}
                    >
                      <label className="sr-only" htmlFor={`rename-${family.scenarioId}`}>New name for {family.currentName}</label>
                      <input id={`rename-${family.scenarioId}`} value={renaming.value} maxLength={120} onChange={event => setRenaming({ scenarioId: family.scenarioId, value: event.target.value })} />
                      <button className="button secondary" type="submit">Save name</button>
                      <button className="text-button" type="button" onClick={() => { setRenaming(null); setFocusTarget(`saved-rename-${family.scenarioId}`); }}>Cancel</button>
                    </form>
                  ) : (
                    <h4 id={familyHeadingId}>{family.currentName}{isLinked && <span className="status status-selection">Applied</span>}</h4>
                  )}
                  <div className="saved-family-actions">
                    <button
                      id={`saved-rename-${family.scenarioId}`}
                      className="text-button"
                      type="button"
                      aria-describedby={familyRef}
                      onClick={() => {
                        setRenaming({ scenarioId: family.scenarioId, value: family.currentName });
                        setFocusTarget(`rename-${family.scenarioId}`);
                      }}
                    >
                      Rename
                    </button>
                    {confirmDelete === family.scenarioId ? (
                      <>
                        <button id={`saved-confirm-${family.scenarioId}`} className="text-button saved-danger" type="button" aria-describedby={familyRef} onClick={() => {
                          void library.remove(family.scenarioId).then(result => {
                            report(result);
                            setConfirmDelete(null);
                            setFocusTarget(result.ok ? "saved-scenarios-title" : `saved-delete-${family.scenarioId}`);
                          });
                        }}>
                          Confirm delete ({family.versionIds.length} version{family.versionIds.length === 1 ? "" : "s"})
                        </button>
                        <button className="text-button" type="button" onClick={() => { setConfirmDelete(null); setFocusTarget(`saved-delete-${family.scenarioId}`); }}>Keep</button>
                      </>
                    ) : (
                      <button
                        id={`saved-delete-${family.scenarioId}`}
                        className="text-button"
                        type="button"
                        aria-describedby={familyRef}
                        onClick={() => { setConfirmDelete(family.scenarioId); setFocusTarget(`saved-confirm-${family.scenarioId}`); }}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
                <ol className="saved-version-list" reversed>
                  {versions.map(version => {
                    const scenario = version.snapshot.scenario;
                    const checked = presentCompared.includes(version.versionId);
                    const versionMetaId = `saved-version-${version.versionId}`;
                    const describedBy = [familyRef, versionMetaId].filter(Boolean).join(" ");
                    return (
                      <li key={version.versionId}>
                        <div className="saved-version-meta" id={versionMetaId}>
                          <strong>v{version.revision}</strong>
                          <span>{savedAtFormat.format(new Date(version.savedAt))}</span>
                          {version.nameAtSave !== family.currentName && <span>saved as “{version.nameAtSave}”</span>}
                          <span className="saved-version-inputs">
                            {SUMMARY_FIELDS.map(field => `${formatAppliedAssumption(scenario, field)} ${field.label.toLowerCase()}`).join(" · ")}
                          </span>
                        </div>
                        <div className="saved-version-actions">
                          <label className="saved-compare-toggle">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!checked && presentCompared.length >= MAX_COMPARED_VERSIONS}
                              aria-describedby={describedBy}
                              onChange={() => toggleCompared(version.versionId)}
                            />
                            Compare
                          </label>
                          <button className="button secondary" type="button" aria-describedby={describedBy} onClick={() => report(library.restore(version.versionId))}>Restore</button>
                          <button className="text-button" type="button" aria-describedby={describedBy} onClick={() => { void library.duplicate(version.versionId).then(report); }}>Duplicate</button>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </li>
            );
          })}
        </ul>
      )}

      {library.catalog.versions.length >= 2 && (
        <section className="saved-comparison" aria-labelledby="saved-comparison-title">
          <h4 id="saved-comparison-title">Compare saved versions</h4>
          {comparison?.ok ? (
            <>
              <ComparisonTable columns={comparison.columns} />
              <p className="micro-caption">
                Differences are relative to the first version selected. This is arithmetic on assumptions, with no score,
                ranking or recommended scenario, and it is not carried into the Planning Brief.
              </p>
            </>
          ) : (
            <p className="subtle">Tick Compare on two or three saved versions to see their inputs and outputs side by side.</p>
          )}
        </section>
      )}
    </section>
  );
}
