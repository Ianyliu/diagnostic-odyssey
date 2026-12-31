import { UNKNOWN_SHORT, percent } from "../format";
import { standing, type Channel, type DecisionRoute } from "../model/route";
import type { Range } from "../model/plan";
import { scale, ticks, useWidth } from "./figure";

/**
 * The signature figure. Left to right, the questions; bottom to top, how many people come forward. The
 * channel is the turnout the plan can take: pale where it depends on answers still open, solid where it
 * holds whatever they are. The planner's best guess is a line that has to fit through.
 */
export function ChannelFigure({ route, turnout, guess, height: wanted = 360, stageLabels = true }: {
  route: DecisionRoute; turnout: Range; guess: number; height?: number; stageLabels?: boolean;
}) {
  const [ref, width] = useWidth();
  const narrow = width < 620;
  const height = narrow ? Math.min(wanted, 300) : wanted;
  const left = narrow ? 40 : 56, right = width - (narrow ? 46 : 64), top = stageLabels ? 40 : 14, bottom = height - (stageLabels ? 34 : 16);
  const stages = [route.start, ...route.stops.map(stop => stop.channel)];
  const highest = Math.max(turnout.high, guess, ...stages.map(stage => stage.possible?.high ?? 0));
  const most = Math.min(1, Math.ceil(highest * 1.12 * 20) / 20);
  const y = scale({ low: 0, high: most }, bottom, top);
  const gap = (right - left) / Math.max(1, stages.length - 1);
  const xs = stages.map((_, index) => Math.round((left + gap * index) * 10) / 10);
  const answered = route.stops.filter(stop => stop.answered).length;
  const last = stages.at(-1)!;
  const outAt = stages.findIndex(stage => standing(stage, guess) === "out");
  const lineEnd = outAt < 0 ? right : xs[outAt]!;
  const guessY = y.at(guess);

  const spoken = [
    ...stages.map((stage, index) => `${index === 0 ? "Now" : `After ${UNKNOWN_SHORT[route.stops[index - 1]!.key]}`}: ${describe(stage)}`),
    outAt < 0 ? `Your best guess, ${percent(guess)}, fits all the way.` : `Your best guess, ${percent(guess)}, stops fitting ${outAt === 0 ? "before anything is asked" : `after ${UNKNOWN_SHORT[route.stops[outAt - 1]!.key]}`}.`
  ].join(" ");

  return (
    <div ref={ref} className="lab-channel">
      <svg width={width} height={height} role="img" aria-label={`Turnout this plan can take. ${spoken}`}>
        {ticks({ low: 0, high: most }, narrow ? 4 : 5).map(value => (
          <g key={value}>
            <line className="lab-grid" x1={left} x2={right} y1={y.at(value)} y2={y.at(value)} />
            <text className="lab-tick" x={left - 8} y={y.at(value) + 4} textAnchor="end">{percent(value)}</text>
          </g>
        ))}
        <path className="lab-channel-possible" d={band(stages.map(stage => stage.possible), xs, y.at)} />
        <path className="lab-channel-sure" d={band(stages.map(stage => stage.sure), xs, y.at)} />
        {(["low", "high"] as const).map(end => <path key={end} className="lab-channel-edge" d={edge(stages.map(stage => stage.possible), xs, y.at, end)} />)}

        {xs.map((x, index) => <line key={x} className={index <= answered ? "lab-channel-stage is-past" : "lab-channel-stage"} x1={x} x2={x} y1={top} y2={bottom} />)}
        {stageLabels && route.stops.map((stop, index) => (
          <text key={stop.key} className="lab-channel-question" x={xs[index]! + gap / 2} y={top - 16} textAnchor="middle">
            {narrow ? index + 1 : `${index + 1}. ${UNKNOWN_SHORT[stop.key]}`}
          </text>
        ))}

        {stageLabels && <>
          <text className="lab-axis-title" x={left} y={bottom + 24} textAnchor="start">Today</text>
          <text className="lab-axis-title" x={right} y={bottom + 24} textAnchor="end">Start</text>
        </>}

        <line className="lab-channel-spread" x1={left} x2={left} y1={y.at(turnout.low)} y2={y.at(Math.min(most, turnout.high))} />
        <line className="lab-channel-guess" x1={left} x2={lineEnd} y1={guessY} y2={guessY} />
        {xs.map((x, index) => (outAt >= 0 && index >= outAt ? null : <circle key={x} className={index <= answered && answered > 0 ? "lab-channel-stop is-past" : "lab-channel-stop"} cx={x} cy={guessY} r={index === 0 ? 6 : 5} />))}
        {outAt >= 0 && <path className="lab-channel-out" d={`M${lineEnd - 7} ${guessY - 7}l14 14m0 -14l-14 14`} />}

        {last.possible && <>
          <text className="lab-channel-limit" x={right + 8} y={y.at(last.possible.high) + 4}>{percent(last.possible.high)}</text>
          {last.possible.low > 0 && <text className="lab-channel-limit" x={right + 8} y={y.at(last.possible.low) + 4}>{percent(last.possible.low)}</text>}
        </>}
      </svg>
    </div>
  );
}

function describe(stage: Channel): string {
  if (!stage.possible) return "no turnout keeps the promise.";
  const could = `${percent(stage.possible.low)} to ${percent(stage.possible.high)} could work`;
  if (!stage.sure) return `${could}, none for certain.`;
  return Math.abs(stage.sure.low - stage.possible.low) + Math.abs(stage.sure.high - stage.possible.high) < 1e-3
    ? `${percent(stage.sure.low)} to ${percent(stage.sure.high)} works.`
    : `${could}, ${percent(stage.sure.low)} to ${percent(stage.sure.high)} for certain.`;
}

type Bands = readonly (Range | null)[];

/** One smooth band. Where it opens or closes, it tapers to a point halfway between the two stages. */
function band(bands: Bands, xs: readonly number[], at: (value: number) => number): string {
  const shapes: string[] = [];
  for (let index = 0; index < bands.length; index++) {
    const here = bands[index];
    if (!here || (index > 0 && bands[index - 1])) continue;
    let end = index;
    while (bands[end + 1]) end += 1;
    const run = xs.slice(index, end + 1).map((x, offset) => ({ x, band: bands[index + offset]! }));
    const first = run[0]!, final = run.at(-1)!;
    if (index > 0) run.unshift({ x: (xs[index - 1]! + first.x) / 2, band: pinch(first.band) });
    if (end < bands.length - 1) run.push({ x: (final.x + xs[end + 1]!) / 2, band: pinch(final.band) });
    shapes.push(`${curve(run.map(point => [point.x, at(point.band.high)]), "M")}${curve([...run].reverse().map(point => [point.x, at(point.band.low)]), "L")}Z`);
  }
  return shapes.join("");
}

function edge(bands: Bands, xs: readonly number[], at: (value: number) => number, end: "low" | "high"): string {
  const run = bands.flatMap((item, index) => (item ? [[xs[index]!, at(item[end])] as [number, number]] : []));
  return curve(run, "M");
}

const pinch = (range: Range): Range => { const middle = (range.low + range.high) / 2; return { low: middle, high: middle }; };

function curve(points: readonly (readonly [number, number])[], start: "M" | "L"): string {
  return points.map(([x, y], index) => {
    if (index === 0) return `${start}${x} ${y}`;
    const [px, py] = points[index - 1]!;
    const middle = Math.round(((px + x) / 2) * 10) / 10;
    return `C${middle} ${py} ${middle} ${y} ${x} ${y}`;
  }).join("");
}
