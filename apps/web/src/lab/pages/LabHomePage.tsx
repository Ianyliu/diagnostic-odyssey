import { useDeferredValue, useMemo } from "react";
import { Link } from "react-router-dom";
import { LAB_CONCEPTS } from "../../data/labConcepts";
import { answerSentence } from "../answers";
import { LabInputsEditor } from "../components/LabInputsEditor";
import { PlanSource } from "../components/LabFrame";
import { Miniature } from "../components/Miniature";
import { labStore } from "../labStore";
import type { Lab } from "../useLab";

/** The integrated view: one plan, six questions, each answered now and opened with a click. */
export function LabHomePage({ lab }: { lab: Lab }) {
  // Typing stays responsive while the six answers catch up.
  const settled = useDeferredValue(lab);
  const answers = useMemo(() => LAB_CONCEPTS.map(concept => ({ concept, answer: answerSentence(concept.id, settled, settled.state) })), [settled]);
  return (
    <section className="page page-stack lab-page is-home">
      <header className="page-heading lab-heading">
        <h1>Before you commit</h1>
        <p>Six questions about one plan. Change a number and watch the answers move.</p>
      </header>
      <div className="lab-home">
        <div className="lab-home-answers">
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
            <strong>Arithmetic on your assumptions.</strong> Nothing here is reviewed evidence, a forecast, an effect or a saving. The Planning Brief changes only when you use a plan in Strategy Lab. This is a design concept and is not part of the released product.
          </p>
        </div>
        <aside aria-label="The plan">
          <LabInputsEditor lab={lab} />
          <PlanSource lab={lab} />
          <button type="button" className="text-button" onClick={() => labStore.reset()}>Reset the lab</button>
        </aside>
      </div>
    </section>
  );
}
