import { useId } from "react";
import { BREAK_REASONS, UNKNOWN_LABELS, UNKNOWN_SHORT, bandEnds, lowerFirst, percent } from "../format";
import { standing, type Channel, type DecisionRoute } from "../model/route";
import type { Range } from "../model/plan";
import { Hatch, scale, ticks, useWidth } from "./figure";

/**
 * The signature figure. Left to right, the questions; bottom to top, how many people come forward. The
 * channel is the turnout the plan can take: pale where that depends on answers still open, solid where it
 * holds whatever they are. It changes in steps, at each question, because nothing happens in between: this
 * is not a forecast narrowing over time. The planner's best guess is a line that has to fit through.
 */
export function ChannelFigure({ route, turnout, guess, height: wanted = 380 }: {
  route: DecisionRoute; turnout: Range; guess: number; height?: number;
}) {
  const id = useId();
  const [ref, width] = useWidth();
  const narrow = width < 620;
  const height = narrow ? Math.min(wanted, 330) : wanted;
  const left = narrow ? 40 : 56, right = width - (narrow ? 46 : 64), top = 54, bottom = height - 30;
  const stages = [route.start, ...route.stops.map(stop => stop.channel)];
  const highest = Math.max(turnout.high, guess, ...stages.map(stage => stage.possible?.high ?? 0));
  const most = Math.min(1, Math.ceil(highest * 1.12 * 20) / 20);
  const y = scale({ low: 0, high: most }, bottom, top);
  // One column per question; the channel changes in the middle of each.
  const column = (right - left) / Math.max(1, route.stops.length);
  const asked = route.stops.map((_, index) => Math.round((left + column * (index + 0.5)) * 10) / 10);
  const ease = Math.min(34, column * 0.2);
  const last = stages.at(-1)!;
  const outAt = stages.findIndex(stage => standing(stage, guess) === "out");
  const lineEnd = outAt < 0 ? right : outAt === 0 ? left : asked[outAt - 1]!;
  const guessY = y.at(guess);
  const shape = { asked, ease, left, right, at: y.at };
  const possible = stages.map(stage => stage.possible), sure = stages.map(stage => stage.sure);
  // What is certain at the end is what counts. While answers are still ranges it is narrower than what is possible.
  const limits = last.sure ?? last.possible;
  const ends = limits && bandEnds(limits);
  const upper = limits && route.end?.highBreaks ? y.at(limits.high) : null;
  const lower = limits && route.end?.lowBreaks ? y.at(limits.low) : null;

  // A reason is about 165 pixels long. Where it reaches back past the last question, it clears the band there too.
  const before = route.stops.length > 0 && right - 171 < asked.at(-1)! + ease ? possible.at(-2) ?? null : null;
  const above = upper === null ? null : Math.min(upper, before ? y.at(before.high) : upper), below = lower === null ? null : Math.max(lower, before ? y.at(before.low) : lower);

  const spoken = [
    ...stages.map((stage, index) => `${index === 0 ? "Before asking" : `After ${UNKNOWN_SHORT[route.stops[index - 1]!.key]}`}: ${describe(stage)}`),
    outAt < 0 ? `Your best guess, ${percent(guess)}, ${standing(last, guess) === "sure" ? "fits all the way" : "could fit, but not for certain"}.` : `Your best guess, ${percent(guess)}, stops fitting ${outAt === 0 ? "before anything is asked" : `after ${UNKNOWN_SHORT[route.stops[outAt - 1]!.key]}`}.`
  ].join(" ");

  return (
    <div ref={ref} className="lab-channel">
      <svg width={width} height={height} role="img" aria-label={`${UNKNOWN_LABELS.uptake} at which the plan holds. ${spoken}`}>
        <text className="lab-axis-title" x={0} y={12}>{UNKNOWN_LABELS.uptake}</text>
        {ticks({ low: 0, high: most }, narrow ? 4 : 5).map(value => (
          <g key={value}>
            <line className="lab-grid" x1={left} x2={right} y1={y.at(value)} y2={y.at(value)} />
            <text className="lab-tick" x={left - 8} y={y.at(value) + 4} textAnchor="end">{percent(value)}</text>
          </g>
        ))}
        <defs><Hatch id={`${id}h`} className="lab-hatch-possible" /></defs>
        <path className="lab-channel-possible" d={band(possible, shape)} />
        <path d={band(possible, shape)} fill={`url(#${id}h)`} />
        <path className="lab-channel-sure" d={band(sure, shape)} />
        {(["low", "high"] as const).map(end => <path key={end} className="lab-channel-edge" d={edge(possible, shape, end)} />)}

        {route.stops.map((stop, index) => (
          <g key={stop.key}>
            <line className={stop.answered ? "lab-channel-stage is-past" : "lab-channel-stage"} x1={asked[index]} x2={asked[index]} y1={top - 8} y2={bottom} />
            <text className="lab-channel-question" x={asked[index]} y={top - 16} textAnchor="middle">{narrow ? index + 1 : `${index + 1}. ${UNKNOWN_SHORT[stop.key]}`}</text>
          </g>
        ))}
        <text className="lab-tick" x={left} y={bottom + 22}>{narrow ? "Before asking" : "Before asking anything"}</text>
        <text className="lab-tick" x={right} y={bottom + 22} textAnchor="end">{narrow ? "All answered" : "Once all are answered"}</text>

        <line className="lab-channel-spread" x1={left} x2={left} y1={y.at(turnout.low)} y2={y.at(Math.min(most, turnout.high))} />
        <line className="lab-channel-guess" x1={left} x2={lineEnd} y1={guessY} y2={guessY} />
        <circle className="lab-channel-stop" cx={left} cy={guessY} r={6} />
        {route.stops.map((stop, index) => (outAt >= 0 && index >= outAt - 1 ? null : <circle key={stop.key} className={stop.answered ? "lab-channel-stop is-past" : "lab-channel-stop"} cx={asked[index]} cy={guessY} r={5} />))}
        {outAt >= 0 && <path className="lab-channel-out" d={`M${lineEnd - 7} ${guessY - 7}l14 14m0 -14l-14 14`} />}

        {upper !== null && limits && <>
          <text className="lab-channel-limit" x={right + 8} y={upper + 4}>{ends!.high}</text>
          {!narrow && above! - top > 24 && <text className="lab-channel-reason" x={right - 6} y={above! - 9} textAnchor="end">{BREAK_REASONS[route.end!.highBreaks!]}</text>}
        </>}
        {lower !== null && limits && <>
          <text className="lab-channel-limit" x={right + 8} y={lower + 4}>{ends!.low}</text>
          {!narrow && bottom - below! > 18 && <text className="lab-channel-reason" x={right - 6} y={below! + 15} textAnchor="end">{BREAK_REASONS[route.end!.lowBreaks!]}</text>}
        </>}
        {!last.possible && <text className="lab-channel-reason" x={right - 6} y={(top + bottom) / 2} textAnchor="end">{narrow ? "Never holds" : "The plan breaks at every turnout"}</text>}
      </svg>
      {narrow && (upper !== null || lower !== null) && (
        <p className="lab-channel-reasons">
          {upper !== null && <span>Above {ends!.high}: {lowerFirst(BREAK_REASONS[route.end!.highBreaks!])}.</span>}{" "}
          {lower !== null && <span>Below {ends!.low}: {lowerFirst(BREAK_REASONS[route.end!.lowBreaks!])}.</span>}
        </p>
      )}
    </div>
  );
}

const between = (range: Range) => { const { low, high } = bandEnds(range); return `${low} to ${high}`; };

function describe(stage: Channel): string {
  if (!stage.possible) return "the plan breaks at every turnout.";
  const could = `it could hold at ${between(stage.possible)}`;
  if (!stage.sure) return `${could}, at none for certain.`;
  return Math.abs(stage.sure.low - stage.possible.low) + Math.abs(stage.sure.high - stage.possible.high) < 1e-3
    ? `it holds at ${between(stage.sure)}.`
    : `${could}, and holds for certain at ${between(stage.sure)}.`;
}

type Bands = readonly (Range | null)[];
interface Shape { readonly asked: readonly number[]; readonly ease: number; readonly left: number; readonly right: number; readonly at: (value: number) => number }

/** The level stretch belonging to one stage: from just after the question before it to just before the next. */
const from = (index: number, { asked, ease, left }: Shape) => (index === 0 ? left : asked[index - 1]! + ease);
const until = (index: number, { asked, ease, right }: Shape) => (index === asked.length ? right : asked[index]! - ease);

/** One band per unbroken run of stages. It opens and closes at the question that opens or closes it. */
function band(bands: Bands, shape: Shape): string {
  const shapes: string[] = [];
  for (let first = 0; first < bands.length; first++) {
    if (!bands[first] || (first > 0 && bands[first - 1])) continue;
    let final = first;
    while (bands[final + 1]) final += 1;
    const line = (end: "low" | "high") => {
      const points: [number, number][] = [];
      if (first > 0) points.push([until(first - 1, shape), shape.at(middle(bands[first]!))]);
      for (let index = first; index <= final; index++) for (const x of [from(index, shape), until(index, shape)]) points.push([x, shape.at(bands[index]![end])]);
      if (final < bands.length - 1) points.push([from(final + 1, shape), shape.at(middle(bands[final]!))]);
      return points;
    };
    shapes.push(`${curve(line("high"), "M")}${curve(line("low").reverse(), "L")}Z`);
  }
  return shapes.join("");
}

function edge(bands: Bands, shape: Shape, end: "low" | "high"): string {
  let path = "";
  bands.forEach((item, index) => {
    if (!item) return;
    const points: [number, number][] = [[from(index, shape), shape.at(item[end])], [until(index, shape), shape.at(item[end])]];
    const before = index > 0 ? bands[index - 1] : null;
    path += curve(before ? [[until(index - 1, shape), shape.at(before[end])], ...points] : points, "M");
  });
  return path;
}

const middle = (range: Range) => (range.low + range.high) / 2;

function curve(points: readonly (readonly [number, number])[], start: "M" | "L"): string {
  return points.map(([x, y], index) => {
    if (index === 0) return `${start}${x} ${y}`;
    const [px, py] = points[index - 1]!;
    if (py === y) return `L${x} ${y}`;
    const half = Math.round(((px + x) / 2) * 10) / 10;
    return `C${half} ${py} ${half} ${y} ${x} ${y}`;
  }).join("");
}
