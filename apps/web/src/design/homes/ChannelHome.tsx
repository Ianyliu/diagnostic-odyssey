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
import { AUDIENCE, BriefFinale, HeadlineFigures, MissingLines } from "./shared";

/**
 * Hybrid. From the Strategic Atlas: the midnight stage, the centred headline and a route that runs to a
 * decision. From Cupertino Clarity: the first screen is the working product. From today's design: known,
 * assumed and unknown never look alike. The route itself is new: it is drawn from the plan's numbers.
 */
export function ChannelHome() {
  const { scenario } = useArtifact();
  return (
    <div className="dh dh-channel">
      <section className="dh-hero ink" aria-labelledby="overview-title">
        <div className="dh-inner">
          <h1 id="overview-title">Know what to ask <em>before you spend.</em></h1>
          <p className="dh-sub">{AUDIENCE} See which guess to check first, and how far your plan can bend before it breaks.</p>
          <div className="dh-actions">
            <Link className="button" to={labConceptsEnabled ? LAB_ROUTE.to : "/pilot"}>Try it with your plan</Link>
            <Link className="dh-ghost" to="/burden">See the evidence</Link>
          </div>
          {scenario && <LiveChannel scenario={scenario} />}
        </div>
      </section>

      <section className="dh-inner dh-section" aria-labelledby="dh-figures">
        <h2 id="dh-figures">Start from what is known</h2>
        <HeadlineFigures />
      </section>

      <div className="dh-inner dh-section dh-sentence"><MissingLines /></div>

      <BriefFinale title="Walk into the room with a brief you can defend.">What is known, what you assume and what is still missing, on paper and clearly marked.</BriefFinale>
    </div>
  );
}

/** Strategy Lab's own figure, live. Also the third chapter of the platform homepages. */
export function LiveChannel({ scenario }: { scenario: Scenario }) {
  const lab = useLab(scenario);
  const [tried, setTried] = useState<Partial<Record<AskKey, number>>>({});
  const order = useMemo(() => routeOrder(lab, lab.state), [lab]);
  const route = useMemo(() => routeFor(lab, lab.state, order, tried), [lab, order, tried]);
  if (lab.problem) return null;
  const { plan, world, promise } = lab;
  const { end } = route;
  const fits = end !== null && world.uptake >= end.low && world.uptake <= end.high;
  const example = lab.examples.promise.length + lab.examples.ranges.length > 0;
  return (
    <figure className="dh-live">
      <figcaption>
        <p aria-live="polite">
          {end ? <>With these answers, the plan holds while <strong>{turnoutText(end)}</strong> come forward. {fits ? `The best guess, ${percent(world.uptake)}, fits.` : <b>The best guess, {percent(world.uptake)}, no longer fits.</b>}</> : <b>With these answers, the plan breaks at every level of turnout.</b>}
        </p>
        <small>{example ? "An example, with example ranges" : "Your plan"}: {count(plan.places)} places for {count(plan.months)} months, {money(evaluate(plan, world).cost)}. To hold, it has to {promiseSentence(promise)}.</small>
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
      <p className="dh-live-note">Solid: holds whatever you find out. Hatched: could hold, depending on it. These are limits, not confidence intervals. A plan holds when it meets its terms; that says nothing about whether it helps people. Drag an answer to see the limits move.</p>
    </figure>
  );
}
