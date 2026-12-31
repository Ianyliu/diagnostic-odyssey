import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { answerFirstQuestion, outOfHundred, rangeText } from "../answers";
import { Hatch, scale, ticks, useWidth } from "../components/figure";
import { LabPage } from "../components/LabFrame";
import { NumberField, unknownUnits } from "../components/LabInputsEditor";
import { BASIS_LABELS, UNKNOWN_LABELS, UNKNOWN_OWNERS, UNKNOWN_QUESTIONS, count, joinWords, lowerFirst, money, unknownValue } from "../format";
import { labInputs, labStore, scenarioKey, type Answer } from "../labStore";
import { measureDoubt, pickSegments, type ChoiceRule, type LabOption } from "../model/firstQuestion";
import { UNKNOWN_KEYS, type UnknownKey } from "../model/plan";
import { useLabHandoff, type Lab } from "../useLab";

const LETTERS = ["A", "B", "C", "D", "E"];
const SIZE_LABELS = ["Best one to ask", "Best two", "Best three", "All four"];

export function FirstQuestionPage({ lab }: { lab: Lab }) {
  const { state, options, plan } = lab;
  const { sentence, doubt } = useMemo(() => answerFirstQuestion(lab, lab.state), [lab]);
  const comparing = state.rule !== null;
  const leading = doubt.leading === null ? null : options.find(option => option.id === doubt.leading)?.name ?? null;
  // Stop at the first set that settles everything; asking more would change nothing.
  const settledAt = doubt.best.findIndex(set => set.wrong === 0);
  const sets = doubt.best.slice(0, settledAt + 1);

  return (
    <LabPage
      id="first-question" lab={lab} answer={sentence}
      limits={<>
        <p>The lab tries {count(doubt.tested)} combinations, evenly spread across your ranges, and checks each one against the promise. A choice made today is wrong wherever the combination would have called for another.</p>
        <p>These counts compare questions with each other. They are not chances: nothing here says which combinations are likely, a near miss counts as much as a disaster, and wider ranges count for more. So the order is only as good as your ranges.</p>
      </>}
    >
      <section className="lab-section" aria-labelledby="fq-doubt">
        <h2 id="fq-doubt">How far each answer gets you</h2>
        <p className="lab-lead">
          {comparing
            ? leading === null ? <>“None of them works” comes out more often than any single option. So today’s choice would be <strong>none of them</strong>.</> : <>The option picked more often than any other is <strong>{leading}</strong>. So that would be today’s choice.</>
            : leading === null ? <>The promise is broken in more combinations than it is kept. So today’s choice would be <strong>not to go ahead</strong>.</> : <>The promise is kept in more combinations than it is broken. So today’s choice would be <strong>to go ahead</strong>.</>}
          {" "}The bars show how many of every 100 combinations would make that the wrong choice.
        </p>
        <ol className="lab-stairs">
          <Stair label="Knowing nothing more" wrong={doubt.wrongNow} tested={doubt.tested} />
          {doubt.wrongNow > 0 && sets.map(set => (
            <Stair key={set.keys.length} label={`${SIZE_LABELS[set.keys.length - 1]}: ${set.keys.length === 4 ? "then it is settled" : joinWords(set.keys.map(key => lowerFirst(UNKNOWN_LABELS[key])))}`} wrong={set.wrong} tested={doubt.tested} />
          ))}
        </ol>
      </section>

      <section className="lab-section" aria-labelledby="fq-questions">
        <h2 id="fq-questions">The questions</h2>
        <ul className="lab-asks">
          {[...UNKNOWN_KEYS].sort((a, b) => doubt.alone[a] - doubt.alone[b]).map(key => (
            <Ask key={key} lab={lab} unknown={key} idle={doubt.wrongNow > 0 && doubt.idle.includes(key)} />
          ))}
        </ul>
        {state.answers.length > 0 && (
          <div className="lab-changes">
            <h3>What the answers changed</h3>
            <ul>{state.answers.map(answer => (
              <li key={`${answer.key}${answer.on}${answer.after.low}`}>
                <strong>{UNKNOWN_LABELS[answer.key]}</strong> went from {rangeText(answer.key, answer.before, plan.costPerPerson)} to {rangeText(answer.key, answer.after, plan.costPerPerson)}, based on {BASIS_LABELS[answer.basis]} ({answer.on}).{" "}
                {answer.choiceBefore === answer.choiceAfter
                  ? <>Today’s choice is still to {answer.choiceAfter}, wrong in {outOfHundred(answer.wrongAfter, 1)} of 100 combinations instead of {outOfHundred(answer.wrongBefore, 1)}.</>
                  : <>Today’s choice went from “{answer.choiceBefore}” to “{answer.choiceAfter}”, wrong in {outOfHundred(answer.wrongAfter, 1)} of 100 combinations.</>}
                {answer.wrongAfter > answer.wrongBefore && " The doubt went up because the answer ruled out combinations where the choice was easy."}
              </li>
            ))}</ul>
          </div>
        )}
      </section>

      <Compare lab={lab} />
    </LabPage>
  );
}

function Stair({ label, wrong, tested }: { label: string; wrong: number; tested: number }) {
  const [ref, width] = useWidth(400);
  return (
    <li>
      <span className="lab-stair-label">{label}</span>
      <span className="lab-stair-value">{wrong === 0 ? "Settled" : <><strong>{outOfHundred(wrong, tested)}</strong> of 100</>}</span>
      <div ref={ref} className="lab-stair-bar">
        <svg width={width} height={14} aria-hidden="true">
          <rect className="lab-stair-track" x={0} y={6} width={width} height={2} />
          {wrong > 0 && <rect className="lab-stair-fill" x={0} y={1} width={Math.max(3, (width * wrong) / tested)} height={12} rx={2} />}
        </svg>
      </div>
    </li>
  );
}

function Ask({ lab, unknown, idle }: { lab: Lab; unknown: UnknownKey; idle: boolean }) {
  const { requestStatus, createRequest } = useLabHandoff(lab);
  const [answering, setAnswering] = useState(false);
  const status = requestStatus(unknown);
  const answered = [...lab.state.answers].reverse().find(answer => answer.key === unknown);
  return (
    <li>
      <h3>{UNKNOWN_QUESTIONS[unknown]}</h3>
      <p>
        <span className="lab-assumed">{rangeText(unknown, lab.ranges[unknown], lab.plan.costPerPerson)}</span>, {lab.examples.ranges.includes(unknown) ? "an example range" : answered ? `from ${BASIS_LABELS[answered.basis]}` : "your guess"}.{" "}
        {idle ? "Leave this one: once the others are known, it changes nothing." : `Ask: ${lowerFirst(UNKNOWN_OWNERS[unknown])}.`}
      </p>
      <div className="lab-actions">
        <button type="button" className="text-button" aria-expanded={answering} onClick={() => setAnswering(open => !open)}>{answering ? "Close" : "I have an answer"}</button>
        {status !== null && (status === "current"
          ? <Link className="text-button" to="/data-requests">See the data request</Link>
          : <button type="button" className="text-button" onClick={() => createRequest(unknown)}>Create a data request</button>)}
        <span role="status" className="lab-quiet">
          {status === "current" ? `The request is in the Planning Brief${lab.differs ? " and quotes the applied scenario, not this plan" : ""}.` : ""}
        </span>
      </div>
      {answering && <AnswerForm lab={lab} unknown={unknown} onDone={() => setAnswering(false)} />}
    </li>
  );
}

/** Turns what someone found out into a narrower range, and keeps a record of what it changed. */
function AnswerForm({ lab, unknown, onDone }: { lab: Lab; unknown: UnknownKey; onDone: () => void }) {
  const { scale: factor, unit, max } = unknownUnits(unknown, lab.plan);
  const range = lab.ranges[unknown];
  const [low, setLow] = useState(range.low * factor);
  const [best, setBest] = useState(lab.world[unknown] * factor);
  const [high, setHigh] = useState(range.high * factor);
  const [basis, setBasis] = useState<Answer["basis"]>("records");
  const problem = low > best || best > high ? "The best value has to lie between the lowest and the highest." : null;

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (problem) return;
    const { state, scenario } = lab;
    const after = { low: low / factor, high: high / factor };
    const { places, fixedCost, costPerPerson, months, grows } = lab.plan;
    const edit = { plan: { places, fixedCost, costPerPerson, months, grows }, world: { ...lab.world, [unknown]: best / factor }, base: state.edit?.base ?? scenarioKey(scenario) };
    const ranges = { ...state.ranges, [unknown]: after };
    const next = labInputs({ ...state, edit, ranges }, scenario);
    const doubtFor = (inputs: Pick<Lab, "options" | "world" | "ranges" | "promise">) => measureDoubt(inputs.options, inputs.world, inputs.ranges, inputs.promise, state.rule);
    const then = doubtFor(lab), now = doubtFor(next);
    const choice = (leading: string | null) => leading === null ? "not go ahead" : state.rule === null ? "go ahead" : `choose ${lab.options.find(option => option.id === leading)?.name ?? "an option"}`;
    const answer: Answer = {
      key: unknown, basis, on: new Date().toISOString().slice(0, 10), before: range, after,
      choiceBefore: choice(then.leading), choiceAfter: choice(now.leading),
      // Shares, so an answer that removes an unknown altogether still compares fairly.
      wrongBefore: then.wrongNow / then.tested, wrongAfter: now.wrongNow / now.tested
    };
    labStore.set({ edit, ranges, answers: [...state.answers.filter(item => item.key !== unknown), answer] });
    onDone();
  };

  return (
    <form className="lab-answer-form" onSubmit={save}>
      <NumberField label="Lowest" unit={unit} value={low} min={0} max={max} onCommit={value => setLow(value ?? 0)} />
      <NumberField label="Best" unit={unit} value={best} min={0} max={max} onCommit={value => setBest(value ?? 0)} />
      <NumberField label="Highest" unit={unit} value={high} min={0} max={max} onCommit={value => setHigh(value ?? 0)} />
      <label className="lab-select">
        <span>Where it comes from</span>
        <select value={basis} onChange={event => setBasis(event.target.value as Answer["basis"])}>
          {(["records", "similar", "estimate"] as const).map(item => <option key={item} value={item}>{BASIS_LABELS[item].replace(/^(?:a|an) /, "").replace(/^./, letter => letter.toUpperCase())}</option>)}
        </select>
      </label>
      <button type="submit" className="button" disabled={problem !== null}>Use this answer</button>
      <p className="lab-quiet" role="status">{problem ?? "It stays an assumption: no one has reviewed it."}</p>
    </form>
  );
}

const RULES: readonly [ChoiceRule, string][] = [["cheapest", "the cheapest"], ["most-people", "the one serving most people"]];

/** Optional. Nothing is compared, and no option is named, until the analyst says how to choose. */
function Compare({ lab }: { lab: Lab }) {
  const { state, options } = lab;
  const letterOf = (id: string | null) => (id === null ? null : LETTERS[options.findIndex(option => option.id === id)] ?? null);
  const nameOf = (id: string | null) => (id === null ? "no option" : options.find(option => option.id === id)?.name ?? "");
  return (
    <section className="lab-section" aria-labelledby="fq-options">
      <h2 id="fq-options">Comparing options?</h2>
      <fieldset className="lab-choice">
        <legend>Of the options that keep the promise, pick</legend>
        {RULES.map(([value, label]) => (
          <label key={value}><input type="radio" name="lab-rule" checked={state.rule === value} onChange={() => labStore.set({ rule: value })} /><span>{label}</span></label>
        ))}
        {state.rule !== null && <button type="button" className="text-button" onClick={() => labStore.set({ rule: null })}>Stop comparing</button>}
      </fieldset>
      {state.rule === null ? (
        <p className="lab-note">Choose how to pick, and the question changes from whether to go ahead to which option to choose.</p>
      ) : (
        <>
          <OptionsTable options={options} />
          <p className="lab-lead">Each bar is your range for one unknown. The letter is what your rule picks there, with the others at your best guess. The line marks your best guess.</p>
          <div className="lab-flips">
            {UNKNOWN_KEYS.map(key => <FlipTrack key={key} lab={lab} unknown={key} letterOf={letterOf} nameOf={nameOf} />)}
          </div>
        </>
      )}
    </section>
  );
}

function FlipTrack({ lab, unknown, letterOf, nameOf }: {
  lab: Lab; unknown: UnknownKey; letterOf: (id: string | null) => string | null; nameOf: (id: string | null) => string;
}) {
  const id = useId();
  const [ref, width] = useWidth();
  const { options, world, ranges, promise, state } = lab;
  const range = ranges[unknown];
  const segments = useMemo(() => pickSegments(options, world, ranges, promise, state.rule, unknown), [options, world, ranges, promise, state.rule, unknown]);
  const x = scale(range, 2, width - 2);
  const show = (value: number) => unknownValue(unknown, value);
  const marks = width < 520 ? [range.low, range.high] : [range.low, ...ticks(range, 5).filter(value => x.at(value) > 60 && x.at(value) < width - 60), range.high];
  return (
    <div className="lab-flip">
      <h3>{UNKNOWN_LABELS[unknown]}</h3>
      <div ref={ref}>
        <svg width={width} height={66} role="img" aria-label={`${UNKNOWN_LABELS[unknown]}. ${segments.map(segment => `${show(segment.from)} to ${show(segment.to)}: ${nameOf(segment.pick)}`).join("; ")}.`}>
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
          {marks.map((value, index) => (
            <text key={`${value}${index}`} className="lab-tick" x={x.at(value)} y={60} textAnchor={index === 0 ? "start" : index === marks.length - 1 ? "end" : "middle"}>{show(value)}</text>
          ))}
        </svg>
      </div>
    </div>
  );
}

function OptionsTable({ options }: { options: readonly LabOption[] }): ReactNode {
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
      <p className="lab-note">The alternatives are examples: the presets in Strategy Lab, and “Two focused clinics”, which is that preset twice. They run as long as your plan and open the same way. Edit them to match real options.</p>
    </>
  );
}
