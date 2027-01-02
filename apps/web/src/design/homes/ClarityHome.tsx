import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { canDisplayDistributionSummary } from "@diagnostic-odyssey/contracts";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";
import { useArtifact } from "../../data/ArtifactContext";
import { formatEstimateInterval, formatEstimateValue, formatNativeValue } from "../../data/formatEstimateValue";
import { PRIMARY_TIME_ID } from "../../data/headlineFindings";
import { createPilotInputDraft } from "../../data/pilotInputDraft";
import { formatPlanningCurrency, formatPlanningNumber } from "../../data/planningNumberFormatting";
import { createPlanningScenarioDefaults } from "../../data/planningScenarioDefaults";
import { AUDIENCE, figureOf, measureLink, useReviewed } from "./shared";

/**
 * Restored: "Cupertino Clarity" of 23 November 2026 (e4f9dd2), a branch that was never merged. Its first
 * screen, with a working plan beside real figures, is the idea worth keeping. Two things are changed: the
 * headline "Health costs, finally clear." promised more than the evidence can, and estimates now carry
 * their intervals.
 */
export function ClarityHome() {
  const navigate = useNavigate();
  const { scenario, setScenario, setPilotInputDraft } = useArtifact();
  const { measure, measureCount, localCount } = useReviewed();
  const base = useMemo(() => scenario ?? createPlanningScenarioDefaults(), [scenario]);
  const [share, setShare] = useState(() => Math.round(base.reach * 100));
  const trial = useMemo(() => ({ ...base, reach: share / 100 }), [base, share]);
  const result = useMemo(() => calculateScenario(trial), [trial]);
  const fits = result.capacity_gap === 0;
  const most = Math.max(result.intended_reach, trial.capacity, 1);
  const spending = measure("meps24-gross-all-cause-spending-mean");
  const hours = measure(PRIMARY_TIME_ID);

  const open = () => {
    setScenario(trial);
    setPilotInputDraft(createPilotInputDraft(trial));
    void navigate("/pilot");
  };

  return (
    <div className="dh dh-clarity dh-inner">
      <header>
        <h1>See what your pilot would take.</h1>
        <p className="dh-sub">{AUDIENCE}</p>
        <div className="dh-actions">
          <Link className="button" to="/burden">Start with the evidence</Link>
          <Link className="button secondary" to="/pilot">Open Strategy Lab</Link>
        </div>
      </header>

      <div className="dh-bento">
        <section className="dh-card is-plan" aria-labelledby="dh-try">
          <h2 id="dh-try">Try a plan</h2>
          <p className="dh-card-note">Your assumptions, not evidence</p>
          <label htmlFor="dh-share">If <output>{share}%</output> of {formatPlanningNumber(trial.eligible_population)} eligible people come forward</label>
          <input id="dh-share" type="range" min={0} max={60} value={share} aria-valuetext={`${share}%`} onChange={event => setShare(Number(event.target.value))} />
          <svg viewBox="0 0 600 34" className="dh-fit" role="img" aria-label={`${formatPlanningNumber(result.reached_participants)} served, ${formatPlanningNumber(result.capacity_gap)} without a place, ${formatPlanningNumber(trial.capacity)} places`}>
            <rect className="is-room" x="0" y="6" width={(trial.capacity / most) * 600} height="22" rx="6" />
            <rect className="is-served" x="0" y="6" width={(result.reached_participants / most) * 600} height="22" rx="6" />
            {!fits && <rect className="is-over" x={(result.reached_participants / most) * 600 + 3} y="6" width={Math.max(3, (result.capacity_gap / most) * 600 - 3)} height="22" rx="6" />}
          </svg>
          <p className="dh-fit-note">{formatPlanningNumber(trial.capacity)} places planned</p>
          <dl aria-live="polite">
            <div><dt>Served</dt><dd>{formatPlanningNumber(result.reached_participants)}</dd></div>
            <div className={fits ? undefined : "is-over"}><dt>Without a place</dt><dd>{formatPlanningNumber(result.capacity_gap)}</dd></div>
            <div><dt>It would cost</dt><dd>{formatPlanningCurrency(result.program_resource_requirement)}</dd></div>
          </dl>
          <button type="button" className="text-button" onClick={open}>Continue in Strategy Lab</button>
        </section>

        <section className="dh-card is-evidence" aria-labelledby="dh-reality">
          <h2 id="dh-reality">What is known</h2>
          <p className="dh-card-note">Reviewed, adults 18–64 with current Long COVID, U.S. 2024</p>
          {spending && <p className="dh-giant"><Link to={measureLink(spending)}>{spending.distribution_summary && canDisplayDistributionSummary(spending) ? formatNativeValue(spending.distribution_summary.p50, spending.unit) : formatEstimateValue(spending)}</Link><span>{spending.distribution_summary && canDisplayDistributionSummary(spending) ? `is what half of them spent less than on health care, for all causes. The average was ${formatEstimateValue(spending)}` : "average health care spending per person, for all causes"}</span><small>Average: {formatEstimateInterval(spending)}</small></p>}
          {hours && <p className="dh-giant"><Link to={measureLink(hours)}>{figureOf(hours)} hours</Link><span>a year on health care paperwork, average per person{hours.distribution_summary && `. Half reported ${hours.distribution_summary.p50} or fewer`}</span><small>{formatEstimateInterval(hours)}</small></p>}
          <p className="dh-card-note is-last">Not costs caused by Long COVID, and not figures for West Virginia. <Link to="/burden">All {measureCount} measures</Link></p>
        </section>

        <Link className="dh-card is-tile" to="/local-context"><b>Local context</b><span>{localCount} statewide West Virginia indicators.</span></Link>
        <Link className="dh-card is-tile" to="/data-requests"><b>Still missing</b><span>Lost work, local cases, the effect of care navigation, and who would come forward.</span></Link>
        <Link className="dh-card is-tile" to="/brief"><b>Planning Brief</b><span>Evidence, assumptions and gaps, ready to print.</span></Link>
      </div>
    </div>
  );
}
