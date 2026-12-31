import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { DetailDrawer } from "../../components/DetailDrawer";
import { LAB_CONCEPTS, LAB_HOME, type LabConceptId } from "../../data/labConcepts";
import { ARRIVAL_LABELS, OPENING_LABELS, UNKNOWN_LABELS, count, joinWords, lowerFirst, money, percent, promiseSentence } from "../format";
import { followScenario } from "../labEdits";
import { labStore, scenarioFromLab, scenarioKey } from "../labStore";
import { evaluate } from "../model/plan";
import { useLabHandoff, type Lab } from "../useLab";
import { LabInputsEditor } from "./LabInputsEditor";

/** The plan in one line, the same on every concept page, with the one place to change it. */
export function PlanLine({ lab }: { lab: Lab }) {
  const [open, setOpen] = useState(false);
  const { plan, world, promise, examples } = lab;
  const outcome = evaluate(plan, world);
  return (
    <div className="lab-plan-line">
      <div>
        <p>
          <strong>{count(plan.places)} places</strong> over {count(plan.months)} months, {lab.byHand ? "opened as set by hand" : lowerFirst(OPENING_LABELS[lab.state.staffing])}. {money(plan.fixedCost)} to run, plus {money(plan.costPerPerson)} per person.{" "}
          <span className="lab-assumed">You expect {count(outcome.demand)} people, {percent(world.uptake)} of {count(world.eligible)}, coming {lowerFirst(ARRIVAL_LABELS[lab.state.arrivals])}.</span>{" "}
          {examples.promise.length === 4 ? "The example promise is" : "You promise"} to {promiseSentence(promise)}.
        </p>
        <Examples lab={lab} />
        <Moved lab={lab} />
      </div>
      <button type="button" className="button secondary" aria-haspopup="dialog" onClick={() => setOpen(true)}>Change the plan</button>
      <DetailDrawer open={open} eyebrow="Strategy Lab" title="The plan" onClose={() => setOpen(false)}>
        <LabInputsEditor lab={lab} />
        <PlanSource lab={lab} />
      </DetailDrawer>
    </div>
  );
}

/** Example numbers never pass for the analyst's own until they say so. */
export function Examples({ lab, terms = "the promise" }: { lab: Lab; terms?: string }) {
  const { promise, ranges, running, timing } = lab.examples;
  if (promise.length === 0 && !running && ranges.length === 0 && timing.length === 0) return null;
  const what = [
    ...(promise.length === 0 ? [] : [promise.length === 4 ? terms : `some of ${terms}`]),
    ...(ranges.length === 4 ? ["the ranges"] : ranges.map(key => `the range for ${lowerFirst(UNKNOWN_LABELS[key])}`)),
    ...(timing.length === 2 ? ["the timing"] : timing.map(key => (key === "opening" ? "when places open" : "when people arrive"))),
    ...(running ? ["how running cost splits"] : [])
  ];
  return (
    <p className="lab-examples">
      <span>Still example numbers: {joinWords(what)}.</span>
      <span className="lab-quiet">Change or keep each one in the plan.</span>
    </p>
  );
}

export function Moved({ lab }: { lab: Lab }) {
  const { edit } = lab.state;
  if (!lab.moved || !edit) return null;
  return (
    <p className="lab-examples" role="status">
      <span>The scenario in Strategy Lab has changed since you edited this plan.</span>
      <button type="button" className="text-button" onClick={() => followScenario(lab)}>Use the new scenario</button>
      <button type="button" className="text-button" onClick={() => labStore.set({ edit: { ...edit, base: scenarioKey(lab.scenario) } })}>Keep my plan</button>
    </p>
  );
}

/** Says where the numbers came from and offers the two ways to bring the lab and the application together. */
export function PlanSource({ lab }: { lab: Lab }) {
  const { applyPlan } = useLabHandoff(lab);
  const { plan, world } = lab;
  const timing = plan.timing ? " It compares yearly totals, so it does not see when places open or when people arrive." : "";
  const next = scenarioFromLab(lab.scenario, lab);
  if (!lab.differs) {
    return (
      <p className="lab-source-line">
        This matches the scenario applied in <Link to="/pilot">Strategy Lab</Link>, where places are called program capacity and the share who come forward is called intended reach.{timing} Changes here stay in the lab until you apply them.
      </p>
    );
  }
  return (
    <div className="lab-source">
      <p>You have changed the plan. The Planning Brief still uses the scenario applied in Strategy Lab.{timing}</p>
      {(world.delivery !== 1 || world.unitCost !== 1) && (
        <p>Strategy Lab has one number for places and one for cost per person. It would get your best guesses: {count(next.capacity)} places at {money(next.per_participant_cost)} each.</p>
      )}
      <div className="lab-actions">
        <button type="button" className="button secondary" onClick={applyPlan}>Use this plan in Strategy Lab</button>
        <button type="button" className="text-button" onClick={() => followScenario(lab)}>Go back to the applied scenario</button>
      </div>
    </div>
  );
}

export function LabPage({ id, lab, answer, children, limits }: {
  id: LabConceptId; lab: Lab; answer: string; children: ReactNode; limits: ReactNode;
}) {
  const index = LAB_CONCEPTS.findIndex(concept => concept.id === id);
  const concept = LAB_CONCEPTS[index]!;
  const next = LAB_CONCEPTS[index + 1];
  return (
    <section className={`page page-stack lab-page is-${id}`}>
      <header className="page-heading lab-heading">
        <h1>{concept.question}</h1>
        <p className="lab-answer" aria-live="polite">{answer}</p>
      </header>
      <PlanLine lab={lab} />
      {children}
      <div className="lab-limits">
        <h2>How to read this</h2>
        {limits}
      </div>
      <nav className="lab-next" aria-label="Continue">
        <Link to={LAB_HOME}>All six questions</Link>
        {next && <Link to={next.to}>Next: {next.question}</Link>}
      </nav>
    </section>
  );
}
