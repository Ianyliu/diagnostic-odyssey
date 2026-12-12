import { useMemo, useState, type RefObject } from "react";
import { serializeBriefJson, type PlanningBrief } from "@diagnostic-odyssey/brief-core";
import { describeNationalFindingCitation, formatEstimateInterval, formatEstimateValue, formatLocalContextValue } from "../model/app.ts";
import { figureById } from "../model/evidence.ts";
import { months, people, percent, personMonths, usd, workingFor } from "../model/planView.ts";
import { standingBlanks, BLANK_KIND_LABEL } from "../model/unknowns.ts";
import { draftEvaluation, pilotLocalContext } from "../model/workspace.ts";
import { hrefFor } from "../router.ts";
import { useStore } from "../state.tsx";
import { Ink, Result } from "../ui/materials.tsx";

function briefText(brief: PlanningBrief): string {
  const lines = [brief.title, `Generated ${brief.generated_at} · ${brief.artifact_version}`, "", "KNOWN (reviewed national evidence, MEPS 2024)"];
  for (const e of brief.burden_findings) lines.push(`- ${e.label}: ${formatEstimateValue(e)} (${formatEstimateInterval(e)})`);
  if (brief.local_context.length) {
    lines.push("", `KNOWN (West Virginia state context, ${brief.local_context.length} records; not Long COVID data)`);
    for (const r of brief.local_context) lines.push(`- ${r.label}: ${formatLocalContextValue(r)}`);
  }
  if (brief.scenario) {
    const { input, result } = brief.scenario;
    lines.push("", "ASSUMED (planning assumptions and deterministic arithmetic)",
      `- Eligible ${people(input.eligible_population)}; reach ${percent(input.reach)}; capacity ${people(input.capacity)}`,
      `- Windows ${months(input.baseline_window_months)} today, ${months(input.alternative_window_months)} planned, over ${months(input.horizon_months)}`,
      `- Costs ${usd(input.fixed_cost)} fixed + ${usd(input.per_participant_cost)} per participant`,
      `- Intended ${people(result.intended_reach)}; within capacity ${people(result.reached_participants)}; beyond capacity ${people(result.capacity_gap)}`,
      `- Assumed difference ${personMonths(result.difference_person_months)}; resource requirement ${usd(result.program_resource_requirement)}`);
  }
  lines.push("", "UNKNOWN (data requests)");
  if (brief.data_requests.length === 0) lines.push("- None included.");
  for (const request of brief.data_requests) lines.push(`- ${request.target_question}`);
  lines.push("", "BOUNDARIES");
  for (const warning of brief.warnings) lines.push(`- ${warning}`);
  return lines.join("\n");
}

export function Brief({ headingRef }: { headingRef: RefObject<HTMLHeadingElement | null> }) {
  const { evidence, figures, state, brief: compose } = useStore();
  const brief = useMemo(() => compose(), [compose]);
  const [status, setStatus] = useState("");
  const scenario = brief.scenario;
  const working = scenario ? workingFor(scenario.input, scenario.result) : null;
  const featured = state.featured.filter(id => brief.burden_findings.some(e => e.estimate_id === id)).map(id => figureById(figures, id));
  const beside = pilotLocalContext(evidence, state);
  const staleExcluded = state.briefDataRequestIds.filter(id => !brief.data_requests.some(request => request.request_id === id)).length;
  const blanks = standingBlanks(evidence.bundle);
  const { applied } = draftEvaluation(state);
  const acs = brief.local_context.filter(record => record.unit === "percent" || record.indicator_id.endsWith(".designated-distinct-count"));

  const download = () => {
    let url: string | null = null;
    try {
      url = URL.createObjectURL(new Blob([serializeBriefJson(brief)], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${brief.artifact_version}-planning-brief.json`;
      anchor.click();
      setStatus("JSON download requested with the Planning Brief shown here.");
    } catch (cause) {
      setStatus(cause instanceof Error ? cause.message : "JSON download could not start.");
    } finally {
      if (url) { const done = url; window.setTimeout(() => URL.revokeObjectURL(done), 1000); }
    }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(briefText(brief)); setStatus("Copied the Brief as plain text."); }
    catch { setStatus("Copying is not available here; use Print or Download JSON."); }
  };

  const checks: { ok: boolean; text: string }[] = [
    scenario && scenario.result.capacity_gap > 0
      ? { ok: false, text: `${people(scenario.result.capacity_gap)} intended participants are beyond modeled capacity.` }
      : { ok: true, text: "Modeled capacity covers every intended participant." },
    applied ? { ok: true, text: "The plan shown is the applied plan." } : { ok: false, text: "A draft value in Strategy Lab is not applied; the Brief uses the last applied plan." },
    brief.data_requests.length > 0 ? { ok: true, text: `${brief.data_requests.length} local question${brief.data_requests.length === 1 ? "" : "s"} included.` } : { ok: false, text: "No local questions included yet." },
    staleExcluded > 0 ? { ok: false, text: `${staleExcluded} selected question${staleExcluded === 1 ? " is" : "s are"} stale and left out until refreshed.` } : { ok: true, text: "No stale questions." },
    brief.local_context.length > 0 ? { ok: true, text: `${brief.local_context.length} West Virginia records included as context.` } : { ok: false, text: "No West Virginia context included." },
    { ok: true, text: "No reviewed effect evidence is loaded; the Brief says so rather than estimating one." }
  ];

  return (
    <div className="wrap page">
      <header className="page-head no-print">
        <p className="kicker"><span className="glyph glyph-sheet" aria-hidden="true" /> Planning Brief</p>
        <h1 ref={headingRef} tabIndex={-1}>The plan, on one sheet</h1>
        <p className="lead">Composed by Diagnostic Odyssey's own Planning Brief composer from your current selections. What this sheet shows is what its JSON carries.</p>
      </header>
      <div className="brief-layout">
        <article className="sheet brief-sheet" aria-labelledby="brief-sheet-title">
          <div className="brief-title">
            <p className="kicker">Planning Brief · Edition 01 · Long COVID · U.S. national evidence with West Virginia context</p>
            <h2 id="brief-sheet-title">{brief.title}</h2>
            <p className="brief-meta">
              Generated {brief.generated_at} · national release {brief.artifact_version} · local context {brief.context.local_context_id ?? "not included"} · scenario {scenario?.input.scenario_id ?? "none"}
            </p>
          </div>

          <section className="band" aria-labelledby="band-known">
            <div className="band-head"><span className="glyph glyph-ink" aria-hidden="true" /><h3 id="band-known">Known</h3><span className="rule" /></div>
            <div className="facts">
              {featured.map(figure => (
                <div className="fact" key={figure.id}>
                  <Ink figure={figure} />
                  <p>{figure.plain}</p>
                  <p className="ci">{figure.intervalText}</p>
                </div>
              ))}
            </div>
            <p className="small muted band-note">All {brief.burden_findings.length} reviewed national estimates are in the appendix and the JSON. National figures describe U.S. adults aged 18⁠–⁠64 (MEPS 2024), not West Virginia.</p>
            {brief.local_context.length > 0 ? (
              <div className="ground-summary">
                <p className="kicker">West Virginia ground · {brief.local_context.length} records · state level, not Long COVID data</p>
                <ul className="ground-list">{acs.map(record => <li key={record.indicator_id}>{record.label}: <span className="m-ground">{formatLocalContextValue(record)}</span></li>)}</ul>
                {beside ? <p className="small">Set beside the plan: {beside.label}, <span className="m-ground">{formatLocalContextValue(beside)}</span>. Context only.</p> : null}
              </div>
            ) : <p className="small">No West Virginia context included. <a className="linkish no-print" href={hrefFor("known")}>Choose records</a></p>}
          </section>

          <section className="band" aria-labelledby="band-assumed">
            <div className="band-head"><span className="glyph glyph-you" aria-hidden="true" /><h3 id="band-assumed">Assumed</h3><span className="rule" /></div>
            {scenario && working ? (
              <div className="prose-band">
                <p>
                  Assuming <span className="m-pencil">{people(scenario.input.eligible_population)}</span> eligible adults and an intended reach of <span className="m-pencil">{percent(scenario.input.reach)}</span>,
                  the pilot intends <Result fact="brief.intended_reach" text={people(scenario.result.intended_reach)} working={working.intended} /> participants.
                  With modeled capacity for <span className="m-pencil">{people(scenario.input.capacity)}</span>, <Result fact="brief.reached_participants" text={people(scenario.result.reached_participants)} working={working.reached} /> are within it and <Result fact="brief.capacity_gap" text={people(scenario.result.capacity_gap)} working={working.gap} /> beyond it.
                </p>
                <p>
                  Shortening an assumed <span className="m-pencil">{months(scenario.input.baseline_window_months)}</span> recognition window to <span className="m-pencil">{months(scenario.input.alternative_window_months)}</span> over <span className="m-pencil">{months(scenario.input.horizon_months)}</span> gives{" "}
                  <Result fact="brief.difference_person_months" text={personMonths(scenario.result.difference_person_months)} working={working.difference} /> of assumed difference.
                  At <span className="m-pencil">{usd(scenario.input.fixed_cost)}</span> fixed plus <span className="m-pencil">{usd(scenario.input.per_participant_cost)}</span> per participant, the resource requirement is <Result fact="brief.program_resource_requirement" text={usd(scenario.result.program_resource_requirement)} working={working.resources} />.
                </p>
              </div>
            ) : <p>No applied plan. <a className="linkish" href={hrefFor("plan")}>Sketch one in Strategy Lab</a></p>}
          </section>

          <section className="band" aria-labelledby="band-unknown">
            <div className="band-head"><span className="glyph glyph-blank" aria-hidden="true" /><h3 id="band-unknown">Unknown</h3><span className="rule" /></div>
            {brief.data_requests.length > 0 ? (
              <ol className="brief-requests" id="brief-data-requests">
                {brief.data_requests.map(request => (
                  <li key={request.request_id}>
                    <p className="serif">{request.target_question}</p>
                    <p className="small muted">Ask: {request.likely_source_owner}.{" "}{describeNationalFindingCitation(request, brief.burden_findings) ?? ""}</p>
                  </li>
                ))}
              </ol>
            ) : <p className="small">No local questions included. <a className="linkish no-print" href={hrefFor("unknown")}>Choose questions to ask</a></p>}
            <ul className="brief-blanks">
              {blanks.map(blank => <li key={blank.id}><span className="m-blank" aria-hidden="true">blank</span> <span><b>{blank.question}</b> <span className="muted">({BLANK_KIND_LABEL[blank.kind].toLowerCase()})</span></span></li>)}
            </ul>
          </section>

          <section className="band" aria-labelledby="band-boundaries">
            <div className="band-head"><h3 id="band-boundaries">How to read this Brief</h3><span className="rule" /></div>
            <ul className="boundaries" data-boundary="">
              {brief.warnings.map(warning => <li key={warning}>{warning}</li>)}
            </ul>
          </section>

          <section className="band appendix" aria-labelledby="band-appendix">
            <div className="band-head"><h3 id="band-appendix">Appendix · every figure in the JSON</h3><span className="rule" /></div>
            <div className="table-scroll" data-scroll-region="" tabIndex={0} aria-label="Reviewed national estimates">
              <table>
                <thead><tr><th scope="col">Reviewed national estimate</th><th scope="col">Value</th><th scope="col">Interval</th></tr></thead>
                <tbody>
                  {brief.burden_findings.map(e => <tr key={e.estimate_id}><td>{e.label}</td><td className="num" data-fact={`${e.estimate_id}#appendix`}>{formatEstimateValue(e)}</td><td className="num">{formatEstimateInterval(e)}</td></tr>)}
                </tbody>
              </table>
            </div>
            {brief.local_context.length > 0 ? (
              <div className="table-scroll" data-scroll-region="" tabIndex={0} aria-label="West Virginia records">
                <table>
                  <thead><tr><th scope="col">West Virginia record (state level)</th><th scope="col">Value</th></tr></thead>
                  <tbody>
                    {brief.local_context.map(r => <tr key={r.indicator_id}><td>{r.label}</td><td className="num" data-fact={`${r.indicator_id}#appendix`}>{formatLocalContextValue(r)}</td></tr>)}
                  </tbody>
                </table>
              </div>
            ) : null}
          </section>
        </article>

        <aside className="margin" aria-label="Brief summary and actions">
          <div className="sheet">
            <h2>On this sheet</h2>
            <div className="tally">
              <div><span className="glyph glyph-ink" aria-hidden="true" /><span>Reviewed national estimates</span><b>{brief.burden_findings.length}</b></div>
              <div><span className="glyph glyph-ink" aria-hidden="true" /><span>West Virginia records</span><b>{brief.local_context.length}</b></div>
              <div><span className="glyph glyph-you" aria-hidden="true" /><span>Assumptions you set</span><b>{scenario ? 8 : 0}</b></div>
              <div><span className="glyph glyph-blank" aria-hidden="true" /><span>Local questions</span><b>{brief.data_requests.length}</b></div>
              <div><span className="glyph glyph-blank" aria-hidden="true" /><span>Standing blanks</span><b>{blanks.length}</b></div>
            </div>
          </div>
          <div className="sheet">
            <h2>Before the meeting</h2>
            <ul className="checks">
              {checks.map(check => <li key={check.text} className={check.ok ? "ok" : "flag"}><span aria-hidden="true">{check.ok ? "✓" : "!"}</span><span>{check.text}</span></li>)}
            </ul>
          </div>
          <div className="sheet actions">
            <h2>Take it with you</h2>
            <button type="button" className="btn btn-solid" onClick={() => window.print()}>Print or save PDF</button>
            <button type="button" className="btn btn-quiet" onClick={download}>Download JSON</button>
            <button type="button" className="btn btn-quiet" onClick={copy}>Copy as text</button>
            <p className="small muted" role="status">{status}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
