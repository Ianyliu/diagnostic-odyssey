import { Fragment, useState } from "react";
import { citeAllLocal, citeNoLocal, LOCAL_GROUP_NAMES, setLocalCited, type LocalFigure } from "@kit";
import { FigureRecord, FigureRow } from "../Figure.tsx";
import { useWorkspace } from "../workspace.tsx";

const GROUPS: readonly LocalFigure["group"][] = ["primary-care", "mental-health", "census"];

export function LocalTable() {
  const { local, state, evidence, update } = useWorkspace();
  const [open, setOpen] = useState<string | null>(null);
  const cited = new Set(state.localSelection.indicatorIds);
  const place = evidence.local.geography.geography_name;
  return (
    <div className="plate-table">
      <p className="plate-lede">
        Every reviewed indicator for {place}. All of them describe access to care across the state; none measures Long COVID. Cited indicators
        are carried into the brief.
      </p>
      <p className="plate-tools">
        <span className="plate-count" aria-live="polite">{cited.size} of {local.length} cited in the brief.</span>
        <button type="button" className="link-button" onClick={() => update(current => citeAllLocal(current, evidence))}>Cite all</button>
        <button type="button" className="link-button" onClick={() => update(current => citeNoLocal(current, evidence))}>Cite none</button>
      </p>
      <table className="ftable ftable-local">
        <thead>
          <tr>
            <th scope="col">Cite</th>
            <th scope="col">Indicator</th>
            <th scope="col" className="frow-value">Value</th>
            <th scope="col">Margin</th>
            <th scope="col">Read it as</th>
          </tr>
        </thead>
        {GROUPS.map(group => (
          <tbody key={group}>
            <tr className="ftable-group">
              <th colSpan={5} scope="colgroup">{LOCAL_GROUP_NAMES[group]}</th>
            </tr>
            {local.filter(entry => entry.group === group).map(entry => (
              <Fragment key={entry.figure.id}>
                <FigureRow
                  figure={entry.figure}
                  label={entry.figure.label}
                  drawRange={false}
                  onChoose={() => setOpen(current => (current === entry.figure.id ? null : entry.figure.id))}
                  chosen={open === entry.figure.id}
                  lead={
                    <td className="frow-cite">
                      <input
                        type="checkbox"
                        aria-label={`Cite in the brief: ${entry.figure.label}`}
                        checked={cited.has(entry.figure.id)}
                        disabled={!entry.figure.citable}
                        onChange={event => {
                          const next = event.target.checked;
                          update(current => setLocalCited(current, evidence, entry.figure.id, next));
                        }}
                      />
                    </td>
                  }
                />
                {open === entry.figure.id ? (
                  <tr className="ftable-detail">
                    <td colSpan={5}>
                      <FigureRecord figure={entry.figure} onClose={() => setOpen(null)} />
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}
