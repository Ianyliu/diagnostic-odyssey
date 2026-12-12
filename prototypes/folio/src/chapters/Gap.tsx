import { Link } from "react-router-dom";
import { REQUEST_SCOPE_NOTE } from "@kit";
import { Blank } from "../Figure.tsx";
import { useWorkspace } from "../workspace.tsx";

/**
 * The seam of the document: a band left mostly empty on purpose. Evidence is above it, the plan is
 * below it, and nothing measured joins them.
 */
export function Gap() {
  const { state, evidence } = useWorkspace();
  const drafted = state.analystRequests.length;
  const noEffectEvidence = evidence.bundle.evidence.length === 0;
  return (
    <section id="ch-gap" className="gap" aria-labelledby="title-gap">
      <div className="inner">
        <h2 id="title-gap" className="gap-statement">Nothing measured connects the two halves of this brief.</h2>
        <p className="gap-lede">Above is evidence. Below is a plan built on your assumptions. Two things could cross.</p>
        <div className="gap-crossings">
          <div className="crossing">
            <p className="crossing-title">A reviewed estimate of what the program changes</p>
            <p className="crossing-state">
              {noEffectEvidence ? <Blank id="gap.intervention-effect">none in this edition</Blank> : "Reviewed effect evidence is loaded."}
            </p>
          </div>
          <div className="crossing">
            <p className="crossing-title">Answers from local data owners</p>
            <p className="crossing-state">
              {drafted === 0 ? "No request drafted yet." : drafted === 1 ? "1 request drafted." : `${drafted} requests drafted.`}{" "}
              <Link to="/c/unknown">See what can be asked</Link>
            </p>
          </div>
        </div>
        <p className="gap-scope">{REQUEST_SCOPE_NOTE}</p>
      </div>
    </section>
  );
}
