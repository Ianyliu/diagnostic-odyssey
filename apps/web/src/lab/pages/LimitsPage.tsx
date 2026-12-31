import { useMemo, useState } from "react";
import { answerLimits, rangeProblem, rangeText } from "../answers";
import { LabPage } from "../components/LabFrame";
import { LimitsMap } from "../components/LimitsMap";
import { BREAK_REASONS, UNKNOWN_LABELS, count, lowerFirst, unknownValue } from "../format";
import { placesCovering } from "../model/limits";
import { UNKNOWN_KEYS, type UnknownKey } from "../model/plan";
import type { Lab } from "../useLab";

const VERDICTS = {
  always: "Everywhere inside your ranges, even with everything at its worst, the promise is kept.",
  sometimes: "Inside your ranges the promise can be kept and can be broken.",
  never: "Nowhere inside your ranges is the promise kept. The plan or the promise has to change."
} as const;

export function LimitsPage({ lab }: { lab: Lab }) {
  const [key, setKey] = useState<UnknownKey>("uptake");
  const { plan, ranges } = lab;
  const rows = useMemo(() => UNKNOWN_KEYS.map(item => ({ key: item, ...answerLimits(lab, item) })), [lab]);
  const current = rows.find(row => row.key === key)!;

  return (
    <LabPage
      id="limits" lab={lab} answer={current.sentence}
      limits={<>
        <p>The open area is every combination of places and {lowerFirst(UNKNOWN_LABELS[key])} that keeps the promise, with the other unknowns at your best guess. Moving those moves the area.</p>
        <p>Your range is a guess, so how much of it is covered is not a chance of success.{plan.grows ? " Running cost moves in step with places; you can turn that off in the plan." : " Running cost stays the same however many places you add; you can change that in the plan."}</p>
      </>}
    >
      <fieldset className="lab-choice">
        <legend>If you are wrong about</legend>
        {rows.map(row => (
          <label key={row.key}>
            <input type="radio" name="limits-unknown" checked={row.key === key} onChange={() => setKey(row.key)} />
            <span>{UNKNOWN_LABELS[row.key]}</span>
          </label>
        ))}
      </fieldset>

      <LimitsMap lab={lab} unknown={key} axis={current.axis} />
      <PlacesAdvice lab={lab} unknown={key} />

      <section className="lab-section" aria-labelledby="limits-each">
        <h2 id="limits-each">One at a time</h2>
        <div className="lab-table-wrap">
          <table className="lab-table">
            <thead><tr><th scope="col">Unknown</th><th scope="col">Your range</th><th scope="col">The plan works at</th><th scope="col">So your range</th></tr></thead>
            <tbody>
              {rows.map(row => {
                const text = (value: number) => unknownValue(row.key, value, plan.costPerPerson);
                const problem = rangeProblem(row.hold, ranges[row.key]);
                return (
                  <tr key={row.key}>
                    <th scope="row">{UNKNOWN_LABELS[row.key]}</th>
                    <td className="lab-assumed">{rangeText(row.key, ranges[row.key], plan.costPerPerson)}{lab.examples.ranges.includes(row.key) && <small> example</small>}</td>
                    <td>{!row.hold ? "no value" : row.hold.lowBreaks && row.hold.highBreaks ? `${text(row.hold.low)} to ${text(row.hold.high)}`
                      : row.hold.lowBreaks ? `${text(row.hold.low)} or more` : row.hold.highBreaks ? `${text(row.hold.high)} or less` : "any value"}</td>
                    <td className={problem === "none" ? undefined : "is-broken"}>
                      {problem === "none" ? "fits" : problem === "always-broken" ? "never works"
                        : problem === "both" ? "breaks at both ends" : `breaks at the ${problem} end`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="lab-verdict"><strong>All at once.</strong> {VERDICTS[current.verdict]}</p>
      </section>
    </LabPage>
  );
}

const NEEDED_TO = {
  minPeople: "to serve enough people",
  maxLeft: "so that too many are not left without one",
  maxCostPerPerson: "to keep the cost per person down",
  maxBudget: "to stay within budget"
} as const;

/** What choosing more or fewer places could and could not do about this one unknown. */
function PlacesAdvice({ lab, unknown }: { lab: Lab; unknown: UnknownKey }) {
  const { plan, world, promise, ranges } = lab;
  const range = ranges[unknown];
  const cover = placesCovering(plan, world, promise, unknown, range);
  const at = (end: "low" | "high") => `At ${unknownValue(unknown, range[end], plan.costPerPerson)}`;
  if (cover.kind === "hopeless") {
    return (
      <p className="lab-note">
        <strong>Places can’t fix this.</strong> {at(cover.end)}, the promise is broken whatever number you choose: {lowerFirst(BREAK_REASONS[cover.breaks])}.
      </p>
    );
  }
  if (cover.kind === "conflict") {
    const { needs, allows } = cover;
    return (
      <p className="lab-note">
        <strong>No number of places covers your whole range.</strong> {at(needs.end)} you need at least {count(needs.places)} {NEEDED_TO[needs.breaks]}.{" "}
        {at(allows.end)} more than {count(allows.places)} is {lowerFirst(BREAK_REASONS[allows.breaks])}.
      </p>
    );
  }
  const inside = plan.places >= cover.low && (cover.high === null || plan.places <= cover.high);
  const span = cover.high === null ? `${count(cover.low)} or more` : `${count(cover.low)} to ${count(cover.high)}`;
  return (
    <p className="lab-note">
      <strong>{inside ? "Your places cover the whole range." : `${span} places would cover your whole range.`}</strong>{" "}
      {inside ? `So would any number from ${span.replace(" or more", " up")}.` : `You have ${count(plan.places)}.`}
    </p>
  );
}
