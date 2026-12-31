import { useId, useMemo, useState } from "react";
import { BREAK_REASONS, UNKNOWN_LABELS, count, lowerFirst, percent, unknownValue } from "../format";
import { choosePlaces, setRange } from "../labEdits";
import { placesBand } from "../model/limits";
import { brokenParts, evaluate, holdsPart, withPlaces, withUnknown, type PromisePart, type Range, type UnknownKey } from "../model/plan";
import type { Lab } from "../useLab";
import { Handle, Hatch, scale, ticks, useWidth } from "./figure";

/**
 * The lab's signature figure: the open area is every combination that keeps the promise. The analyst
 * chooses the height of the line; how far it reaches sideways is what they do not know.
 */
export function LimitsMap({ lab, unknown, axis: wantedAxis, compact = false }: { lab: Lab; unknown: UnknownKey; axis: Range; compact?: boolean }) {
  const id = useId();
  const [ref, width] = useWidth();
  const { plan, world, promise, ranges } = lab;
  const maxPlaces = useSteady(`${unknown}`, Math.max(plan.places * 1.7, 100), plan.places);
  const axis = { low: wantedAxis.low, high: useSteady(unknown, wantedAxis.high, wantedAxis.high) };
  const range = ranges[unknown];
  const narrow = width < 560;
  const height = narrow ? 330 : compact ? 370 : 430;
  const left = narrow ? 46 : 60, right = width - 14, top = 14, bottom = height - 46;
  const x = scale(axis, left, right);
  const y = scale({ low: 0, high: maxPlaces }, bottom, top);
  const show = (value: number) => unknownValue(unknown, value, plan.costPerPerson);
  const crop = (value: number) => Math.min(axis.high, Math.max(axis.low, value));

  const rows = useMemo(
    () => placesBand(plan, world, promise, unknown, maxPlaces, 220).filter(row => row.hold && row.hold.low <= axis.high && row.hold.high >= axis.low),
    [plan, world, promise, unknown, maxPlaces, axis.low, axis.high]
  );
  const area = rows.length < 2 ? "" : [
    ...rows.map((row, index) => `${index === 0 ? "M" : "L"}${x.at(crop(row.hold!.low))} ${y.at(row.places)}`),
    ...[...rows].reverse().map(row => `L${x.at(crop(row.hold!.high))} ${y.at(row.places)}`), "Z"
  ].join(" ");
  const here = useMemo(() => placesBand(plan, world, promise, unknown, plan.places, 1)[1]!.hold, [plan, world, promise, unknown]);
  const lineY = y.at(plan.places);
  const cut = (value: number) => Math.min(range.high, Math.max(range.low, value));
  const good = here && here.low <= range.high && here.high >= range.low ? { from: cut(here.low), to: cut(here.high) } : null;
  const outside = good
    ? [{ from: range.low, to: good.from }, { from: good.to, to: range.high }].filter(part => part.to > part.from)
    : [{ from: range.low, to: range.high }];

  const reasons = useMemo(
    () => reasonSpots((places, value) => brokenAt(lab, places, unknown, value), maxPlaces, axis, right - left, bottom - top, narrow),
    [lab, unknown, maxPlaces, axis.low, axis.high, left, right, top, bottom, narrow]
  );
  const step = unknown === "eligible" ? 100 : 0.01;

  return (
    <figure className="lab-figure">
      <div ref={ref}>
        <svg width={width} height={height} role="group" aria-label={`Map of places against ${lowerFirst(UNKNOWN_LABELS[unknown])}. At ${count(plan.places)} places the promise is kept ${here ? `from ${show(here.low)} to ${show(here.high)}` : "nowhere"}. Your range is ${show(range.low)} to ${show(range.high)}.`}>
          <defs><Hatch id={`${id}h`} className="lab-hatch-fail" /></defs>
          <rect className="lab-map-fail" x={left} y={top} width={right - left} height={bottom - top} />
          <rect x={left} y={top} width={right - left} height={bottom - top} fill={`url(#${id}h)`} />
          {area && <path className="lab-map-hold" d={area} />}
          {reasons.map(spot => (
            <text key={spot.part} className="lab-map-reason" x={left + spot.x} y={top + spot.y} textAnchor="middle">
              {spot.lines.map((line, index) => <tspan key={line} x={left + spot.x} dy={index === 0 ? 0 : 16}>{line}</tspan>)}
            </text>
          ))}
          {ticks({ low: 0, high: maxPlaces }, narrow ? 4 : 5).map(value => (
            <text key={value} className="lab-tick" x={left - 8} y={y.at(value) + 4} textAnchor="end">{count(value)}</text>
          ))}
          {ticks(axis, narrow ? 4 : 7).map(value => (
            <g key={value}>
              <line className="lab-axis" x1={x.at(value)} x2={x.at(value)} y1={bottom} y2={bottom + 5} />
              <text className="lab-tick" x={x.at(value)} y={bottom + 20} textAnchor="middle">{unknown === "uptake" || unknown === "delivery" ? percent(value) : show(value)}</text>
            </g>
          ))}
          <text className="lab-axis-title" x={right} y={height - 6} textAnchor="end">{UNKNOWN_LABELS[unknown]}</text>
          <text className="lab-axis-title is-on-map" x={left + 8} y={top + 18}>Places</text>

          <line className="lab-plan-rule" x1={left} x2={right} y1={lineY} y2={lineY} />
          {outside.map(part => <line key={part.from} className="lab-range-line is-out" x1={x.at(crop(part.from))} x2={x.at(crop(part.to))} y1={lineY} y2={lineY} />)}
          {good && good.to > good.from && <line className="lab-range-line" x1={x.at(crop(good.from))} x2={x.at(crop(good.to))} y1={lineY} y2={lineY} />}
          <circle className="lab-guess" cx={x.at(crop(world[unknown]))} cy={lineY} r={6} />

          <Handle
            along="y" cx={left} cy={lineY} label="Places" value={Math.round(plan.places)} valueText={`${count(plan.places)} places`}
            min={0} max={Math.round(maxPlaces)} step={plan.places > 1000 ? 50 : 10} toValue={y.back} onChange={places => choosePlaces(lab, places)}
          >
            <rect className="lab-grip is-chosen" x={left - 7} y={lineY - 12} width={14} height={24} rx={4} />
          </Handle>
          {(["low", "high"] as const).map(end => (
            <Handle
              key={end} along="x" cx={x.at(crop(range[end]))} cy={lineY}
              label={`${end === "low" ? "Lowest" : "Highest"}: ${lowerFirst(UNKNOWN_LABELS[unknown])}`}
              value={range[end]} valueText={show(range[end])}
              min={end === "low" ? axis.low : world[unknown]} max={end === "low" ? world[unknown] : axis.high}
              step={step} toValue={x.back} onChange={value => setRange(lab, unknown, { ...range, [end]: value })}
            >
              <rect className="lab-grip is-unknown" x={x.at(crop(range[end])) - 5} y={lineY - 13} width={10} height={26} rx={4} />
            </Handle>
          ))}
        </svg>
      </div>
      <figcaption>
        <span className="lab-key is-hold">Promise kept</span>
        <span className="lab-key is-fail">Promise broken</span>
        <span className="lab-key is-range">Your range and best guess</span>
        <span>Drag the line up or down to change places, and its ends to change how unsure you are.</span>
      </figcaption>
    </figure>
  );
}

function brokenAt({ plan, world, promise }: Lab, places: number, unknown: UnknownKey, value: number): PromisePart | null {
  const outcome = evaluate(withPlaces(plan, places), withUnknown(world, unknown, value));
  // Where several parts break together, name the one people would notice first.
  const broken = brokenParts(outcome, promise);
  return (["maxLeft", "minPeople", "maxCostPerPerson", "maxBudget"] as const).find(part => broken.includes(part) && !holdsPart(part, outcome, promise)) ?? null;
}

interface Spot { readonly part: PromisePart; readonly x: number; readonly y: number; readonly lines: readonly string[] }

/** Puts each reason in the roomiest part of the area where it applies, or leaves it out if there is no room. */
function reasonSpots(at: (places: number, value: number) => PromisePart | null, maxPlaces: number, axis: Range, width: number, height: number, narrow: boolean): Spot[] {
  const columns = 26, rows = 15;
  const cells = Array.from({ length: columns * rows }, (_, index) => {
    const column = index % columns, row = Math.floor(index / columns);
    const fx = (column + 0.5) / columns, fy = (row + 0.5) / rows;
    return { x: fx * width, y: fy * height, part: at(maxPlaces * (1 - fy), axis.low + (axis.high - axis.low) * fx) };
  });
  const spots: Spot[] = [];
  for (const part of ["maxLeft", "maxCostPerPerson", "minPeople", "maxBudget"] as const) {
    const words = BREAK_REASONS[part].split(" ");
    const middle = Math.ceil(words.length / 2);
    const lines = narrow && words.length > 2 ? [words.slice(0, middle).join(" "), words.slice(middle).join(" ")] : [BREAK_REASONS[part]];
    const halfWidth = Math.max(...lines.map(line => line.length)) * 3.7 + 8, halfHeight = 13 * lines.length;
    let best = { room: 1, x: 0, y: 0 };
    for (const cell of cells) {
      if (cell.part !== part) continue;
      let room = Math.min(cell.x / halfWidth, (width - cell.x) / halfWidth, cell.y / halfHeight, (height - cell.y) / halfHeight);
      for (const other of cells) {
        if (other.part === part) continue;
        room = Math.min(room, Math.max(Math.abs(other.x - cell.x) / halfWidth, Math.abs(other.y - cell.y) / halfHeight));
        if (room <= best.room) break;
      }
      if (room > best.room) best = { room, x: cell.x, y: cell.y };
    }
    if (best.x > 0) spots.push({ part, x: best.x, y: best.y - (lines.length - 1) * 8 + 4, lines });
  }
  return spots;
}

/** A scale stays put while something is dragged along it. It changes only when the value leaves it. */
function useSteady(key: string, suggested: number, needed: number): number {
  const [held, setHeld] = useState({ key, value: suggested });
  if (held.key !== key || needed > held.value || suggested < held.value / 3) {
    if (held.key !== key || held.value !== suggested) setHeld({ key, value: suggested });
    return suggested;
  }
  return held.value;
}
