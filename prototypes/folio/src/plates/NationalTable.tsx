import { Fragment, useMemo, useState } from "react";
import { DOMAIN_PLAIN_NAMES, listEvidenceGaps, type FigureModel, type NationalFigure } from "@kit";
import { FigureRecord, FigureRow } from "../Figure.tsx";
import { useWorkspace } from "../workspace.tsx";

/** Rows of one unit share an axis; different units never do. Bounded scales use their own bounds. */
function scaleFor(figure: FigureModel, highestByUnit: ReadonlyMap<string, number>): { min: number; max: number } | null {
  if (!figure.uncertainty) return null;
  if (figure.unit === "proportion") return { min: 0, max: 1 };
  const bounded = /\(0-(\d+)\)/.exec(figure.unit);
  if (bounded) return { min: 0, max: Number(bounded[1]) };
  const highest = highestByUnit.get(figure.unit);
  return highest ? { min: 0, max: highest * 1.04 } : null;
}

/** Keep the bundle's order, but place each nested measure directly under the measure that contains it. */
function withChildrenUnderParents(rows: readonly NationalFigure[]): { entry: NationalFigure; nested: boolean }[] {
  const children = rows.filter(row => row.figure.nestedIn !== null);
  const ordered: { entry: NationalFigure; nested: boolean }[] = [];
  for (const row of rows) {
    if (row.figure.nestedIn !== null) continue;
    ordered.push({ entry: row, nested: false });
    for (const child of children) {
      if (child.figure.nestedIn === row.estimate.measure_id) ordered.push({ entry: child, nested: true });
    }
  }
  for (const child of children) {
    if (!ordered.some(item => item.entry === child)) ordered.push({ entry: child, nested: true });
  }
  return ordered;
}

export function NationalTable() {
  const { national, evidence, county } = useWorkspace();
  const [open, setOpen] = useState<string | null>(null);
  const highestByUnit = useMemo(() => {
    const highest = new Map<string, number>();
    for (const { figure } of national) {
      const high = figure.uncertainty?.high;
      if (typeof high === "number") highest.set(figure.unit, Math.max(highest.get(figure.unit) ?? 0, high));
    }
    return highest;
  }, [national]);
  const groups = useMemo(() => {
    const byDomain = new Map<string, NationalFigure[]>();
    for (const row of national) byDomain.set(row.domainId, [...(byDomain.get(row.domainId) ?? []), row]);
    return [...byDomain.entries()].map(([domainId, rows]) => ({
      domainId,
      name: DOMAIN_PLAIN_NAMES[domainId] ?? rows[0]?.domainLabel ?? domainId,
      rows: withChildrenUnderParents(rows)
    }));
  }, [national]);
  const workGap = listEvidenceGaps(evidence, county).find(gap => gap.id === "gap.work-function");

  return (
    <div className="plate-table">
      <p className="plate-lede">
        Every measure in the reviewed release, for U.S. adults aged 18 to 64 who reported current Long COVID symptoms. Ranges are drawn on an axis
        shared only by rows of the same unit. Choose a measure for its full record.
      </p>
      <table className="ftable">
        <thead>
          <tr>
            <th scope="col">Measure</th>
            <th scope="col" className="frow-value">Estimate</th>
            <th scope="col">Range</th>
            <th scope="col" className="frow-drawn"><span className="visually-hidden">Range drawn</span></th>
            <th scope="col">Read it as</th>
          </tr>
        </thead>
        {groups.map(group => (
          <tbody key={group.domainId}>
            <tr className="ftable-group">
              <th colSpan={5} scope="colgroup">{group.name}</th>
            </tr>
            {group.rows.map(({ entry, nested }) => (
              <Fragment key={entry.figure.id}>
                <FigureRow
                  figure={entry.figure}
                  label={nested ? <><span className="of-which">of which</span> {entry.figure.label}</> : entry.figure.label}
                  nested={nested}
                  scale={scaleFor(entry.figure, highestByUnit)}
                  onChoose={() => setOpen(current => (current === entry.figure.id ? null : entry.figure.id))}
                  chosen={open === entry.figure.id}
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
        {workGap ? (
          <tbody>
            <tr className="ftable-group">
              <th colSpan={5} scope="colgroup">{workGap.title}</th>
            </tr>
            <tr className="frow frow-missing" data-do-class="missing" data-do-id={workGap.id}>
              <th scope="row">No released measure</th>
              <td className="frow-value">
                <span className="blank-mark" aria-label="not measured">[<span className="blank-space" />]</span>
              </td>
              <td colSpan={3} className="frow-note">
                {workGap.statement} {workGap.closureText}
              </td>
            </tr>
          </tbody>
        ) : null}
      </table>
    </div>
  );
}
