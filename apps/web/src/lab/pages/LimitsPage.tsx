import { useId, useMemo, useState } from "react";
import { answerLimits, rangeProblem, rangeText } from "../answers";
import { Handle, Hatch, scale, ticks, useWidth } from "../components/figure";
import { LabPage } from "../components/LabFrame";
import { BREAK_REASONS, UNKNOWN_LABELS, count, percent, unknownValue } from "../format";
import { labStore } from "../labStore";
import { placesBand, placesCovering, type HoldInterval } from "../model/limits";
import { UNKNOWN_KEYS, brokenParts, evaluate, type Range, type UnknownKey } from "../model/plan";
import type { Lab } from "../useLab";

const VERDICTS = {
  always: "Everywhere inside your ranges, even with everything at its worst, the promise holds.",
  sometimes: "Inside your ranges the promise can hold and can break. Knowing more is worth something.",
  never: "Nowhere inside your ranges does the promise hold. The plan or the promise has to change."
} as const;

export function LimitsPage({ lab }: { lab: Lab }) {
  const [key, setKey] = useState<UnknownKey>("uptake");
  const { plan, world, ranges, promise } = lab;
  const rows = useMemo(() => UNKNOWN_KEYS.map(item => ({ key: item, ...answerLimits(lab, item) })), [lab]);
  const current = rows.find(row => row.key === key)!;
  const show = (value: number) => unknownValue(key, value, plan.costPerPerson);

  return (
    <LabPage
      id="limits" lab={lab} answer={current.sentence}
      limits={<>
        <p>The open area is every combination of places and {UNKNOWN_LABELS[key].toLowerCase()} that keeps the promise. The other unknowns sit at your best guess.</p>
        <p>Your range is a guess, so how much of it is covered is not a chance of success. Running cost does not change when you add places; if it would, change it in the plan.</p>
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
            <thead><tr><th scope="col">Unknown</th><th scope="col">You think</th><th scope="col">The plan works at</th><th scope="col">So your range</th></tr></thead>
            <tbody>
              {rows.map(row => {
                const text = (value: number) => unknownValue(row.key, value, plan.costPerPerson);
                const problem = rangeProblem(row.hold, ranges[row.key]);
                return (
                  <tr key={row.key}>
                    <th scope="row">{UNKNOWN_LABELS[row.key]}</th>
                    <td className="lab-assumed">{rangeText(row.key, ranges[row.key], plan.costPerPerson)}</td>
                    <td>{!row.hold ? "never" : row.hold.lowBreaks && row.hold.highBreaks ? `${text(row.hold.low)} to ${text(row.hold.high)}`
                      : row.hold.lowBreaks ? `${text(row.hold.low)} or more` : row.hold.highBreaks ? `${text(row.hold.high)} or less` : "always"}</td>
                    <td className={problem === "none" ? undefined : "is-broken"}>
                      {problem === "none" ? "fits" : problem === "always-broken" ? "never fits"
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
      <p className="sr-only" aria-live="polite">At {count(plan.places)} places. Best guess {show(world[key])}. Promise: {Object.values(promise).filter(value => value !== null).length} limits.</p>
    </LabPage>
  );
}

function PlacesAdvice({ lab, unknown }: { lab: Lab; unknown: UnknownKey }) {
  const { plan, world, promise, ranges } = lab;
  const range = ranges[unknown];
  const cover = placesCovering(plan, world, promise, unknown, range, Math.max(plan.places * 6, world.eligible));
  const end = (side: "low" | "high") => unknownValue(unknown, range[side], plan.costPerPerson);
  if (cover.covers) {
    const already = plan.places >= cover.low && plan.places <= cover.high;
    return (
      <p className="lab-note">
        <strong>{already ? "Your places already cover the whole range." : `${count(cover.low)} places would cover your whole range.`}</strong>{" "}
        {already ? `Any number from ${count(cover.low)} would.` : `That is ${count(Math.abs(cover.low - plan.places))} ${cover.low > plan.places ? "more" : "fewer"} than planned, at the same running cost.`}
      </p>
    );
  }
  return (
    <p className="lab-note">
      <strong>No number of places covers your whole range.</strong>{" "}
      At {end(cover.end)} the plan is {BREAK_REASONS[cover.breaks].toLowerCase().replace(/^too (few|many) (people served|turned away)$/, "left with too $1 $2")} however many places you add. Change the cost, change the promise, or find out more.
    </p>
  );
}

function LimitsMap({ lab, unknown, axis }: { lab: Lab; unknown: UnknownKey; axis: Range }) {
  const id = useId();
  const [ref, width] = useWidth();
  const { plan, world, promise, ranges } = lab;
  const [maxPlaces] = useStableMax(Math.max(plan.places * 1.7, 100), plan.places);
  const range = ranges[unknown];
  const narrow = width < 560;
  const height = narrow ? 340 : 420;
  const left = narrow ? 46 : 64, right = width - 14, top = 14, bottom = height - 46;
  const x = scale(axis, left, right);
  const y = scale({ low: 0, high: maxPlaces }, bottom, top);
  const show = (value: number) => unknownValue(unknown, value, plan.costPerPerson);
  const rows = useMemo(() => placesBand(plan, world, promise, unknown, axis, maxPlaces, 260), [plan, world, promise, unknown, axis, maxPlaces]);
  const inside = rows.filter(row => row.hold !== null);
  const area = inside.length < 2 ? "" : [
    ...inside.map((row, index) => `${index === 0 ? "M" : "L"}${x.at(row.hold!.low)} ${y.at(row.places)}`),
    ...[...inside].reverse().map(row => `L${x.at(row.hold!.high)} ${y.at(row.places)}`), "Z"
  ].join(" ");
  const here = placesBand({ ...plan }, world, promise, unknown, axis, plan.places, 1)[1]!.hold;
  const lineY = y.at(plan.places);
  const cut = (value: number) => Math.min(range.high, Math.max(range.low, value));
  const good = here ? { from: cut(here.low), to: cut(here.high) } : null;
  const outside = good ? [{ from: range.low, to: good.from }, { from: good.to, to: range.high }].filter(part => part.to > part.from) : [{ from: range.low, to: range.high }];
  const step = unknown === "eligible" ? 100 : 0.01;
  const placeStep = plan.places > 1000 ? 50 : 10;

  const labels = failLabels();

  /** Name each way of failing where it happens: beside the plan's line, above it, and below the area. */
  function failLabels(): { x: number; y: number; room: number; text: string }[] {
    const beside = (hold: HoldInterval | null, atY: number) => !hold ? [] : [
      ...(hold.lowBreaks ? [{ x: (left + x.at(hold.low)) / 2, y: atY, room: x.at(hold.low) - left, text: BREAK_REASONS[hold.lowBreaks] }] : []),
      ...(hold.highBreaks ? [{ x: (right + x.at(hold.high)) / 2, y: atY, room: right - x.at(hold.high), text: BREAK_REASONS[hold.highBreaks] }] : [])
    ];
    const upper = inside[inside.length - 1];
    const found = [...beside(here, lineY + 34), ...beside(upper?.hold ?? null, top + 44)];
    const lowest = inside[0];
    const below = brokenParts(evaluate({ ...plan, places: plan.places * 0.2 }, world), promise)[0];
    if (lowest && below && bottom - y.at(lowest.places) > 50) {
      found.push({ x: x.at(world[unknown]), y: (bottom + y.at(lowest.places)) / 2 + 4, room: 300, text: BREAK_REASONS[below] });
    }
    // One label per side is enough when the reason does not change with height.
    return found.filter((label, index) => label.room > 70 && !found.slice(0, index).some(other => other.text === label.text && Math.abs(other.x - label.x) < 200));
  }

  return (
    <figure className="lab-figure">
      <div ref={ref}>
        <svg width={width} height={height} role="group" aria-label={`Map of places against ${UNKNOWN_LABELS[unknown].toLowerCase()}. At ${count(plan.places)} places the promise holds ${here ? `from ${show(here.low)} to ${show(here.high)}` : "nowhere"}. Your range is ${show(range.low)} to ${show(range.high)}.`}>
          <defs><Hatch id={`${id}h`} className="lab-hatch-fail" /></defs>
          <rect className="lab-map-fail" x={left} y={top} width={right - left} height={bottom - top} />
          <rect x={left} y={top} width={right - left} height={bottom - top} fill={`url(#${id}h)`} />
          {area && <path className="lab-map-hold" d={area} />}
          {labels.map(label => (
            <text key={`${label.text}${label.y}`} className="lab-map-reason" x={label.x} y={label.y} textAnchor="middle">
              {wrap(label.text, label.room).map((line, index) => <tspan key={line} x={label.x} dy={index === 0 ? 0 : 16}>{line}</tspan>)}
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
          {outside.map(part => <line key={part.from} className="lab-range-line is-out" x1={x.at(part.from)} x2={x.at(part.to)} y1={lineY} y2={lineY} />)}
          {good && good.to > good.from && <line className="lab-range-line" x1={x.at(good.from)} x2={x.at(good.to)} y1={lineY} y2={lineY} />}
          <circle className="lab-guess" cx={x.at(world[unknown])} cy={lineY} r={5} />

          <Handle
            along="y" cx={left} cy={lineY} label="Places" value={plan.places} valueText={`${count(plan.places)} places`}
            min={0} max={Math.round(maxPlaces)} step={placeStep} toValue={y.back}
            onChange={places => labStore.set({ plan: { ...plan, places } })}
          >
            <rect className="lab-grip is-chosen" x={left - 7} y={lineY - 12} width={14} height={24} rx={4} />
          </Handle>
          {(["low", "high"] as const).map(end => (
            <Handle
              key={end} along="x" cx={x.at(range[end])} cy={lineY}
              label={`${end === "low" ? "Lowest" : "Highest"}: ${UNKNOWN_LABELS[unknown].toLowerCase()}`}
              value={range[end]} valueText={show(range[end])}
              min={end === "low" ? axis.low : world[unknown]} max={end === "low" ? world[unknown] : unknown === "uptake" ? Math.min(1, axis.high) : axis.high}
              step={step} toValue={x.back}
              onChange={value => labStore.set({ ranges: { ...lab.state.ranges, [unknown]: { ...range, [end]: value } } })}
            >
              <rect className="lab-grip is-unknown" x={x.at(range[end]) - 5} y={lineY - 13} width={10} height={26} rx={4} />
            </Handle>
          ))}
        </svg>
      </div>
      <figcaption>
        <span className="lab-key is-hold">Promise kept</span>
        <span className="lab-key is-fail">Promise broken</span>
        <span className="lab-key is-range">Your range, with your best guess</span>
        <span>Drag the line up or down to change places, and its ends to change how unsure you are.</span>
      </figcaption>
    </figure>
  );
}

/** The vertical scale stays put while the line is dragged and grows only when the plan leaves it. */
function useStableMax(suggested: number, places: number): [number] {
  const [max, setMax] = useState(suggested);
  if (places > max || (places < max / 6 && max > 100 && places > 0)) {
    setMax(suggested);
    return [suggested];
  }
  return [max];
}

function wrap(text: string, room: number): string[] {
  if (text.length * 7.4 < room) return [text];
  const words = text.split(" ");
  const lines: string[] = [];
  for (const word of words) {
    const last = lines[lines.length - 1];
    if (last !== undefined && `${last} ${word}`.length * 7.4 < room) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}
