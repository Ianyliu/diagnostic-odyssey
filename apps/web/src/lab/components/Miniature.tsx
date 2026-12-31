import type { LabConceptId } from "../../data/labConcepts";
import { answerCalendar, answerChallenge, answerCommitment, answerFirstQuestion, answerLearning, answerLimits } from "../answers";
import { placesBand } from "../model/limits";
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
  const { plan, world, ranges, promise, state } = lab;
  switch (id) {
    case "limits": {
      const { axis, hold } = answerLimits(lab, "uptake");
      const top = Math.max(plan.places * 1.6, 1);
      const x = scale(axis, 0, W), y = scale({ low: 0, high: top }, H, 0);
      const rows = placesBand(plan, world, promise, "uptake", axis, top, 80).filter(row => row.hold);
      const area = rows.length < 2 ? "" : `M${rows.map(row => `${x.at(row.hold!.low)} ${y.at(row.places)}`).join("L")}L${[...rows].reverse().map(row => `${x.at(row.hold!.high)} ${y.at(row.places)}`).join("L")}Z`;
      const cut = (value: number) => Math.min(ranges.uptake.high, Math.max(ranges.uptake.low, value));
      return (
        <>
          <rect className="lab-map-fail" width={W} height={H} />
          <path className="lab-map-hold" d={area} />
          <line className="lab-range-line is-out" x1={x.at(ranges.uptake.low)} x2={x.at(hold ? cut(hold.low) : ranges.uptake.high)} y1={y.at(plan.places)} y2={y.at(plan.places)} />
          {hold && <line className="lab-range-line is-out" x1={x.at(cut(hold.high))} x2={x.at(ranges.uptake.high)} y1={y.at(plan.places)} y2={y.at(plan.places)} />}
          {hold && <line className="lab-range-line" x1={x.at(cut(hold.low))} x2={x.at(cut(hold.high))} y1={y.at(plan.places)} y2={y.at(plan.places)} />}
          <circle className="lab-guess" cx={x.at(world.uptake)} cy={y.at(plan.places)} r={4} />
        </>
      );
    }
    case "first-question": {
      const { order } = answerFirstQuestion(lab, state);
      const values = [order.wrongNow, ...order.steps.map(step => step.wrong)];
      const most = Math.max(order.tested * 0.35, order.wrongNow, 1);
      return <>{values.map((value, index) => <rect key={index} className="lab-stair-fill" x={index * 34 + 2} y={H - 4 - (value / most) * (H - 12)} width={28} height={Math.max(2, (value / most) * (H - 12))} />)}</>;
    }
    case "calendar": {
      const { result } = answerCalendar(lab, state);
      const highest = Math.max(1, ...result.months.map(month => month.places)), line = Math.max(result.longestLine.people, highest * 0.3);
      const top = highest + line, slot = W / result.months.length, middle = (H * highest) / top;
      return <>{result.months.map((month, index) => {
        const up = (month.places / top) * H, down = Math.max(0, (month.waiting / top) * H - 1);
        return <g key={month.month}><rect className="lab-places-used" x={index * slot + 1} y={middle - up} width={Math.max(1, slot - 2)} height={up} /><rect className="lab-wait" x={index * slot + 1} y={middle + 1} width={Math.max(1, slot - 2)} height={down} /></g>;
      })}</>;
    }
    case "challenge": {
      const { attack, broken } = answerChallenge(lab);
      const hits = broken.length > 0 ? 0 : attack ? attack.keys.length : 4;
      return <>{[0, 1, 2, 3].map(index => <circle key={index} className={index < hits ? (attack ? "lab-hit" : "lab-guess") : "lab-hit-open"} cx={22 + index * 41} cy={H / 2} r={13} />)}</>;
    }
    case "learning": {
      const { seen } = answerLearning(lab, state);
      const x = scale({ low: 0, high: 1 }, 0, W);
      const today = state.learning.baseline;
      const low = seen?.fall == null ? 0 : today - seen.fall, high = seen?.rise == null ? 1 : today + seen.rise;
      return (
        <>
          <rect className="lab-ruler-clear" y={H / 2 - 16} width={W} height={32} rx={4} />
          <rect className="lab-ruler-fog" x={x.at(low)} y={H / 2 - 16} width={x.at(high) - x.at(low)} height={32} />
          <line className="lab-today" x1={x.at(today)} x2={x.at(today)} y1={H / 2 - 22} y2={H / 2 + 22} />
        </>
      );
    }
    case "commitment": {
      const { months } = answerCommitment(lab, state);
      if (!months) return <rect className="lab-map-fail" width={W} height={H} />;
      const last = months[months.length - 1]!;
      const top = Math.max(1, last.high ?? last.plan * 1.4);
      const x = scale({ low: 0, high: months.length }, 2, W - 2), y = scale({ low: 0, high: top }, H - 3, 4);
      const line = (pick: (month: CorridorMonth) => number) => months.map(month => `L${x.at(month.month)} ${y.at(pick(month))}`).join("");
      const start = `M${x.at(0)} ${y.at(0)}`;
      return (
        <>
          <path className="lab-corridor" d={`${start}${line(month => month.high ?? top)}${[...months].reverse().map(month => `L${x.at(month.month)} ${y.at(month.low ?? 0)}`).join("")}Z`} />
          <path className="lab-corridor-plan" d={`${start}${line(month => month.plan)}`} />
        </>
      );
    }
  }
}
