import type { LabConceptId } from "../../data/labConcepts";
import { answerCalendar, answerChallenge, answerCommitment, answerFirstQuestion, answerLearning } from "../answers";
import type { CorridorMonth } from "../model/commitment";
import type { Lab } from "../useLab";
import { scale } from "./figure";

const W = 168, H = 76;

/** A thumbnail of each concept's figure, drawn from the current plan. Decorative: the sentence beside it says the same. */
export function Miniature({ id, lab }: { id: LabConceptId; lab: Lab }) {
  return (
    <svg className="lab-mini" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
      <Drawing id={id} lab={lab} />
    </svg>
  );
}

function Drawing({ id, lab }: { id: LabConceptId; lab: Lab }) {
  switch (id) {
    // The overview draws this one full size.
    case "limits": return null;
    case "first-question": {
      const { doubt } = answerFirstQuestion(lab, lab.state);
      const values = [doubt.wrongNow, ...doubt.best.map(set => set.wrong)];
      const most = Math.max(doubt.tested * 0.3, doubt.wrongNow, 1);
      return <>{values.map((value, index) => <rect key={index} className="lab-stair-fill" x={index * 34 + 2} y={H - 4 - (value / most) * (H - 12)} width={28} height={Math.max(2, (value / most) * (H - 12))} />)}</>;
    }
    case "calendar": {
      const { result } = answerCalendar(lab);
      const highest = Math.max(1, ...result.months.map(month => month.places));
      const line = result.longestLine.people > 0 ? Math.max(result.longestLine.people, highest * 0.3) : highest * 0.1;
      const all = highest + line, slot = W / result.months.length, middle = (H * highest) / all;
      return <>{result.months.map((month, index) => (
        <g key={month.month}>
          <rect className="lab-places-used" x={index * slot + 1} y={middle - (month.places / all) * H} width={Math.max(1, slot - 2)} height={(month.places / all) * H} />
          {month.waiting >= 0.5 && <rect className="lab-wait" x={index * slot + 1} y={middle + 1} width={Math.max(1, slot - 2)} height={Math.max(0, (month.waiting / all) * H - 1)} />}
        </g>
      ))}</>;
    }
    case "challenge": {
      const { attack, broken } = answerChallenge(lab);
      const hits = broken.length > 0 ? 0 : attack ? attack.keys.length : 0;
      return <>{[0, 1, 2, 3].map(index => <circle key={index} className={broken.length > 0 || index < hits ? "lab-hit" : "lab-hit-open"} cx={22 + index * 41} cy={H / 2} r={13} />)}</>;
    }
    case "learning": {
      const { seen } = answerLearning(lab, lab.state);
      const x = scale({ low: 0, high: 1 }, 0, W);
      const today = lab.state.learning.baseline;
      const low = seen?.fall == null ? 0 : today - seen.fall, high = seen?.rise == null ? 1 : today + seen.rise;
      return (
        <>
          <rect className="lab-ruler-clear" y={H / 2 - 16} x={1} width={W - 2} height={32} rx={4} />
          <rect className="lab-ruler-fog" x={x.at(low)} y={H / 2 - 16} width={x.at(high) - x.at(low)} height={32} />
          <line className="lab-today" x1={x.at(today)} x2={x.at(today)} y1={H / 2 - 22} y2={H / 2 + 22} />
        </>
      );
    }
    case "commitment": {
      const { lines } = answerCommitment(lab, lab.state);
      if (!lines) return <rect className="lab-map-fail" width={W} height={H} />;
      const { months } = lines;
      const last = months[months.length - 1]!;
      const most = Math.max(1, last.high ?? Math.max(last.plan, last.low ?? 0) * 1.4);
      const x = scale({ low: 0, high: months.length }, 2, W - 2), y = scale({ low: 0, high: most }, H - 3, 4);
      const line = (pick: (month: CorridorMonth) => number) => months.map(month => `L${x.at(month.month)} ${y.at(pick(month))}`).join("");
      const start = `M${x.at(0)} ${y.at(0)}`;
      return (
        <>
          <path className="lab-corridor is-mini" d={`${start}${line(month => month.high ?? most)}${[...months].reverse().map(month => `L${x.at(month.month)} ${y.at(month.low ?? 0)}`).join("")}Z`} />
          <path className="lab-corridor-plan" d={`${start}${line(month => month.plan)}`} />
        </>
      );
    }
  }
}
