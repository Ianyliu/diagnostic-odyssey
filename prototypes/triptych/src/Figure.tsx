import type { ReactNode } from "react";
import { figureMark, qualifierMark, uncertaintyMark, valueMark, type FigureModel } from "@kit";
import { clamp, type Scale } from "./scales";

/** "27.5 hours/person/year" is set as a numeral and a quieter unit; the text stays the kit's string. */
function ValueText({ text }: { text: string }) {
  const space = text.indexOf(" ");
  if (space < 0) return <>{text}</>;
  return <>{text.slice(0, space)} <span className="fig-unit">{text.slice(space + 1)}</span></>;
}

/** A published range drawn at once beside its number: track, end ticks and a dot at the estimate. */
export function RangeMark({ figure, scale }: { figure: FigureModel; scale: Scale | null }) {
  const uncertainty = figure.uncertainty;
  if (!uncertainty || !scale || uncertainty.low === null || uncertainty.high === null || typeof figure.raw !== "number") return null;
  const width = 132;
  const x = (value: number) => 4 + clamp((value - scale.min) / (scale.max - scale.min), 0, 1) * (width - 8);
  return (
    <svg className="range" viewBox={`0 0 ${width} 16`} role="img" aria-label={`${uncertainty.label} ${uncertainty.proseText}`}>
      <line className="range-track" x1={4} x2={width - 4} y1={8} y2={8} />
      <line className="range-span" x1={x(uncertainty.low)} x2={x(uncertainty.high)} y1={8} y2={8} />
      <line className="range-tick" x1={x(uncertainty.low)} x2={x(uncertainty.low)} y1={3} y2={13} />
      <line className="range-tick" x1={x(uncertainty.high)} x2={x(uncertainty.high)} y1={3} y2={13} />
      <circle className="range-dot" cx={x(figure.raw)} cy={8} r={3.2} />
    </svg>
  );
}

/** An empty bracket: something nobody has measured. It is never a number. */
export function Bracket({ wide = false }: { wide?: boolean }) {
  const width = wide ? 96 : 56;
  return (
    <svg className="bracket" viewBox={`0 0 ${width} 24`} aria-hidden="true">
      <path d={`M8 2 H2 V22 H8 M${width - 8} 2 H${width - 2} V22 H${width - 8}`} />
    </svg>
  );
}

interface FigureProps {
  readonly figure: FigureModel;
  /** Headline figures are set large; ledger figures are the working size. */
  readonly size?: "headline" | "ledger";
  /** Replaces the artifact's label with plainer words. The number and its qualification are unchanged. */
  readonly label?: ReactNode;
  readonly scale?: Scale | null;
  /** Shown under the words: a record toggle, a cite control, an "ask" control. */
  readonly children?: ReactNode;
  readonly nested?: boolean;
}

/**
 * The one figure unit. Its form is its evidence class:
 * reviewed national  ink numeral with its range drawn beside it
 * reviewed local     the same, led by a place stamp
 * candidate          hollow numeral, "not reviewed"
 * assumption         pencil numeral on a writing line
 * calculated         "=" then a pencil numeral with its formula
 * missing            an empty bracket
 */
export function Figure({ figure, size = "ledger", label, scale = null, children, nested = false }: FigureProps) {
  const cls = figure.figureClass;
  const words = label ?? figure.label;
  const className = `fig fig-${cls} fig-${size}${nested ? " fig-nested" : ""}`;

  if (cls === "missing") {
    return (
      <div className={className} {...figureMark(figure)}>
        <div className="fig-num"><Bracket /></div>
        <div className="fig-words">
          <span className="fig-label">{words}</span>
          <span className="fig-qual" {...qualifierMark()}>{figure.qualifiers.join("; ")}</span>
          {children}
        </div>
      </div>
    );
  }

  if (cls === "scenario-result") {
    return (
      <div className={className} {...figureMark(figure)}>
        <div className="fig-num">
          <span className="fig-equals" aria-hidden="true">=</span>
          <span className="num" {...valueMark(figure)}><ValueText text={figure.valueText} /></span>
        </div>
        <div className="fig-words">
          <span className="fig-label">{words}</span>
          {figure.boundary && <span className="fig-formula">{figure.boundary}</span>}
          <span className="fig-qual" {...qualifierMark()}>{figure.qualifiers.join("; ")}</span>
          {children}
        </div>
      </div>
    );
  }

  if (cls === "assumption") {
    return (
      <div className={className} {...figureMark(figure)}>
        <div className="fig-num"><span className="num" {...valueMark(figure)}><ValueText text={figure.valueText} /></span></div>
        <div className="fig-words">
          <span className="fig-label">{words}</span>
          <span className="fig-qual" {...qualifierMark()}>{figure.qualifiers.join("; ")}</span>
          {children}
        </div>
      </div>
    );
  }

  const stamp = cls === "reviewed-local" ? "WV" : null;
  const hasRange = figure.uncertainty !== null;
  return (
    <div className={`${className}${hasRange ? "" : " fig-norange"}`} {...figureMark(figure)}>
      <div className="fig-num">
        {nested && <span className="fig-ofwhich">of which</span>}
        {stamp && <span className="fig-stamp" aria-label="West Virginia">{stamp}</span>}
        <span className="num" {...valueMark(figure)}><ValueText text={figure.valueText} /></span>
      </div>
      {figure.uncertainty && (
        <div className="fig-range">
          {cls !== "candidate-unreviewed" && <RangeMark figure={figure} scale={scale} />}
          <span className="range-text">
            <span {...uncertaintyMark()}>{figure.uncertainty.text}</span>
            <span className="range-label"> {figure.uncertainty.label}</span>
          </span>
        </div>
      )}
      <div className="fig-words">
        <span className="fig-label">{words}</span>
        <span className="fig-qual" {...qualifierMark()}>{figure.qualifiers.join("; ")}</span>
      </div>
      {children && <div className="fig-actions">{children}</div>}
    </div>
  );
}
