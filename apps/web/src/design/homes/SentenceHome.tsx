import { useMemo } from "react";
import { Link } from "react-router-dom";
import type { Scenario } from "@diagnostic-odyssey/contracts";
import { useArtifact } from "../../data/ArtifactContext";
import { LAB_ROUTE, labConceptsEnabled } from "../../data/labConcepts";
import { formatEstimateInterval } from "../../data/formatEstimateValue";
import { InlineNumber } from "../../lab/components/PlanSentence";
import { BREAK_REASONS, UNKNOWN_CLAUSES, count, lowerFirst, money, promiseSentence } from "../../lab/format";
import { choosePlaces, editPlan } from "../../lab/labEdits";
import { brokenParts, evaluate } from "../../lab/model/plan";
import { routeFor, routeOrder, turnoutText } from "../../lab/routeWords";
import { useLab } from "../../lab/useLab";
import "../../lab/lab.css";
import { figureOf, measureLink, useReviewed } from "./shared";

/**
 * New. No picture, no cards: the product in plain sentences. A pilot is one sentence whose numbers can be
 * typed over. What is known is written solid, what is assumed dashed, and what is missing dotted.
 */
export function SentenceHome() {
  const { scenario } = useArtifact();
  const { headlines } = useReviewed();
  return (
    <div className="dh dh-sentence dh-inner">
      <h1>A pilot, in one sentence</h1>
      {scenario && <Pilot scenario={scenario} />}

      <section aria-labelledby="dh-known">
        <h2 id="dh-known">What is known</h2>
        <ul className="dh-lines is-known">
          {headlines.map(({ spec, estimate }) => (
            <li key={spec.estimateId}><Link to={measureLink(estimate)}>{figureOf(estimate)}</Link> {spec.label(estimate)}. <small>{formatEstimateInterval(estimate)}</small></li>
          ))}
        </ul>
        <p className="dh-note">Reviewed national survey estimates, AHRQ MEPS 2024. Spending is for all causes, so it is not what Long COVID itself costs. <Link to="/burden">Every measure</Link></p>
      </section>

      <section aria-labelledby="dh-missing">
        <h2 id="dh-missing">What is still missing</h2>
        <ul className="dh-lines is-missing">
          <li><Link to="/burden/work">How much work it costs people.</Link> No measure of lost work has been released here.</li>
          <li><Link to="/local-context">How many people in West Virginia have it.</Link> There is no local estimate, and the national one cannot be scaled down into one.</li>
          <li><Link to="/evidence">Whether helping people find care changes any of this.</Link> No reviewed evidence of an effect is loaded.</li>
          <li><Link to={labConceptsEnabled ? LAB_ROUTE.to : "/pilot"}>How many people would come forward.</Link> Only running a pilot settles that, so decide first what you will do about it.</li>
        </ul>
      </section>

      <section className="dh-end" aria-labelledby="dh-brief">
        <h2 id="dh-brief">Put it on one page</h2>
        <p>The Planning Brief keeps the three apart: what is known, what you assume and what is missing.</p>
        <Link className="button" to="/brief">Open the Planning Brief</Link>
      </section>
    </div>
  );
}

function Pilot({ scenario }: { scenario: Scenario }) {
  const lab = useLab(scenario);
  const { plan, world, promise } = lab;
  const order = useMemo(() => routeOrder(lab, lab.state), [lab]);
  const route = useMemo(() => routeFor(lab, lab.state, order), [lab, order]);
  const outcome = evaluate(plan, world);
  const { end } = route;
  const broken = brokenParts(outcome, promise)[0];
  const next = route.stops.find(stop => !stop.answered && stop.matters);
  const example = lab.examples.promise.length === 4;
  return (
    <div className="dh-pilot lab-page">
      <p>
        If <InlineNumber kind="assumed" label="Share who come forward, percent" suffix="%" value={world.uptake * 100} min={0} max={100} step={1} onCommit={value => editPlan(lab, { world: { uptake: value / 100 } })} /> of{" "}
        <InlineNumber kind="assumed" label="People eligible" value={world.eligible} min={0} max={1e8} step={500} onCommit={value => editPlan(lab, { world: { eligible: value } })} /> eligible people come forward, a pilot with{" "}
        <InlineNumber kind="chosen" label="Places" value={plan.places} min={0} max={1e8} step={50} onCommit={value => choosePlaces(lab, value)} /> places
        would serve <output>{count(outcome.served)}</output> of them for <output>{money(outcome.cost)}</output>.
      </p>
      <p className={broken ? "dh-verdict is-broken" : "dh-verdict"} aria-live="polite">
        {lab.problem ?? (!broken && end ? `It works as long as ${turnoutText(end)} come forward.`
          : `That does not work: ${lowerFirst(BREAK_REASONS[broken ?? "minPeople"])}. ${end ? `This plan needs ${turnoutText(end)} to come forward.` : "No level of turnout would fix it."}`)}
        {!broken && next && ` The guess to check first is ${UNKNOWN_CLAUSES[next.key]}.`}
      </p>
      <p className="dh-note">
        Type over any underlined number. Solid ones are choices, dashed ones are guesses. To work, the plan has to {promiseSentence(promise)}{example ? "; those are example terms" : ""}.{" "}
        <Link to={labConceptsEnabled ? LAB_ROUTE.to : "/pilot"}>Set your own, and see what to ask</Link>
      </p>
    </div>
  );
}
