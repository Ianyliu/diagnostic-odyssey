import { useMemo } from "react";
import { Link } from "react-router-dom";
import type { Scenario } from "@diagnostic-odyssey/contracts";
import { useArtifact } from "../../data/ArtifactContext";
import { LAB_ROUTE, labConceptsEnabled } from "../../data/labConcepts";
import { InlineNumber } from "../../lab/components/PlanSentence";
import { BREAK_REASONS, UNKNOWN_CLAUSES, count, lowerFirst, money, promiseSentence } from "../../lab/format";
import { choosePlaces, editPlan } from "../../lab/labEdits";
import { brokenParts, evaluate } from "../../lab/model/plan";
import { breakingAnswer, routeFor, routeOrder, turnoutText } from "../../lab/routeWords";
import { useLab } from "../../lab/useLab";
import "../../lab/lab.css";
import { AUDIENCE, KnownLines, MissingLines } from "./shared";

const heading = "A Long COVID pilot, in one sentence";

/**
 * New, after the editable paragraph in Working Plan and Folio. No picture and no cards: a pilot is one
 * sentence whose numbers can be typed over. What is known is written solid, what is assumed dashed, and
 * what is missing dotted.
 */
export function SentenceHome() {
  const { scenario } = useArtifact();
  return (
    <div className="dh dh-sentence dh-inner">
      <header>
        <h1>{heading}</h1>
        <p>{AUDIENCE}</p>
      </header>
      {scenario && <PilotSentence scenario={scenario} />}
      <KnownLines />
      <MissingLines />
      <OnePage />
    </div>
  );
}

/** Hybrid, suggested by an independent reviewer: the same sentence, on the midnight stage of 23 November. */
export function NightHome() {
  const { scenario } = useArtifact();
  return (
    <div className="dh dh-night">
      <section className="dh-hero ink" aria-labelledby="overview-title">
        <div className="dh-inner dh-sentence">
          <header>
            <h1 id="overview-title">{heading}</h1>
            <p>{AUDIENCE}</p>
          </header>
          {scenario && <PilotSentence scenario={scenario} />}
        </div>
      </section>
      <div className="dh-inner dh-sentence">
        <KnownLines />
        <MissingLines />
        <OnePage />
      </div>
    </div>
  );
}

function OnePage() {
  return (
    <section className="dh-end" aria-labelledby="dh-brief">
      <h2 id="dh-brief">Put it on one page</h2>
      <p>The Planning Brief keeps the three apart: what is known, what you assume and what is missing.</p>
      <Link className="button" to="/brief">Open the Planning Brief</Link>
    </section>
  );
}

function PilotSentence({ scenario }: { scenario: Scenario }) {
  const lab = useLab(scenario);
  const { plan, world, promise } = lab;
  const order = useMemo(() => routeOrder(lab, lab.state), [lab]);
  const route = useMemo(() => routeFor(lab, lab.state, order), [lab, order]);
  const outcome = evaluate(plan, world);
  const { end } = route;
  const broken = brokenParts(outcome, promise)[0];
  const next = route.stops.find(stop => !stop.answered && stop.matters);
  const breaking = next ? breakingAnswer(lab, next.key, next.works) : null;
  const example = lab.examples.promise.length + lab.examples.ranges.length > 0;
  return (
    <div className="dh-pilot lab-page">
      <p>
        If <InlineNumber kind="assumed" label="Share who come forward, percent" suffix="%" value={world.uptake * 100} min={0} max={100} step={1} onCommit={value => editPlan(lab, { world: { uptake: value / 100 } })} /> of{" "}
        <InlineNumber kind="assumed" label="People eligible" value={world.eligible} min={0} max={1e8} step={500} onCommit={value => editPlan(lab, { world: { eligible: value } })} /> eligible people come forward,{" "}
        <InlineNumber kind="chosen" label="Places" value={plan.places} min={0} max={1e8} step={50} onCommit={value => choosePlaces(lab, value)} /> care-navigation places
        would serve <output>{count(outcome.served)}</output> of them for <output>{money(outcome.cost)}</output>.
      </p>
      <p className={broken ? "dh-verdict is-broken" : "dh-verdict"} aria-live="polite">
        {lab.problem ?? (!broken && end ? `If your other guesses are right, this plan holds while ${turnoutText(end)} come forward.`
          : `This plan breaks: ${lowerFirst(BREAK_REASONS[broken ?? "minPeople"])}. ${end ? `It needs ${turnoutText(end)} to come forward.` : "No level of turnout would fix it."}`)}
        {!broken && next && ` Find out ${UNKNOWN_CLAUSES[next.key]} first${breaking ? `: ${breaking} would break it` : ""}.`}
      </p>
      <Link className="button" to={labConceptsEnabled ? LAB_ROUTE.to : "/pilot"}>See what to ask, and why</Link>
      <p className="dh-note">
        Type over any underlined number. It “holds” if it can {promiseSentence(promise)}. That says nothing about whether it helps people.{example && " All of these start as examples."}
      </p>
    </div>
  );
}
