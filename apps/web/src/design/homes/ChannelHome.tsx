import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { Scenario } from "@diagnostic-odyssey/contracts";
import { useArtifact } from "../../data/ArtifactContext";
import { LAB_ROUTE, labConceptsEnabled } from "../../data/labConcepts";
import { AnswerTrack } from "../../lab/components/AnswerTrack";
import { ChannelFigure } from "../../lab/components/ChannelFigure";
import { UNKNOWN_QUESTIONS, count, money, percent, promiseSentence } from "../../lab/format";
import { evaluate } from "../../lab/model/plan";
import type { AskKey } from "../../lab/model/route";
import { routeFor, routeOrder, turnoutText } from "../../lab/routeWords";
import { useLab } from "../../lab/useLab";
import "../../lab/lab.css";
import { BriefFinale, HeadlineFigures, useReviewed } from "./shared";

/**
 * Hybrid. From the Strategic Atlas: the midnight stage, the centred headline and a route that runs to a
 * decision. From Cupertino Clarity: the first screen is the working product. From today's design: known,
 * assumed and unknown never look alike. The route itself is new: it is drawn from the plan's numbers.
 */
export function ChannelHome() {
  const { scenario } = useArtifact();
  const { measureCount, localCount } = useReviewed();
  return (
    <div className="dh dh-channel">
      <section className="dh-hero ink" aria-labelledby="overview-title">
        <div className="dh-inner">
          <h1 id="overview-title">Know what to ask <em>before you spend.</em></h1>
          <p className="dh-sub">Every pilot rests on guesses. See which one to check first, and how far your plan can bend before it breaks.</p>
          <div className="dh-actions">
            <Link className="button" to={labConceptsEnabled ? LAB_ROUTE.to : "/pilot"}>Try it with your plan</Link>
            <Link className="dh-ghost" to="/burden">See the evidence</Link>
          </div>
          {scenario && <LiveChannel scenario={scenario} />}
        </div>
      </section>

      <section className="dh-inner dh-section" aria-labelledby="dh-known">
        <h2 id="dh-known">Start from what is known</h2>
        <HeadlineFigures />
      </section>

      <section className="dh-inner dh-section" aria-labelledby="dh-how">
        <h2 id="dh-how">Four steps, kept apart</h2>
        <ol className="dh-steps">
          <li className="is-known"><Link to="/burden">Burden</Link><span>{measureCount} reviewed national measures, each with its interval.</span></li>
          <li className="is-known"><Link to="/local-context">Local context</Link><span>{localCount} statewide indicators for West Virginia. Conditions, not cases.</span></li>
          <li className="is-assumed"><Link to="/pilot">Strategy Lab</Link><span>Your own numbers, and what they add up to.</span></li>
          <li className="is-unknown"><Link to="/data-requests">Data requests</Link><span>What is still missing, and who to ask.</span></li>
        </ol>
      </section>

      <BriefFinale title="Walk into the room with a brief you can defend.">What is known, what you assume and what is still missing, on paper and clearly marked.</BriefFinale>
    </div>
  );
}

function LiveChannel({ scenario }: { scenario: Scenario }) {
  const lab = useLab(scenario);
  const [tried, setTried] = useState<Partial<Record<AskKey, number>>>({});
  const order = useMemo(() => routeOrder(lab, lab.state), [lab]);
  const route = useMemo(() => routeFor(lab, lab.state, order, tried), [lab, order, tried]);
  if (lab.problem) return null;
  const { plan, world, promise } = lab;
  const { end } = route;
  const fits = end !== null && world.uptake >= end.low && world.uptake <= end.high;
  const example = lab.examples.promise.length === 4;
  return (
    <figure className="dh-live">
      <figcaption>
        <p aria-live="polite">
          {end ? <>This plan works if <strong>{turnoutText(end)}</strong> come forward. {fits ? `The best guess, ${percent(world.uptake)}, fits.` : <b>The best guess, {percent(world.uptake)}, no longer fits.</b>}</> : <b>With these answers, no level of turnout works.</b>}
        </p>
        <small>{example ? "Example" : "Your"} plan: {count(plan.places)} places for {count(plan.months)} months, {money(evaluate(plan, world).cost)}. It works if it can {promiseSentence(promise)}.</small>
      </figcaption>
      <div className="lab-page"><ChannelFigure route={route} turnout={lab.ranges.uptake} guess={world.uptake} height={270} /></div>
      <ol className="lab-page dh-live-stops">
        {route.stops.map(stop => (
          <li key={stop.key}>
            <span>{UNKNOWN_QUESTIONS[stop.key]}</span>
            <AnswerTrack lab={lab} unknown={stop.key} works={stop.works} value={tried[stop.key] ?? world[stop.key]} onTry={stop.answered ? null : value => setTried(current => ({ ...current, [stop.key]: value }))} />
          </li>
        ))}
      </ol>
    </figure>
  );
}
