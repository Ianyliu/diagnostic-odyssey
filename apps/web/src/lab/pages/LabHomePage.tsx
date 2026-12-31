import { useDeferredValue, useMemo } from "react";
import { Link } from "react-router-dom";
import { LAB_CONCEPTS } from "../../data/labConcepts";
import { answerFirstQuestion, answerLimits, answerSentence, spreadSentence } from "../answers";
import { Examples, PlanLine, PlanSource } from "../components/LabFrame";
import { LabInputsEditor } from "../components/LabInputsEditor";
import { LimitsMap } from "../components/LimitsMap";
import { Miniature } from "../components/Miniature";
import { labStore } from "../labStore";
import type { Lab } from "../useLab";

/** The integrated view: one plan, one figure, and the other five questions answered from the same numbers. */
export function LabHomePage({ lab }: { lab: Lab }) {
  // Typing and dragging stay responsive while the other answers catch up.
  const settled = useDeferredValue(lab);
  const limits = useMemo(() => answerLimits(lab, "uptake"), [lab]);
  const answers = useMemo(() => LAB_CONCEPTS.slice(1).map(concept => ({ concept, answer: answerSentence(concept.id, settled, settled.state) })), [settled]);
  const spread = useMemo(() => spreadSentence(settled, answerFirstQuestion(settled, settled.state).doubt), [settled]);
  const [first] = LAB_CONCEPTS;
  return (
    <section className="page page-stack lab-page is-home">
      <header className="page-heading lab-heading">
        <h1>Before you commit</h1>
        <p>One plan, six questions. Change a number, or drag the line, and every answer follows. The <Link to="/lab/route">Route to a decision</Link> replaces this page. It orders the questions by which answers could break the plan, so its advice can differ.</p>
      </header>
      <div className="lab-home-line"><PlanLine lab={lab} /></div>
      <div className="lab-home">
        <div className="lab-home-answers">
          <section className="lab-home-map" aria-labelledby="lab-home-limits">
            <h2 id="lab-home-limits"><Link to={first!.to}>{first!.question}</Link></h2>
            <p className="lab-answer" aria-live="polite">{limits.sentence}</p>
            <LimitsMap lab={lab} unknown="uptake" axis={limits.axis} compact />
            <p className="lab-lead">{spread}</p>
          </section>
          <ol className="lab-questions">
            {answers.map(({ concept, answer }) => (
              <li key={concept.id}>
                <Miniature id={concept.id} lab={settled} />
                <div>
                  <h2><Link to={concept.to}>{concept.question}</Link></h2>
                  <p>{answer}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="atlas-guardrail-line">
            <strong>Arithmetic on your assumptions.</strong> Nothing here is reviewed evidence, a forecast, an effect or a saving. The Planning Brief changes only if you use a plan in Strategy Lab or create a data request. The recognition window plays no part here: it sets person-months in Strategy Lab, not whether the plan can run. This is a design concept and is not part of the released product.
          </p>
        </div>
        <aside aria-label="The plan">
          <Examples lab={lab} />
          <LabInputsEditor lab={lab} brief />
          <PlanSource lab={lab} />
          <button type="button" className="text-button" onClick={() => labStore.reset()}>Reset the lab</button>
        </aside>
      </div>
    </section>
  );
}
