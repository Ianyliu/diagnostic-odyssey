import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import {
  figureFromAssumption,
  figureFromResult,
  figureMark,
  formatResult,
  INPUT_BOUNDS,
  resultMark,
  valueMark,
  type PilotNumericField,
  type ResultKey,
  type Scenario,
  type ScenarioResult
} from "@kit";
import { Figure } from "./Figure";
import { axisStop, clamp, MONEY_STOPS, PEOPLE_STOPS, ticks } from "./scales";

/** Hatch patterns shared by every drawing on the sheet. Colour comes from classes, so themes just work. */
export function PaperDefs() {
  const hatch = (id: string, className: string, gap: number) => (
    <pattern id={id} width={gap} height={gap} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line className={className} x1="0" y1="0" x2="0" y2={gap} />
    </pattern>
  );
  return (
    <svg className="defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        {hatch("tri-hatch-pencil", "hatch hatch-pencil", 6)}
        {hatch("tri-hatch-over", "hatch hatch-over", 5)}
        {hatch("tri-county-1", "hatch hatch-county", 11)}
        {hatch("tri-county-2", "hatch hatch-county", 6.5)}
        {hatch("tri-county-3", "hatch hatch-county hatch-county-dense", 3.6)}
      </defs>
    </svg>
  );
}

/** The rendered width of an element, so a drawing can be laid out in real pixels and its type stays true size. */
export function useWidth<T extends Element>(fallback: number): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(entries => {
      const next = entries[0]?.contentRect.width;
      if (next && next > 0) setWidth(Math.round(next));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const compactMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 });

type Handle = "capacity" | "reach" | "eligible";

interface PlanDiagramProps {
  readonly scenario: Scenario;
  readonly result: ScenarioResult;
  readonly onInput: (field: PilotNumericField, value: number) => void;
  /** The planning input whose writing line has keyboard focus, so its handle can show it. */
  readonly active: PilotNumericField | null;
}

/**
 * The plan drawn to scale, each strip followed by what follows from it.
 *
 * People strip: the eligible outline; served as a solid block that stops at the capacity line or at
 * intended reach, whichever comes first; and anything intended beyond capacity hatched in its own
 * colour. Its three handles are pointer-only; each is mirrored by the slider on its writing line,
 * which is the keyboard path. Money and time strips sit beneath on their own axes: different units
 * never share one.
 */
export function PlanDiagram({ scenario, result, onInput, active }: PlanDiagramProps) {
  const [ref, measured] = useWidth<HTMLDivElement>(620);
  const width = Math.max(260, measured);
  const wide = width >= 520;
  const svg = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState<Handle | null>(null);
  const frozen = useRef<{ people: number; money: number } | null>(null);

  const fitPeople = axisStop(Math.max(scenario.eligible_population, scenario.capacity, 1) * 1.06, PEOPLE_STOPS);
  const fitMoney = axisStop(Math.max(result.program_resource_requirement, 1) * 1.55, MONEY_STOPS);
  const peopleMax = dragging && frozen.current ? frozen.current.people : fitPeople;
  const moneyMax = dragging && frozen.current ? frozen.current.money : fitMoney;

  const x0 = 1;
  const x1 = width - 10;
  const X = (people: number) => x0 + clamp(people / peopleMax, 0, 1) * (x1 - x0);
  const top = 50;
  const bottom = 172;
  const axisY = bottom + 46;
  const eligibleX = X(scenario.eligible_population);
  const intendedX = X(result.intended_reach);
  const servedX = X(result.reached_participants);
  const capacityX = X(scenario.capacity);
  const over = result.capacity_gap > 0;
  const overWidth = intendedX - capacityX;

  const capacity = figureFromAssumption("capacity", scenario);
  const reach = figureFromAssumption("reach", scenario);
  const eligible = figureFromAssumption("eligible_population", scenario);

  const toPeople = (event: ReactPointerEvent<SVGGElement>): number | null => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return clamp((point.x - x0) / (x1 - x0), 0, 1) * peopleMax;
  };
  const start = (handle: Handle) => (event: ReactPointerEvent<SVGGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    frozen.current = { people: fitPeople, money: fitMoney };
    setDragging(handle);
  };
  const move = (event: ReactPointerEvent<SVGGElement>) => {
    if (!dragging) return;
    const people = toPeople(event);
    if (people === null) return;
    if (dragging === "capacity") {
      const step = INPUT_BOUNDS.capacity.step;
      onInput("capacity", clamp(Math.round(people / step) * step, 0, INPUT_BOUNDS.capacity.max));
    } else if (dragging === "eligible") {
      const step = INPUT_BOUNDS.eligible_population.step;
      onInput("eligible_population", clamp(Math.round(people / step) * step, 0, INPUT_BOUNDS.eligible_population.max));
    } else if (scenario.eligible_population > 0) {
      onInput("reach", clamp(Math.round((people / scenario.eligible_population) * 100) / 100, 0, 1));
    }
  };
  const end = (event: ReactPointerEvent<SVGGElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    frozen.current = null;
    setDragging(null);
  };
  const fieldOf: Record<Handle, PilotNumericField> = { capacity: "capacity", reach: "reach", eligible: "eligible_population" };
  const grip = (handle: Handle) => ({
    className: `handle handle-${handle}${dragging === handle ? " is-dragging" : ""}${active === fieldOf[handle] ? " is-active" : ""}`,
    onPointerDown: start(handle),
    onPointerMove: move,
    onPointerUp: end,
    onPointerCancel: end,
    "aria-hidden": true as const
  });

  const peopleTicks = ticks(peopleMax, 5);
  const capacityLabelEnd = capacityX > width - 190;
  const eligibleInside = eligibleX - x0 > 180;
  const reachAnchor = intendedX > width - 110 ? "end" : intendedX < x0 + 60 ? "start" : "middle";

  // The two minor strips sit side by side when there is room, each on its own axis.
  const minor = wide ? Math.floor((width - 32) / 2) : width;
  const m1 = minor - 10;
  const M = (dollars: number) => x0 + clamp(dollars / moneyMax, 0, 1) * (m1 - x0);
  const fixedX = M(result.fixed_program_cost);
  const totalX = M(result.program_resource_requirement);
  const moneyTicks = ticks(moneyMax, 2);
  const totalInside = totalX > minor - 118;

  const monthsMax = axisStop(Math.max(scenario.baseline_window_months, scenario.alternative_window_months, scenario.horizon_months) * 1.1, [6, 12, 18, 24, 36, 48, 72]);
  const T = (months: number) => x0 + clamp(months / monthsMax, 0, 1) * (m1 - x0);
  const baseline = figureFromAssumption("baseline_window_months", scenario);
  const planning = figureFromAssumption("alternative_window_months", scenario);
  const horizon = figureFromAssumption("horizon_months", scenario);
  const monthTicks = ticks(monthsMax, monthsMax % 6 === 0 ? Math.min(3, monthsMax / 6) : 3);

  const follows = (key: ResultKey) => (
    <div className={key === "capacity_gap" && over ? "follows is-over" : "follows"}>
      <Figure figure={figureFromResult(key, scenario, result)} />
    </div>
  );

  return (
    <>
    <div className={`plan plan-pin${dragging ? " is-dragging" : ""}`} ref={ref}>
      <svg ref={svg} className="plan-people" width={width} height={axisY + 22} viewBox={`0 0 ${width} ${axisY + 22}`} role="img"
        aria-label={`Plan to scale: ${eligible.valueText} eligible, ${formatResult("intended_reach", result)} intended, ${formatResult("reached_participants", result)} served, capacity ${capacity.valueText}, ${formatResult("capacity_gap", result)} over capacity.`}>
        <rect className="plan-eligible" x={x0} y={top} width={Math.max(0, eligibleX - x0)} height={bottom - top} />
        <rect className="plan-served" x={x0} y={top} width={Math.max(0, servedX - x0)} height={bottom - top} />
        {over && <rect className="plan-over" x={capacityX} y={top} width={Math.max(0, overWidth)} height={bottom - top} fill="url(#tri-hatch-over)" />}
        {over && <rect className="plan-over-edge" x={capacityX} y={top} width={Math.max(0, overWidth)} height={bottom - top} />}
        {servedX - x0 > 124 && (
          <text className="plan-on-solid" x={x0 + 12} y={top + 28}>
            <tspan {...resultMark("reached_participants", result.reached_participants)}>{formatResult("reached_participants", result)}</tspan> served
          </text>
        )}
        {over && (
          <text className="plan-label plan-label-over" y={top + 28}
            x={overWidth > 168 ? capacityX + 12 : intendedX < width - 190 ? intendedX + 12 : capacityX - 14}
            textAnchor={overWidth > 168 || intendedX < width - 190 ? "start" : "end"}>
            <tspan {...resultMark("capacity_gap", result.capacity_gap)}>{formatResult("capacity_gap", result)}</tspan> over capacity
          </text>
        )}
        <text className="plan-label" x={eligibleInside ? eligibleX - 14 : eligibleX + 12} y={bottom - 12} textAnchor={eligibleInside ? "end" : "start"} {...figureMark(eligible)}>
          eligible <tspan {...valueMark(eligible)}>{eligible.valueText}</tspan>
        </text>
        <g {...grip("eligible")}>
          <rect className="handle-hit" x={eligibleX - 18} y={top} width={36} height={bottom - top} />
          <rect className="handle-knob" x={eligibleX - 4.5} y={(top + bottom) / 2 - 18} width={9} height={36} rx={2} />
        </g>
        <g {...grip("reach")}>
          <rect className="handle-hit" x={intendedX - 20} y={bottom - 8} width={40} height={36} />
          <path className="handle-flag" d={`M${intendedX} ${bottom + 2} l-9 15 h18 Z`} />
        </g>
        <text className="plan-label" x={clamp(intendedX, x0 + 4, x1 - 4)} y={bottom + 34} textAnchor={reachAnchor} {...figureMark(reach)}>
          reach <tspan {...valueMark(reach)}>{reach.valueText}</tspan>
        </text>
        <g {...grip("capacity")}>
          <rect className="handle-hit" x={capacityX - 24} y={4} width={48} height={bottom + 6} />
          <line className="plan-capacity-halo" x1={capacityX} x2={capacityX} y1={36} y2={bottom + 10} />
          <line className="plan-capacity" x1={capacityX} x2={capacityX} y1={30} y2={bottom + 10} />
          <rect className="handle-tab" x={capacityX - 12} y={10} width={24} height={26} rx={3} />
          <path className="handle-ridges" d={`M${capacityX - 4} 17 v12 M${capacityX} 17 v12 M${capacityX + 4} 17 v12`} />
          <path className="handle-arrows" d={`M${capacityX - 17} 18 l-6 5 l6 5 Z M${capacityX + 17} 18 l6 5 l-6 5 Z`} />
        </g>
        <text className="plan-label plan-label-capacity" x={capacityLabelEnd ? capacityX - 30 : capacityX + 30} y={28} textAnchor={capacityLabelEnd ? "end" : "start"} {...figureMark(capacity)}>
          capacity <tspan {...valueMark(capacity)}>{capacity.valueText}</tspan>
        </text>
        <line className="axis" x1={x0} x2={x1} y1={axisY} y2={axisY} />
        <text className="axis-text" x={x1} y={axisY - 6} textAnchor="end">people</text>
        {peopleTicks.map((tick, index) => (
          <g key={tick}>
            <line className="axis" x1={X(tick)} x2={X(tick)} y1={axisY} y2={axisY + 5} />
            {(width >= 440 || index === 0 || index === peopleTicks.length - 1) && (
              <text className="axis-text" x={X(tick)} y={axisY + 18} textAnchor={index === 0 ? "start" : index === peopleTicks.length - 1 ? "end" : "middle"}>{whole.format(tick)}</text>
            )}
          </g>
        ))}
      </svg>
      <div className="plan-legend">
        <ul className="plan-key" aria-hidden="true">
          <li><svg viewBox="0 0 22 12"><rect className="plan-eligible" x="1" y="1" width="20" height="10" /></svg>eligible</li>
          <li><svg viewBox="0 0 22 12"><rect className="plan-served" x="1" y="1" width="20" height="10" /></svg>served</li>
          <li><svg viewBox="0 0 22 12"><rect className="plan-over-edge" x="1" y="1" width="20" height="10" /><rect x="1" y="1" width="20" height="10" fill="url(#tri-hatch-over)" /></svg>intended but over capacity</li>
        </ul>
        <p className="plan-hint">Drag the capacity line. The reach and eligible edges move too.</p>
      </div>
      <div className="plan-follows" aria-live="polite">
        {follows("intended_reach")}
        {follows("reached_participants")}
        {follows("capacity_gap")}
      </div>
    </div>

      <div className="plan plan-minor">
        <div className="plan-strip">
          <svg className="plan-money" width={minor} height={58} viewBox={`0 0 ${minor} 58`} role="img"
            aria-label={`Resource requirement to scale: ${formatResult("fixed_program_cost", result)} fixed and ${formatResult("variable_program_cost", result)} that grows with participants.`}>
            <rect className="plan-served" x={fixedX} y={6} width={Math.max(0, totalX - fixedX)} height={24} />
            <rect className="plan-eligible" x={x0} y={6} width={Math.max(0, fixedX - x0)} height={24} />
            <text className={totalInside ? "plan-on-solid" : "plan-label plan-label-result"} x={totalInside ? totalX - 10 : totalX + 10} y={23} textAnchor={totalInside ? "end" : "start"}>
              = <tspan {...resultMark("program_resource_requirement", result.program_resource_requirement)}>{formatResult("program_resource_requirement", result)}</tspan>
            </text>
            <line className="axis" x1={x0} x2={m1} y1={38} y2={38} />
            {moneyTicks.map((tick, index) => (
              <g key={tick}>
                <line className="axis" x1={M(tick)} x2={M(tick)} y1={38} y2={43} />
                <text className="axis-text" x={M(tick)} y={55} textAnchor={index === 0 ? "start" : index === moneyTicks.length - 1 ? "end" : "middle"}>{compactMoney.format(tick)}</text>
              </g>
            ))}
          </svg>
          <div className="follows">
            <Figure figure={figureFromResult("program_resource_requirement", scenario, result)} />
            <p className="follows-split">
              <span className="num" {...resultMark("fixed_program_cost", result.fixed_program_cost)}>{formatResult("fixed_program_cost", result)}</span> fixed (outlined) and{" "}
              <span className="num" {...resultMark("variable_program_cost", result.variable_program_cost)}>{formatResult("variable_program_cost", result)}</span> that grows with participants (solid)
            </p>
          </div>
        </div>
        <div className="plan-strip">
          <svg className="plan-time" width={minor} height={58} viewBox={`0 0 ${minor} 58`} role="img"
            aria-label={`Recognition to referral: ${baseline.valueText} months assumed today, ${planning.valueText} months in the plan, over a ${horizon.valueText}-month horizon.`}>
            <rect className="plan-eligible" x={x0} y={4} width={Math.max(0, T(scenario.baseline_window_months) - x0)} height={12} />
            <rect className="plan-intended" x={x0} y={19} width={Math.max(0, T(scenario.alternative_window_months) - x0)} height={12} fill="url(#tri-hatch-pencil)" />
            <line className="plan-horizon" x1={T(scenario.horizon_months)} x2={T(scenario.horizon_months)} y1={0} y2={38} />
            <line className="axis" x1={x0} x2={m1} y1={38} y2={38} />
            {monthTicks.map((tick, index) => (
              <g key={tick}>
                <line className="axis" x1={T(tick)} x2={T(tick)} y1={38} y2={43} />
                <text className="axis-text" x={T(tick)} y={55} textAnchor={index === 0 ? "start" : index === monthTicks.length - 1 ? "end" : "middle"}>
                  {whole.format(tick)}{index === monthTicks.length - 1 ? " months" : ""}
                </text>
              </g>
            ))}
          </svg>
          <div className="follows">
            <Figure figure={figureFromResult("difference_person_months", scenario, result)} />
            <p className="follows-split">
              Recognition to referral, all assumed: <span {...figureMark(baseline)}><span className="num" {...valueMark(baseline)}>{baseline.valueText}</span> months today (outlined)</span>,{" "}
              <span {...figureMark(planning)}><span className="num" {...valueMark(planning)}>{planning.valueText}</span> in the plan (hatched)</span>,{" "}
              <span {...figureMark(horizon)}>horizon <span className="num" {...valueMark(horizon)}>{horizon.valueText}</span> (line)</span>
            </p>
          </div>
        </div>
      </div>
    </>
  );
}

interface MiniStripProps {
  readonly eligible: number;
  readonly intended: number;
  readonly served: number;
  readonly capacity: number;
  readonly axisMax: number;
  readonly label: string;
}

/** A small copy of the people strip, for reading several drafts or test values against one another. */
export function MiniStrip({ eligible, intended, served, capacity, axisMax, label }: MiniStripProps) {
  const width = 200;
  const X = (people: number) => 2 + clamp(people / axisMax, 0, 1) * (width - 4);
  return (
    <svg className="mini" viewBox={`0 0 ${width} 22`} role="img" aria-label={label}>
      <rect className="plan-eligible" x={2} y={3} width={Math.max(0, X(eligible) - 2)} height={16} />
      <rect className="plan-served" x={2} y={3} width={Math.max(0, X(served) - 2)} height={16} />
      {intended > capacity && <rect className="plan-over" x={X(capacity)} y={3} width={Math.max(0, X(intended) - X(capacity))} height={16} fill="url(#tri-hatch-over)" />}
      {intended > capacity && <rect className="plan-over-edge" x={X(capacity)} y={3} width={Math.max(0, X(intended) - X(capacity))} height={16} />}
      <line className="plan-capacity" x1={X(capacity)} x2={X(capacity)} y1={0} y2={22} />
    </svg>
  );
}
