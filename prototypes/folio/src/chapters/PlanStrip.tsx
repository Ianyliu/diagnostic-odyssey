import { figureFromAssumption, figureFromResult, type Scenario, type ScenarioResult } from "@kit";
import { Figure } from "../Figure.tsx";

/**
 * The plan drawn once, to scale, on a single axis of people: who could be eligible (outline), who the
 * plan intends to reach (hatched), who is served (solid), the capacity mark, and anyone beyond it.
 * Geometry is in SVG attributes only.
 */
export function PlanStrip({ scenario, result }: { scenario: Scenario; result: ScenarioResult }) {
  const capacity = Math.max(0, Math.round(scenario.capacity));
  const top = Math.max(scenario.eligible_population, capacity, result.intended_reach, 1) * 1.04;
  const x = (people: number) => 6 + (Math.max(0, people) / top) * 628;
  const capacityX = x(capacity);
  return (
    <figure className="strip">
      <svg viewBox="0 0 640 78" className="strip-drawing" role="img" aria-labelledby="strip-caption" preserveAspectRatio="xMidYMid meet">
        <defs>
          <pattern id="folio-pen-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="7" className="strip-hatch" />
          </pattern>
          <pattern id="folio-over-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <line x1="0" y1="0" x2="0" y2="6" className="strip-hatch-over" />
          </pattern>
        </defs>
        <rect x="6" y="26" width={x(scenario.eligible_population) - 6} height="34" className="strip-eligible" />
        <rect x="6" y="26" width={x(result.intended_reach) - 6} height="34" fill="url(#folio-pen-hatch)" className="strip-intended" />
        <rect x="6" y="26" width={x(result.reached_participants) - 6} height="34" className="strip-served" />
        {result.capacity_gap > 0 ? (
          <rect x={capacityX} y="26" width={Math.max(0, x(result.intended_reach) - capacityX)} height="34" fill="url(#folio-over-hatch)" className="strip-over" />
        ) : null}
        <line x1={capacityX} y1="12" x2={capacityX} y2="68" className="strip-capacity" />
        <text x={capacityX} y="8" className="strip-label" textAnchor={capacityX > 560 ? "end" : capacityX < 80 ? "start" : "middle"}>room for this many</text>
        <line x1="6" y1="68" x2="634" y2="68" className="strip-axis" />
        <line x1="6" y1="64" x2="6" y2="72" className="strip-axis" />
      </svg>
      <figcaption id="strip-caption" className="strip-caption">
        Drawn to scale, in people. Outline: <Figure figure={figureFromAssumption("eligible_population", scenario)} bare /> who could be eligible.
        Hatched: <Figure figure={figureFromResult("intended_reach", scenario, result)} bare /> the plan intends to reach. Solid:{" "}
        <Figure figure={figureFromResult("reached_participants", scenario, result)} bare /> served. The upright line is room for{" "}
        <Figure figure={figureFromAssumption("capacity", scenario)} bare />
        {result.capacity_gap > 0 ? (
          <>
            ; beyond it, <Figure figure={figureFromResult("capacity_gap", scenario, result)} bare /> are over capacity
          </>
        ) : null}
        .
      </figcaption>
    </figure>
  );
}
