import { useId, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { DetailDrawer } from "../../components/DetailDrawer";
import { answerCalendar, answerCommitment, answerLimits } from "../answers";
import { AnswerTrack } from "../components/AnswerTrack";
import { ChannelFigure } from "../components/ChannelFigure";
import { Examples, Moved, PlanSource } from "../components/LabFrame";
import { LabInputsEditor } from "../components/LabInputsEditor";
import { LimitsMap } from "../components/LimitsMap";
import { PlanSentence } from "../components/PlanSentence";
import { ScenarioControls } from "../components/ScenarioControls";
import { WhyThisOrder, whyAnswer } from "../components/WhyThisOrder";
import { buildCommitment, checkInMonths, checkInText } from "../commitmentDocument";
import { UNKNOWN_LABELS, UNKNOWN_OWNERS, UNKNOWN_QUESTIONS, lowerFirst } from "../format";
import { pinned } from "../labEdits";
import { keptPlans, type KeptPlan } from "../labKeep";
import { labStore } from "../labStore";
import type { AskKey, DecisionRoute, RouteStop } from "../model/route";
import { answerLog, answerRule, questionText, routeAnswer, routeFor, routeOrder, standsAlone, stopEffect, turnoutText } from "../routeWords";
import { useLabHandoff, type Lab } from "../useLab";
import { ArrivalsChoice } from "./CalendarPage";
import { CommitmentPaper, CorridorFigure } from "./CommitmentPage";
import { AnswerForm } from "./FirstQuestionPage";

const today = () => new Date().toISOString().slice(0, 10);

/** One page from plan to decision: what to ask, what each answer would change, and what to check afterwards. */
export function RoutePage({ lab }: { lab: Lab }) {
  const { state } = lab;
  const [editing, setEditing] = useState(false);
  const [controls, setControls] = useState(false);
  const order = useMemo(() => routeOrder(lab, lab.state), [lab]);
  const [tried, setTried] = useState<Partial<Record<AskKey, number>>>({});
  // A value being tried only counts while it is still inside the range and still an open question.
  const trial = useMemo(() => Object.fromEntries(Object.entries(tried).filter(([key, value]) => {
    const range = lab.ranges[key as AskKey];
    return order.includes(key as AskKey) && value >= range.low && value <= range.high && value !== lab.world[key as AskKey];
  })) as Partial<Record<AskKey, number>>, [tried, order, lab]);
  const planned = useMemo(() => routeFor(lab, lab.state, order), [lab, order]);
  const route = useMemo(() => routeFor(lab, lab.state, order, trial), [lab, order, trial]);
  const trying = Object.keys(trial).length > 0;
  const log = answerLog(lab, state);

  return (
    <section className="page page-stack lab-page is-route">
      <header className="page-heading lab-heading">
        <h1>The route to a decision</h1>
        <p className="lab-answer" aria-live="polite">{routeAnswer(lab, planned)}</p>
      </header>

      <div className="lab-route-plan">
        <div className="lab-plan-views" role="group" aria-label="Show the plan as">
          <button type="button" aria-pressed={!controls} onClick={() => setControls(false)}>A sentence</button>
          <button type="button" aria-pressed={controls} onClick={() => setControls(true)}>Scenario controls</button>
        </div>
        {controls ? <ScenarioControls lab={lab} /> : <PlanSentence lab={lab} />}
        <div className="lab-route-plan-foot">
          <p className="lab-quiet"><span className="lab-inline-key is-chosen">You choose</span> <span className="lab-inline-key is-assumed">You guess</span></p>
          <button type="button" className="text-button" aria-haspopup="dialog" onClick={() => setEditing(true)}>All inputs and ranges</button>
          <Keep lab={lab} />
        </div>
        <Examples lab={lab} terms="the terms" />
        <Moved lab={lab} />
        <DetailDrawer open={editing} eyebrow="Strategy Lab" title="The plan" onClose={() => setEditing(false)}>
          <LabInputsEditor lab={lab} />
          <PlanSource lab={lab} />
        </DetailDrawer>
      </div>

      <figure className="lab-figure lab-route-figure">
        <ChannelFigure route={route} turnout={lab.ranges.uptake} guess={lab.world.uptake} />
        <figcaption>
          <span className="lab-key is-sure">Holds, whatever you still have to find out</span>
          <span className="lab-key is-possible">Could hold, depending on what you find out</span>
          <span className="lab-key is-plan">Your best guess</span>
          <span className="lab-key is-spread">Your range</span>
          {trying && <button type="button" className="text-button" onClick={() => setTried({})}>Go back to your best guesses</button>}
          <p>Drawn as if each answer matches {trying ? "the ones you are trying" : "your best guess"}; drag one below to see what a different answer would do. The band shows limits, not a confidence interval: wider does not mean likelier.</p>
        </figcaption>
      </figure>

      <ol className="lab-stops">
        {route.stops.map((stop, index) => (
          <Stop
            key={stop.key} lab={lab} route={route} stop={stop} index={index}
            value={trial[stop.key] ?? lab.world[stop.key]} tried={stop.key in trial} onTry={value => setTried(current => ({ ...current, [stop.key]: value }))}
          />
        ))}
      </ol>

      {log.length > 0 && (
        <section className="lab-section" aria-labelledby="route-log">
          <h2 id="route-log">What you have learned</h2>
          <ul className="lab-log">{log.map(item => <li key={item.key}>{item.text}</li>)}</ul>
        </section>
      )}

      <div className="lab-rows">
        {route.stops.some(stop => !stop.answered) && <Row title="Why this order" answer={whyAnswer(lab)}><WhyThisOrder lab={lab} /></Row>}
        <ChangePlan lab={lab} />
        <OnceItStarts lab={lab} />
        <Row title="Put it in writing" answer={writingAnswer(lab)}><CommitmentPaper lab={lab} /></Row>
      </div>

      <p className="lab-route-note">
        A plan holds when it meets the terms above. That says nothing about whether the program helps people. Every range is yours, and nothing here says which answers are likely: the limits follow by arithmetic, and are not a forecast, an effect or a saving. <Link to="/lab">The six experiments this page grew out of</Link>
      </p>
    </section>
  );
}

function writingAnswer(lab: Lab): string {
  const { conditions } = buildCommitment(lab, lab.state, lab.known);
  return conditions.length > 0 ? `${conditions.length === 1 ? "One condition" : `${conditions.length} conditions`} to meet before starting.` : "What we know, what we assume, what we promise, and when we will look again.";
}

/** A tool that states its answer while closed, so opening it is a choice and not a hunt. */
function Row({ title, answer, children }: { title: string; answer: string; children: ReactNode }) {
  const [opened, setOpened] = useState(false);
  return (
    <details className="lab-row" onToggle={event => { if (event.currentTarget.open) setOpened(true); }}>
      <summary><strong>{title}</strong><span>{answer}</span></summary>
      <div>{opened && children}</div>
    </details>
  );
}

function ChangePlan({ lab }: { lab: Lab }) {
  const { axis, hold } = useMemo(() => answerLimits(lab, "uptake"), [lab]);
  return <Row title="Or change the plan" answer={hold ? `At your best guesses it holds while ${turnoutText(hold)} come forward. A different size holds elsewhere.` : "At this size it breaks at every level of turnout. Try another."}><LimitsMap lab={lab} unknown="uptake" axis={axis} compact /></Row>;
}

function OnceItStarts({ lab }: { lab: Lab }) {
  const { lines } = useMemo(() => answerCommitment(lab, lab.state), [lab]);
  const calendar = useMemo(() => answerCalendar(lab), [lab]);
  const assumes = useMemo(() => buildCommitment(lab, lab.state, lab.known).checkInsAssume, [lab]);
  const first = lines ? checkInMonths(lines.months)[0] : undefined;
  return (
    <Row title="Once it starts" answer={first ? `${checkInText(first)}.` : "The plan breaks at every level of turnout, so there is nothing to check against."}>
      <ArrivalsChoice lab={lab} />
      {lines && <CorridorFigure lines={lines} assumes={assumes} />}
      <p className="lab-lead">{calendar.sentence} <Link to="/lab/calendar">See it month by month</Link></p>
    </Row>
  );
}

function Stop({ lab, route, stop, index, value, tried, onTry }: {
  lab: Lab; route: DecisionRoute; stop: RouteStop; index: number; value: number; tried: boolean; onTry: (value: number) => void;
}) {
  const [open, setOpen] = useState<"answer" | "ask" | null>(null);
  const { requestStatus, createRequest } = useLabHandoff(lab);
  const { key, answered, matters } = stop;
  const status = requestStatus(key);
  const rule = answerRule(lab, key, stop.works);
  const firstOpen = route.stops.findIndex(item => !item.answered) === index;
  const alone = useMemo(() => (answered ? null : standsAlone(lab, key, stop.works)), [answered, lab, key, stop.works]);
  return (
    <li className={answered ? "lab-stop is-answered" : "lab-stop"}>
      <p className="lab-stop-when">{answered ? "Answered" : !matters ? "Not needed yet" : firstOpen ? "Ask first" : "Then ask"}</p>
      <h2>{UNKNOWN_QUESTIONS[key]}</h2>
      <p className="lab-quiet">{UNKNOWN_OWNERS[key]}</p>
      <AnswerTrack lab={lab} unknown={key} works={stop.works} value={value} onTry={answered ? null : onTry} />
      <p className="lab-stop-rule">{matters ? rule.text : "At your current guesses, no answer in your range would change anything."}</p>
      {matters && alone && <p className="lab-stop-alone">{alone}</p>}
      <p className="lab-stop-effect" aria-live="polite">{(tried || answered) && stopEffect(lab, route, index)}</p>
      <div className="lab-actions">
        <button type="button" className="text-button" aria-expanded={open === "answer"} onClick={() => setOpen(open === "answer" ? null : "answer")}>{open === "answer" ? "Close" : answered ? "Change the answer" : "I have an answer"}</button>
        {!answered && <button type="button" className="text-button" aria-haspopup="dialog" onClick={() => setOpen("ask")}>Write the question</button>}
        {status !== null && !answered && (status === "current"
          ? <Link className="text-button" to="/data-requests">See the data request</Link>
          : <button type="button" className="text-button" onClick={() => createRequest(key)}>Add a data request</button>)}
      </div>
      {open === "answer" && <AnswerForm lab={lab} unknown={key} onDone={() => setOpen(null)} />}
      <DetailDrawer open={open === "ask"} eyebrow={lowerFirst(UNKNOWN_LABELS[key]).replace(/^./, letter => letter.toUpperCase())} title="The question, ready to send" onClose={() => setOpen(null)}>
        <AskSheet text={questionText(lab, key)} />
      </DetailDrawer>
    </li>
  );
}

function AskSheet({ text }: { text: string }) {
  const id = useId();
  const [message, setMessage] = useState("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setMessage("Copied."); }
    catch { setMessage("Copying is blocked here. Select the text and copy it yourself."); }
  };
  return (
    <div className="lab-ask">
      <label htmlFor={id}>Read it over, then send it yourself. Nothing is sent from here.</label>
      <textarea id={id} readOnly rows={18} value={text} />
      <div className="lab-actions"><button type="button" className="button" onClick={() => void copy()}>Copy the question</button><span role="status">{message}</span></div>
    </div>
  );
}

/** Off until asked for, and it never opens a kept plan by itself. */
function Keep({ lab }: { lab: Lab }) {
  const [kept, setKept] = useState<KeptPlan | null>(() => keptPlans.read());
  const [message, setMessage] = useState("");
  const keep = () => {
    const done = keptPlans.keep(pinned(lab), today());
    setKept(keptPlans.read());
    setMessage(done ? "Kept on this device." : "This browser would not store it.");
  };
  return (
    <div className="lab-keep">
      {kept && <>
        <span>A plan was kept on this device on {kept.on}.</span>
        <button type="button" className="text-button" onClick={() => { labStore.reset(); labStore.set(kept.state); setMessage("Opened the plan you kept."); }}>Open it</button>
      </>}
      <button type="button" className="text-button" onClick={keep}>{kept ? "Replace it with this one" : "Keep this plan on this device"}</button>
      {kept && <button type="button" className="text-button" onClick={() => { keptPlans.forget(); setKept(null); setMessage("Forgotten."); }}>Forget it</button>}
      <span role="status" className="lab-quiet">{message}</span>
    </div>
  );
}
