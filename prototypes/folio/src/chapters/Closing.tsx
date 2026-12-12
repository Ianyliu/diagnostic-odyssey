import { Link } from "react-router-dom";
import { citedLocalRecords, INPUT_FIELDS, listEvidenceGaps, selectedRequests } from "@kit";
import { Block, ChapterHeading } from "../parts.tsx";
import { useWorkspace } from "../workspace.tsx";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function Closing() {
  const { national, state, evidence, county } = useWorkspace();
  const printed = national.filter(entry => entry.figure.citable).length;
  const stamped = citedLocalRecords(state, evidence).length;
  const asked = selectedRequests(state, evidence).length;
  const missing = listEvidenceGaps(evidence, county).length;
  const place = evidence.local.geography.geography_name;
  return (
    <section id="ch-brief" className="chapter chapter-last" aria-labelledby="title-brief">
      <div className="inner">
        <ChapterHeading id="brief">The brief</ChapterHeading>
        <Block margin={<p className="note-text">Issuing sends nothing anywhere. It typesets the brief on this page, ready to print or to keep as a file.</p>}>
          <p>
            As it stands, this brief rests on {plural(printed, "printed national figure", "printed national figures")},{" "}
            {plural(stamped, `stamped indicator for ${place}`, `stamped indicators for ${place}`)}, {plural(INPUT_FIELDS.length, "assumption", "assumptions")} in pen
            and the arithmetic that follows from them. It carries {asked === 0 ? "no requests" : plural(asked, "request", "requests")} to local data
            owners and names{" "}
            {plural(missing, "thing", "things")} nobody has measured.
          </p>
          <p>
            When it is issued, every figure keeps its range and its qualification, and every boundary on how to read it is printed in full.
          </p>
          <p className="cover-actions">
            <Link className="button" to="/brief">Issue brief</Link>
            <Link className="button button-quiet" to="/c/assumed">Back to the plan</Link>
          </p>
        </Block>
      </div>
    </section>
  );
}
