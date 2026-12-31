import { useId } from "react";
import { rangeText } from "../answers";
import { UNKNOWN_LABELS, lowerFirst, unknownValue } from "../format";
import type { AskKey, RouteStop } from "../model/route";
import { limitText } from "../routeWords";
import type { Lab } from "../useLab";
import { Handle, Hatch, scale, useWidth } from "./figure";

/** The range for one answer: solid where the plan still works, hatched where it does not. Drag to try an answer. */
export function AnswerTrack({ lab, unknown, works, value, onTry }: { lab: Lab; unknown: AskKey; works: RouteStop["works"]; value: number; onTry: ((value: number) => void) | null }) {
  const id = useId();
  const [ref, width] = useWidth(300);
  const range = lab.ranges[unknown];
  const show = (item: number) => unknownValue(unknown, item, lab.plan.costPerPerson);
  if (range.high <= range.low) return <p className="lab-track-single">{show(range.low)}</p>;
  const x = scale(range, 10, width - 10);
  const from = works ? Math.max(range.low, Math.min(range.high, works.low)) : range.low;
  const to = works ? Math.max(range.low, Math.min(range.high, works.high)) : range.low;
  const edges = [from, to].filter(edge => works && edge > range.low && edge < range.high);
  const step = unknown === "eligible" ? 100 : 0.01;
  return (
    <div ref={ref} className="lab-track">
      <svg width={width} height={62} role={onTry ? "group" : "img"} aria-label={`${UNKNOWN_LABELS[unknown]}: ${rangeText(unknown, range, lab.plan.costPerPerson)}.`}>
        <defs><Hatch id={`${id}h`} className="lab-hatch-fail" /></defs>
        <rect className="lab-map-fail" x={x.at(range.low)} y={20} width={x.at(range.high) - x.at(range.low)} height={14} />
        <rect x={x.at(range.low)} y={20} width={x.at(range.high) - x.at(range.low)} height={14} fill={`url(#${id}h)`} />
        {to > from && <rect className="lab-track-works" x={x.at(from)} y={20} width={x.at(to) - x.at(from)} height={14} />}
        {edges.map(edge => (
          <g key={edge}>
            <line className="lab-track-edge" x1={x.at(edge)} x2={x.at(edge)} y1={15} y2={39} />
            <text className="lab-track-limit" x={x.at(edge)} y={10} textAnchor={x.at(edge) > width - 40 ? "end" : x.at(edge) < 40 ? "start" : "middle"}>{limitText(unknown, edge, edge === to ? "high" : "low", lab.plan.costPerPerson)}</text>
          </g>
        ))}
        <text className="lab-tick" x={x.at(range.low) - 6} y={56}>{show(range.low)}</text>
        <text className="lab-tick" x={x.at(range.high) + 6} y={56} textAnchor="end">{show(range.high)}</text>
        {onTry ? (
          <Handle along="x" cx={x.at(value)} cy={27} label={`Try an answer: ${lowerFirst(UNKNOWN_LABELS[unknown])}`} valueText={show(value)} value={value} min={range.low} max={range.high} step={step} toValue={x.back} onChange={onTry}>
            <circle className="lab-guess" cx={x.at(value)} cy={27} r={9} />
          </Handle>
        ) : <circle className="lab-guess" cx={x.at(value)} cy={27} r={7} />}
        <text className="lab-track-value" x={x.at(value)} y={56} textAnchor="middle">{x.at(value) > 78 && x.at(value) < width - 78 ? show(value) : ""}</text>
      </svg>
    </div>
  );
}
