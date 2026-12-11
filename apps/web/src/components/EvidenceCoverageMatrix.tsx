import { useState } from "react";
import { Link } from "react-router-dom";
import { longCovidAdapter, getConditionAdapter } from "@diagnostic-odyssey/condition-adapters";
import { useArtifact } from "../data/ArtifactContext";
import { describeEvidenceCoverage } from "../data/evidenceCoverage";
import "./InsightTools.css";

/**
 * Coverage matrix: solid cells hold reviewed material, dashed cells are gaps. Hovering or focusing
 * a cell names exactly what is, or is not, catalogued there.
 */
export function EvidenceCoverageMatrix() {
  const { bundle } = useArtifact();
  const [active, setActive] = useState<string | null>(null);
  if (!bundle) return null;
  const adapter = getConditionAdapter(bundle.context.condition_id) ?? longCovidAdapter;
  const sections = describeEvidenceCoverage(bundle, adapter);

  return (
    <section className="card coverage-matrix" aria-labelledby="coverage-matrix-title">
      <p className="visual-kicker">EVIDENCE COVERAGE</p>
      <h2 id="coverage-matrix-title">What is catalogued, and where the gaps are</h2>
      <p className="subtle">
        An empty cell means nothing reviewed is catalogued there. It does not mean nothing is known.
      </p>
      {sections.map(section => (
        <div key={section.id} className="coverage-table-wrap" role="region" aria-label={section.title} tabIndex={0}>
          <table className="coverage-table">
            <caption>{section.title}</caption>
            <thead>
              <tr>
                <th scope="col"><span className="sr-only">{section.id === "burden" ? "Burden domain" : "Pathway step"}</span></th>
                {section.columns.map(column => <th key={column.id} scope="col" title={column.hint}>{column.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {section.rows.map(row => (
                <tr key={row.id}>
                  <th scope="row"><Link to={row.to}>{row.label}</Link></th>
                  {row.cells.map(cell => {
                    const column = section.columns.find(candidate => candidate.id === cell.columnId)!;
                    const key = `${section.id}:${row.id}:${cell.columnId}`;
                    const description = cell.count > 0
                      ? `${row.label}: ${cell.count} ${column.label.toLowerCase()}`
                      : `${row.label}: nothing catalogued under ${column.label.toLowerCase()}`;
                    return (
                      <td key={cell.columnId}>
                        <Link
                          to={row.to}
                          className={`coverage-cell ${cell.count === 0 ? "is-gap" : cell.columnId === "pending" ? "is-pending" : "is-filled"}${active === key ? " is-active" : ""}`}
                          aria-label={description}
                          onMouseEnter={() => setActive(key)}
                          onMouseLeave={() => setActive(null)}
                          onFocus={() => setActive(key)}
                          onBlur={() => setActive(null)}
                        >
                          {cell.count > 0 ? cell.count : <span aria-hidden="true">–</span>}
                        </Link>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      <p className="micro-caption coverage-legend">
        <span className="coverage-legend-item"><span className="coverage-key is-filled" aria-hidden="true" /> Reviewed and released</span>
        <span className="coverage-legend-item"><span className="coverage-key is-pending" aria-hidden="true" /> Awaiting review (not released)</span>
        <span className="coverage-legend-item"><span className="coverage-key is-gap" aria-hidden="true" /> Nothing catalogued yet</span>
        <span className="coverage-readout" role="status" aria-live="polite">
          {active ? describeActive(sections, active) : "Hover or focus a cell to read it; select it to open that ledger."}
        </span>
      </p>
    </section>
  );
}

function describeActive(sections: ReturnType<typeof describeEvidenceCoverage>, key: string): string {
  const [sectionId, rowId, columnId] = key.split(":");
  const section = sections.find(candidate => candidate.id === sectionId);
  const row = section?.rows.find(candidate => candidate.id === rowId);
  const column = section?.columns.find(candidate => candidate.id === columnId);
  const cell = row?.cells.find(candidate => candidate.columnId === columnId);
  if (!section || !row || !column || !cell) return "";
  return cell.count > 0
    ? `${row.label} · ${column.hint}: ${cell.count}.`
    : `${row.label} · ${column.hint}: none catalogued. This is a gap in the reviewed release, not a finding.`;
}
