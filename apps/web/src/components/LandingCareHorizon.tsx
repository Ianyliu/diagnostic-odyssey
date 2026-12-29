import "./LandingCareHorizon.css";

/** One lane per kind of input, in reading order. The curves keep that order from start to end and never meet. */
const LANES = [
  { id: "evidence", from: 40, to: 74, label: "Known: national evidence" },
  { id: "context", from: 72, to: 90, label: "Known: local conditions" },
  { id: "assumption", from: 104, to: 106, label: "Assumed: your pilot inputs" },
  { id: "gap", from: 136, to: 122, label: "Unknown: what to ask for next" }
] as const;

const lanePath = (from: number, to: number) =>
  `M 16 ${from} C 210 ${from - 30}, 390 ${from + 34}, 580 ${from + 4} S 770 ${to}, 848 ${to}`;

/**
 * The opening figure and the product's one visual idea: what is known, assumed and unknown travels side
 * by side and arrives in the Planning Brief as separate lines. Solid is known, dashed is assumed, dotted
 * is unknown. Decorative SVG; the opening animation is CSS only and can be interrupted.
 */
export function LandingCareHorizon() {
  return (
    <div className="atlas-care-horizon" aria-hidden="true">
      <svg
        className="atlas-horizon-svg"
        viewBox="12 17 934 140"
        preserveAspectRatio="xMidYMid meet"
        focusable="false"
      >
        {LANES.map(lane => (
          // Only the solid lanes are drawn on: a normalised path length would stretch the dashes into a solid line.
          <path
            key={lane.id}
            d={lanePath(lane.from, lane.to)}
            {...(lane.id === "evidence" || lane.id === "context" ? { pathLength: 1 } : {})}
            fill="none"
            className={`horizon-ribbon horizon-ribbon-${lane.id}`}
            strokeWidth="4"
            strokeLinecap="round"
          />
        ))}
        <g className="horizon-brief-mark">
          <path
            d="M 866 50 H 908 L 930 72 V 140 A 6 6 0 0 1 924 146 H 866 A 6 6 0 0 1 860 140 V 56 A 6 6 0 0 1 866 50 Z"
            pathLength={1}
            className="horizon-brief-outline"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M 908 50 V 72 H 930" fill="none" className="horizon-brief-fold" strokeWidth="1.6" strokeLinejoin="round" />
          {LANES.map(lane => (
            <line
              key={lane.id}
              x1="873"
              x2="916"
              y1={lane.to + 6}
              y2={lane.to + 6}
              className={`horizon-brief-rule is-${lane.id}`}
              strokeWidth="3"
              strokeLinecap="round"
            />
          ))}
        </g>
      </svg>

      <div className="atlas-horizon-legend">
        {LANES.map(lane => (
          <span key={lane.id} className={`is-${lane.id}`}><i />{lane.label}</span>
        ))}
      </div>
    </div>
  );
}
