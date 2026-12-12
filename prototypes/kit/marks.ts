/**
 * DOM marks that make the evidence classes testable. Spread the returned attributes on the element
 * that shows a figure. The parity check reads them; they carry no styling.
 *
 *   <span {...figureMark(figure)}>
 *     <span {...valueMark(figure)}>{figure.valueText}</span>
 *     <span {...uncertaintyMark()}>{figure.uncertainty.text}</span>
 *   </span>
 */
import type { PilotNumericField } from "../../apps/web/src/data/pilotInputDraft.ts";
import type { FigureModel, ResultKey } from "./figure.ts";

export type MarkAttributes = Readonly<Record<`data-do-${string}`, string>>;

/** On the root of a figure: its class and identity. */
export function figureMark(figure: FigureModel): MarkAttributes {
  return { "data-do-class": figure.figureClass, "data-do-id": figure.id };
}

/** On the element whose text is the value. `data-do-raw` carries the unformatted number for exact comparison. */
export function valueMark(figure: FigureModel): MarkAttributes {
  return { "data-do-part": "value", "data-do-raw": figure.raw === null ? "" : String(figure.raw) };
}

/** On the element whose text is the interval or margin of error. */
export function uncertaintyMark(): MarkAttributes {
  return { "data-do-part": "uncertainty" };
}

/** On the element that prints a figure's short qualifications. */
export function qualifierMark(): MarkAttributes {
  return { "data-do-part": "qualifier" };
}

/**
 * On a native form control that edits a planning input (every drag handle is mirrored by one).
 * `scale` is what the control's value is multiplied by relative to the scenario field: 100 when a
 * reach control works in percent, 1 otherwise. The parity check uses it to drive the control.
 */
export function inputMark(field: PilotNumericField, scale = 1): MarkAttributes {
  return { "data-do-input": field, "data-do-scale": String(scale) };
}

/** On the control that downloads the brief's JSON companion. */
export function exportJsonMark(): MarkAttributes {
  return { "data-do-action": "export-json" };
}

/** On the element showing an engine output outside a full figure, for example inside a sentence. */
export function resultMark(key: ResultKey, raw: number): MarkAttributes {
  return { "data-do-class": "scenario-result", "data-do-id": key, "data-do-part": "value", "data-do-raw": String(raw) };
}

/**
 * On a container that lists things a figure does not mean (for example "not savings, ROI or causal benefit").
 * The claim-language scan accepts claim words only inside such a container or after an explicit negation.
 */
export function negationScope(): MarkAttributes {
  return { "data-do-negation-scope": "true" };
}
