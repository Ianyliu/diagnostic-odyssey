import { useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { answerFirstQuestion, outOfHundred } from "../answers";
import { Hatch, scale, ticks, useWidth } from "../components/figure";
import { LabPage } from "../components/LabFrame";
import { NumberField } from "../components/LabInputsEditor";
import { UNKNOWN_LABELS, UNKNOWN_OWNERS, UNKNOWN_QUESTIONS, count, money, unknownValue } from "../format";
import { labStore } from "../labStore";
import { pickSegments, type LabOption, type QuestionOrder } from "../model/firstQuestion";
import type { UnknownKey } from "../model/plan";
import { useLabHandoff, type Lab } from "../useLab";

const LETTERS = ["A", "B", "C", "D", "E"];

export function FirstQuestionPage({ lab }: { lab: Lab }) {
  const { state, options } = lab;
  const { sentence, order } = useMemo(() => answerFirstQuestion(lab, lab.state), [lab]);
  const letterOf = (id: string | null) => (id === null ? null : LETTERS[options.findIndex(option => option.id === id)] ?? null);
  const nameOf = (id: string | null) => (id === null ? "no option" : options.find(option => option.id === id)?.name ?? "");
  const usefulSteps = order.steps.filter((step, index) => step.wrong < (index === 0 ? order.wrongNow : order.steps[index - 1]!.wrong));

  return (
    <LabPage
      id="first-question" lab={lab} answer={sentence}
      limits={<>
        <p>The lab tries {count(order.tested)} combinations, evenly spread across your ranges, and applies your rule to each. A choice is wrong where the rule would have picked something else.</p>
        <p>Every combination counts the same because there is no evidence on which are likely. So the counts compare questions with each other; they are not chances. Your rule picks the option. The lab does not recommend one.</p>
      </>}
    >
      <section className="lab-section" aria-labelledby="fq-doubt">
        <h2 id="fq-doubt">How each answer settles the choice</h2>
        <p className="lab-lead">
          {order.leading === null
            ? <>In most combinations tested, <strong>no option</strong> keeps the promise. Turning them all down today would be wrong</>
            : <>Your rule picks <strong>{nameOf(order.leading)}</strong> most often. Choosing it today would be wrong</>} in {outOfHundred(order.wrongNow, order.tested)} of every 100 combinations.
        </p>
        <ol className="lab-stairs">
          <Stair label="With no answers" wrong={order.wrongNow} tested={order.tested} />
          {usefulSteps.map((step, index) => (
            <Stair key={step.key} label={`${index === 0 ? "Ask first" : "Then ask"}: ${UNKNOWN_QUESTIONS[step.key].replace(/^./, letter => letter.toLowerCase())}`} wrong={step.wrong} tested={order.tested}>
              <Ask lab={lab} unknown={step.key} />
            </Stair>
          ))}
        </ol>
        {usefulSteps.length < order.steps.length && (
          <p className="lab-note">
            {order.steps.filter(step => !usefulSteps.includes(step)).map(step => UNKNOWN_LABELS[step.key]).join(" and ")}: knowing this would not change the choice. Don’t spend time on it for this decision.
          </p>
        )}
      </section>

      <section className="lab-section" aria-labelledby="fq-flips">
        <h2 id="fq-flips">Where the choice flips</h2>
        <p className="lab-lead">Each bar is your range for one unknown. The letter is what your rule picks there, with the others at your best guess.</p>
        <div className="lab-flips">
          {order.steps.map(step => <FlipTrack key={step.key} lab={lab} unknown={step.key} order={order} letterOf={letterOf} nameOf={nameOf} />)}
        </div>
      </section>

      <section className="lab-section" aria-labelledby="fq-options">
        <h2 id="fq-options">The options and your rule</h2>
        <fieldset className="lab-choice">
          <legend>Of the options that keep the promise, pick</legend>
          <label><input type="radio" name="lab-rule" checked={state.rule === "cheapest"} onChange={() => labStore.set({ rule: "cheapest" })} /><span>the cheapest</span></label>
          <label><input type="radio" name="lab-rule" checked={state.rule === "most-people"} onChange={() => labStore.set({ rule: "most-people" })} /><span>the one serving most people</span></label>
        </fieldset>
        <OptionsTable options={options} />
      </section>
    </LabPage>
  );
}

function Stair({ label, wrong, tested, children }: { label: string; wrong: number; tested: number; children?: React.ReactNode }) {
  const [ref, width] = useWidth(400);
  const share = tested === 0 ? 0 : wrong / tested;
  return (
    <li>
      <span className="lab-stair-label">{label}</span>
      <span className="lab-stair-value">{wrong === 0 ? "Settled" : <><strong>{outOfHundred(wrong, tested)}</strong> in 100 wrong</>}</span>
      <div ref={ref} className="lab-stair-bar">
        <svg width={width} height={14} aria-hidden="true">
          <rect className="lab-stair-track" x={0} y={6} width={width} height={2} />
          {wrong > 0 && <rect className="lab-stair-fill" x={0} y={1} width={Math.max(3, width * share)} height={12} rx={2} />}
        </svg>
      </div>
      {children}
    </li>
  );
}

function Ask({ lab, unknown }: { lab: Lab; unknown: UnknownKey }) {
  const { requestStatus, createRequest } = useLabHandoff(lab);
  const status = requestStatus(unknown);
  const [created, setCreated] = useState(false);
  return (
    <div className="lab-ask">
      <span>Ask: {UNKNOWN_OWNERS[unknown].replace(/^./, letter => letter.toLowerCase())}</span>
      {status === null ? null : status === "current"
        ? <Link className="text-button" to="/data-requests">See the data request</Link>
        : <button type="button" className="text-button" onClick={() => { createRequest(unknown); setCreated(true); }}>Create a data request</button>}
      <span className="sr-only" role="status">{created ? "Data request created and included in the Planning Brief." : ""}</span>
    </div>
  );
}

function FlipTrack({ lab, unknown, order, letterOf, nameOf }: {
  lab: Lab; unknown: UnknownKey; order: QuestionOrder; letterOf: (id: string | null) => string | null; nameOf: (id: string | null) => string;
}) {
  const id = useId();
  const [ref, width] = useWidth();
  const { options, world, ranges, promise, state } = lab;
  const range = ranges[unknown];
  const segments = useMemo(() => pickSegments(options, world, ranges, promise, state.rule, unknown), [options, world, ranges, promise, state.rule, unknown]);
  const x = scale(range, 2, width - 2);
  const show = (value: number) => unknownValue(unknown, value);
  const description = segments.map(segment => `${show(segment.from)} to ${show(segment.to)}: ${nameOf(segment.pick)}`).join("; ");
  return (
    <div className="lab-flip">
      <h3>{UNKNOWN_LABELS[unknown]}</h3>
      <div ref={ref}>
        {segments.length === 1 && order.alone[unknown] < order.wrongNow && <p className="lab-flip-note">Never flips the choice by itself. It matters once the other guesses are off too.</p>}
        <svg width={width} height={66} role="img" aria-label={`${UNKNOWN_LABELS[unknown]}. ${description}.`}>
          <defs><Hatch id={`${id}n`} className="lab-hatch-none" /></defs>
          {segments.map(segment => {
            const letter = letterOf(segment.pick);
            const from = x.at(segment.from), to = x.at(segment.to);
            return (
              <g key={segment.from}>
                <rect className={`lab-pick is-${letter ?? "none"}`} x={from} y={10} width={Math.max(1, to - from)} height={30} fill={letter ? undefined : `url(#${id}n)`} />
                {to - from > 16 && <text className={`lab-pick-letter is-${letter ?? "none"}`} x={(from + to) / 2} y={30} textAnchor="middle">{letter ?? (to - from > 70 ? "none works" : "–")}</text>}
              </g>
            );
          })}
          <line className="lab-guess-line" x1={x.at(world[unknown])} x2={x.at(world[unknown])} y1={4} y2={46} />
          {(width < 520 ? [range.low, range.high] : [range.low, ...ticks(range, 5).filter(value => x.at(value) > 60 && x.at(value) < width - 60), range.high]).map((value, index, all) => (
            <text key={value} className="lab-tick" x={x.at(value)} y={60} textAnchor={index === 0 ? "start" : index === all.length - 1 ? "end" : "middle"}>{show(value)}</text>
          ))}
        </svg>
      </div>
    </div>
  );
}

function OptionsTable({ options }: { options: readonly LabOption[] }) {
  const update = (id: string, patch: Partial<LabOption>) =>
    labStore.set({ alternatives: labStore.get().alternatives.map(option => (option.id === id ? { ...option, ...patch } : option)) });
  return (
    <>
      <table className="lab-table is-options">
        <thead><tr><th scope="col">Option</th><th scope="col">Places</th><th scope="col">Running cost</th><th scope="col">Per person</th></tr></thead>
        <tbody>
          {options.map((option, index) => (
            <tr key={option.id}>
              <th scope="row"><span className={`lab-letter is-${LETTERS[index]}`}>{LETTERS[index]}</span>{option.name}</th>
              {option.id === "yours" ? (
                <><td data-label="Places">{count(option.places)}</td><td data-label="Running cost">{money(option.fixedCost)}</td><td data-label="Per person">{money(option.costPerPerson)}</td></>
              ) : (
                <>
                  <td data-label="Places"><NumberField hideLabel label={`${option.name}: places`} value={option.places} min={0} max={1e8} onCommit={value => update(option.id, { places: value ?? 0 })} /></td>
                  <td data-label="Running cost"><NumberField hideLabel label={`${option.name}: running cost`} unit="$" value={option.fixedCost} min={0} max={1e12} onCommit={value => update(option.id, { fixedCost: value ?? 0 })} /></td>
                  <td data-label="Per person"><NumberField hideLabel label={`${option.name}: cost per person`} unit="$" value={option.costPerPerson} min={0} max={1e9} onCommit={value => update(option.id, { costPerPerson: value ?? 0 })} /></td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="lab-note">The alternatives are the illustrative presets in Strategy Lab. “Two focused clinics” is that preset twice. Edit them to match real options.</p>
    </>
  );
}
