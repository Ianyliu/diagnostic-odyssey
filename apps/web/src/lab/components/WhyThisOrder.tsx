import { useEffect, useMemo, useState } from "react";
import { UNKNOWN_LABELS, lowerFirst } from "../format";
import { askedFirst, worstAnswer, type AskKey } from "../model/route";
import { breakingAnswer, givenAnswers, limitStands, orderSummary, settledText, standings } from "../routeWords";
import { holdInterval } from "../model/limits";
import type { Lab } from "../useLab";

/**
 * What the order rests on. The limits and the worst cases are exact for the plan's arithmetic. The order is
 * a rule of thumb on top of them, so this says which is which, and how easily the first question changes.
 */
export function WhyThisOrder({ lab }: { lab: Lab }) {
  const rows = useMemo(() => standings(lab, lab.state).map(row => ({ ...row, worst: worstAnswer(lab.plan, lab.world, lab.ranges, lab.promise, row.key) })), [lab]);
  const spread = lab.ranges.uptake.high - lab.ranges.uptake.low;
  if (rows.length === 0) return null;
  return (
    <div className="lab-why">
      <div className="lab-why-scroll" tabIndex={0} role="region" aria-label="What the order rests on">
        <table>
          <thead><tr><th scope="col">Question</th><th scope="col">Breaks the plan, if your other guesses are right</th><th scope="col">Settles it whatever the other answers are</th><th scope="col">Turnout still undecided after the least helpful answer</th></tr></thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.key}>
                <th scope="row">{UNKNOWN_LABELS[row.key]}</th>
                <td>{capital(breakingAnswer(lab, row.key, holdInterval(lab.plan, lab.world, lab.promise, row.key)) ?? "No answer in your range")}</td>
                <td>{sameLimit(lab, row.key) ? "The same limit" : settledText(lab, row.key) ?? "No answer in your range does"}</td>
                <td>{spread <= 0 ? "None" : row.worst.atMost >= spread - 5e-4 ? `All ${points(spread)} points of your range` : `${points(row.worst.atMost)} of ${points(spread)} points`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p><strong>Exact:</strong> every limit in this table, for this plan’s arithmetic. The last column is the least helpful answer anywhere in your range, to within a twentieth of a percentage point, not the worst of a few tries.</p>
      <p><strong>A rule of thumb:</strong> the order. It starts with the question that settles the plan by itself over the widest stretch of your range, then the one closest to breaking it. It looks one question ahead, counts every part of a range alike, and does not know which answers are easy to get. You may.</p>
      <Steadiness lab={lab} first={rows[0]!.key} />
    </div>
  );
}

const points = (share: number) => (share * 100).toLocaleString("en-US", { maximumFractionDigits: 1 });
const sameLimit = (lab: Lab, key: AskKey) => limitStands(lab, key, holdInterval(lab.plan, lab.world, lab.promise, key));
const capital = (text: string) => text.replace(/^./, letter => letter.toUpperCase());

/** Moves each end of each range by a tenth of its width, one at a time, and asks again. Worked out once it is on screen. */
function Steadiness({ lab, first }: { lab: Lab; first: AskKey }) {
  const [found, setFound] = useState<{ readonly tried: number; readonly other: readonly AskKey[] } | null>(null);
  useEffect(() => {
    setFound(null);
    const given = givenAnswers(lab.state).map(answer => answer.key);
    const timer = window.setTimeout(() => setFound(askedFirst(lab.plan, lab.world, lab.ranges, lab.promise, given, first)), 60);
    return () => window.clearTimeout(timer);
  }, [lab, first]);
  return (
    <p role="status">
      <strong>How steady it is:</strong>{" "}
      {!found ? "Checking…" : found.other.length === 0
        ? `${capital(lowerFirst(UNKNOWN_LABELS[first]))} stays first in all ${found.tried} small changes to your ranges.`
        : `In ${found.other.length} of ${found.tried} small changes to your ranges, ${[...new Set(found.other)].map(key => lowerFirst(UNKNOWN_LABELS[key])).join(" or ")} would come first instead.`}{" "}
      Each end was moved by a tenth of the range, one at a time.
    </p>
  );
}

/** The closed row's one-line answer. */
export const whyAnswer = (lab: Lab): string => orderSummary(lab, lab.state);
