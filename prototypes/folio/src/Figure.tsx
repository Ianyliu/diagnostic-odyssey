/**
 * Folio's one figure component. Every number in the document passes through here, so a figure can
 * never be printed without its class, its range and the qualification that belongs next to it.
 *
 *   printed            reviewed national evidence, range in the same breath
 *   printed + stamp    reviewed local context
 *   hollow             published but not reviewed
 *   pen                an assumption (the editable form lives in chapters/PenField.tsx)
 *   "=" + pen          arithmetic on the assumptions
 *   empty bracket      not measured
 */
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { figureMark, negationScope, qualifierMark, uncertaintyMark, valueMark, type FigureModel } from "@kit";
import { useWorkspace } from "./workspace.tsx";

type Form = "prose" | "table";

/**
 * The shortest faithful wording of each qualification for running text: [first mention, when the same
 * passage has just said it]. Tables and the margin record always print the kit's full wording.
 */
const INLINE: Readonly<Record<string, readonly [string, string]>> = {
  "all causes, not the cost of Long COVID": ["all causes, not the cost of Long COVID", "all causes"],
  "already inside total spending; do not add": ["already inside the total, do not add", "inside the total, do not add"],
  "all causes, not visits caused by Long COVID": ["all causes, not visits caused by Long COVID", "all causes"],
  "annualized hours; time, not dollars": ["time, not dollars", "time, not dollars"],
  "among respondents who answered yes or no": ["of those who answered yes or no", "of those who answered"],
  "a screening measure, not a diagnosis": ["a screen, not a diagnosis", "a screen"],
  "survey-weighted national estimate, not a local count": ["a national estimate, not a local count", "national, not local"],
  "share of the state's population, not of people with Long COVID": ["of the state's population", "of the state's population"],
  "access context, not Long COVID prevalence or cost": ["access context, not Long COVID", "access context"],
  "a requirement, not a saving or return": ["a requirement, not a saving", "a requirement, not a saving"]
};

function qualifierWords(figure: FigureModel, form: Form, again: boolean): string {
  if (form === "table") return figure.qualifiers.join("; ");
  return figure.qualifiers.map(text => INLINE[text]?.[again ? 1 : 0] ?? text).join("; ");
}

/** The range or margin in words, always containing the kit's own text. */
export function uncertaintyWords(figure: FigureModel, form: Form): string | null {
  const uncertainty = figure.uncertainty;
  if (!uncertainty) return null;
  if (figure.figureClass === "reviewed-local") {
    return form === "prose" ? `${uncertainty.text}, ${uncertainty.label}` : uncertainty.text;
  }
  return form === "prose" ? `${uncertainty.label} ${uncertainty.proseText}` : `${uncertainty.label} ${uncertainty.text}`;
}

/** A drawn range: a hairline track, the interval, its two ends and the estimate. Geometry in attributes only. */
export function RangeBar({ figure, min = 0, max }: { figure: FigureModel; min?: number; max?: number }) {
  const uncertainty = figure.uncertainty;
  if (!uncertainty || uncertainty.low === null || uncertainty.high === null || typeof figure.raw !== "number") return null;
  const top = max ?? (figure.unit === "proportion" ? 1 : figure.unit === "percent" ? 100 : uncertainty.high * 1.2);
  const span = top - min || 1;
  const x = (value: number) => 4 + Math.max(0, Math.min(1, (value - min) / span)) * 232;
  const low = x(uncertainty.low);
  const high = x(uncertainty.high);
  return (
    <svg className="range" viewBox="0 0 240 16" role="img" aria-label={`${uncertainty.label}: ${uncertainty.text}`}>
      <line className="range-track" x1="4" y1="8" x2="236" y2="8" />
      <line className="range-span" x1={low} y1="8" x2={high} y2="8" />
      <line className="range-end" x1={low} y1="2" x2={low} y2="14" />
      <line className="range-end" x1={high} y1="2" x2={high} y2="14" />
      <circle className="range-point" cx={x(figure.raw)} cy="8" r="4.6" />
    </svg>
  );
}

/** Something nobody has measured: an empty bracket, never a number. */
export function Blank({ id, children }: { id: string; children?: ReactNode }) {
  return (
    <span className="blank" data-do-class="missing" data-do-id={id}>
      <span className="blank-mark" aria-hidden="true">[<span className="blank-space" />]</span>
      <span className="visually-hidden">not measured</span>
      {children ? <span className="blank-words"> {children}</span> : null}
    </span>
  );
}

interface FigureProps {
  readonly figure: FigureModel;
  /** Words that sit between the value and its parenthesis, for example a count noun. */
  readonly noun?: ReactNode;
  readonly form?: Form;
  /** Drop the parenthesis. Honoured only for assumptions and results, whose form already says what they are. */
  readonly bare?: boolean;
  /** The same passage has just stated this qualification in full, so the short form is enough here. */
  readonly again?: boolean;
}

/** A figure set in running text or a list. */
export function Figure({ figure, noun, form = "prose", bare = false, again = false }: FigureProps) {
  const { pinned, pin } = useWorkspace();
  if (figure.figureClass === "missing") return <Blank id={figure.id}>{figure.qualifiers[0]}</Blank>;

  const reviewed = figure.figureClass === "reviewed-national" || figure.figureClass === "reviewed-local";
  const range = uncertaintyWords(figure, form);
  const showTail = (reviewed || !bare) && (range !== null || figure.qualifiers.length > 0);
  const isPinned = pinned === figure.id;
  const onKeyDown = (event: KeyboardEvent<HTMLSpanElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pin(figure.id);
    }
  };
  const interactive = reviewed
    ? { role: "button", tabIndex: 0, "aria-expanded": isPinned, title: "Show what this figure covers", onClick: () => pin(figure.id), onKeyDown }
    : {};

  return (
    <span className={`fig fig-${figure.figureClass}${isPinned ? " is-pinned" : ""}`} {...figureMark(figure)}>
      {figure.figureClass === "reviewed-local" ? <abbr className="fig-stamp" title="West Virginia">WV</abbr> : null}
      {figure.figureClass === "scenario-result" ? (
        <>
          <span className="fig-equals" aria-hidden="true">=</span>
          <span className="visually-hidden">calculated: </span>
        </>
      ) : null}
      <span className="fig-value" {...valueMark(figure)} {...interactive}>{form === "prose" ? figure.proseText : figure.valueText}</span>
      {noun ? <> {noun}</> : null}
      {showTail ? (
        <span className="fig-tail">
          {" ("}
          {range !== null ? <span {...uncertaintyMark()}>{range}</span> : null}
          {range !== null && figure.qualifiers.length > 0 ? "; " : null}
          {figure.qualifiers.length > 0 ? <span {...qualifierMark()}>{qualifierWords(figure, form, again)}</span> : null}
          {")"}
        </span>
      ) : null}
    </span>
  );
}

/**
 * The full record of a figure, shown in the margin when the figure is chosen. What the figure does
 * not mean comes first after the number, because that is the reason to open the record; when it
 * opens, the whole record is brought into view without moving the paragraph out of it.
 */
export function FigureRecord({ figure, onClose }: { figure: FigureModel; onClose?: () => void }) {
  const range = uncertaintyWords(figure, "table");
  const record = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = record.current;
    if (!node) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const available = window.innerHeight - 72;
    // A record taller than the screen starts at its top; otherwise the smallest scroll that shows all of it.
    void node.scrollIntoView({ block: node.getBoundingClientRect().height > available ? "start" : "nearest", behavior: calm ? "auto" : "smooth" });
  }, [figure.id]);
  return (
    <div ref={record} role="note" className={`record record-${figure.figureClass}`} aria-label={`About this figure: ${figure.label}`} {...figureMark(figure)}>
      <p className="record-title">{figure.label}</p>
      <p className="record-value">
        {figure.figureClass === "reviewed-local" ? <abbr className="fig-stamp" title="West Virginia">WV</abbr> : null}
        <span className="record-number" {...valueMark(figure)}>{figure.valueText}</span>
        {range !== null ? <span className="record-range" {...uncertaintyMark()}>{range}</span> : null}
      </p>
      <RangeBar figure={figure} />
      {figure.qualifiers.length > 0 ? <p className="record-qualifier" {...qualifierMark()}>{figure.qualifiers.join("; ")}</p> : null}
      {figure.prohibited.length > 0 ? (
        <div className="record-not" {...negationScope()}>
          <p className="record-heading">It does not mean</p>
          <ul>
            {figure.prohibited.map(reading => <li key={reading}>{reading}</li>)}
          </ul>
        </div>
      ) : null}
      <dl className="record-facts">
        <dt>Describes</dt>
        <dd>{figure.population}</dd>
        {figure.boundary ? (
          <>
            <dt>Covers</dt>
            <dd>{figure.boundary}</dd>
          </>
        ) : null}
        <dt>Period</dt>
        <dd>{figure.period}</dd>
        <dt>Read it as</dt>
        <dd>{figure.allowed}</dd>
      </dl>
      {figure.limitations.length > 0 ? (
        <div className="record-limits" {...negationScope()}>
          <p className="record-heading">Limits the source states</p>
          <ul>
            {figure.limitations.map(limit => <li key={limit}>{limit}</li>)}
          </ul>
        </div>
      ) : null}
      <p className="record-source">Source {figure.sourceRef}. Artifact {figure.artifactVersion}.</p>
      {onClose ? <button type="button" className="link-button" onClick={onClose}>Close this note</button> : null}
    </div>
  );
}

interface FigureRowProps {
  readonly figure: FigureModel;
  readonly label: ReactNode;
  /** Cells placed before the label, for example a "cite" checkbox. */
  readonly lead?: ReactNode;
  readonly nested?: boolean;
  /** Shared axis for rows of the same unit; omit to draw no range. */
  readonly scale?: { readonly min: number; readonly max: number } | null;
  readonly drawRange?: boolean;
  /** Makes the label a button that opens the figure's record. */
  readonly onChoose?: () => void;
  readonly chosen?: boolean;
}

/** A figure as one table row: value, range in words, range drawn, and its qualification. */
export function FigureRow({ figure, label, lead, nested = false, scale = null, drawRange = true, onChoose, chosen = false }: FigureRowProps) {
  const range = uncertaintyWords(figure, "table");
  return (
    <tr className={`frow frow-${figure.figureClass}${nested ? " is-nested" : ""}${chosen ? " is-chosen" : ""}`} {...figureMark(figure)}>
      {lead}
      <th scope="row">
        {onChoose ? (
          <button type="button" className="row-button" aria-expanded={chosen} onClick={onChoose}>{label}</button>
        ) : (
          label
        )}
      </th>
      <td className="frow-value">
        {figure.figureClass === "missing" ? (
          <span className="blank-mark" aria-label="not measured">[<span className="blank-space" />]</span>
        ) : (
          <>
            {figure.figureClass === "reviewed-local" ? <abbr className="fig-stamp" title="West Virginia">WV</abbr> : null}
            <span className="frow-number" {...valueMark(figure)}>{figure.valueText}</span>
          </>
        )}
      </td>
      <td className="frow-range">{range !== null ? <span {...uncertaintyMark()}>{range}</span> : null}</td>
      {drawRange ? <td className="frow-drawn">{scale ? <RangeBar figure={figure} min={scale.min} max={scale.max} /> : null}</td> : null}
      <td className="frow-note">{figure.qualifiers.length > 0 ? <span {...qualifierMark()}>{figure.qualifiers.join("; ")}</span> : null}</td>
    </tr>
  );
}
