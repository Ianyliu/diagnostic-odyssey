import { useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";
import type { Scenario } from "@diagnostic-odyssey/contracts";
import { useArtifact } from "../data/ArtifactContext";
import { LAB_HOME, LAB_ROUTE, labConceptForPath, type LabConceptId } from "../data/labConcepts";
import { LabInputsEditor } from "./components/LabInputsEditor";
import { labStore } from "./labStore";
import { CalendarPage } from "./pages/CalendarPage";
import { ChallengePage } from "./pages/ChallengePage";
import { CommitmentPage } from "./pages/CommitmentPage";
import { FirstQuestionPage } from "./pages/FirstQuestionPage";
import { LabHomePage } from "./pages/LabHomePage";
import { LearningPage } from "./pages/LearningPage";
import { LimitsPage } from "./pages/LimitsPage";
import { RoutePage } from "./pages/RoutePage";
import { useLab, type Lab } from "./useLab";
import "./lab.css";

const PAGES: Readonly<Record<LabConceptId, (props: { lab: Lab }) => React.ReactNode>> = {
  limits: LimitsPage,
  "first-question": FirstQuestionPage,
  calendar: CalendarPage,
  challenge: ChallengePage,
  learning: LearningPage,
  commitment: CommitmentPage
};

/** Entry point of the experimental lab. Loaded on demand; see docs/design-experiments/strategy-lab-20261230. */
export default function LabRoute() {
  const { scenario, scenarioResult } = useArtifact();
  if (!scenario || !scenarioResult) {
    return (
      <section className="page page-stack">
        <header className="page-heading"><h1>Before you commit</h1><p>The applied scenario is missing or invalid. Fix it in Strategy Lab first.</p></header>
      </section>
    );
  }
  return <LabWorkspace scenario={scenario} />;
}

function LabWorkspace({ scenario }: { scenario: Scenario }) {
  const lab = useLab(scenario);
  const { pathname } = useLocation();
  // On a phone the stage bar scrolls sideways; bring the current question into it.
  useEffect(() => {
    const current = document.querySelector<HTMLElement>(".stage-views .is-current");
    if (current?.parentElement) current.parentElement.scrollLeft = current.offsetLeft - 16;
  }, [pathname]);
  if (lab.problem) {
    return (
      <section className="page page-stack lab-page">
        <header className="page-heading"><h1>Before you commit</h1><p role="alert">{lab.problem}</p></header>
        <LabInputsEditor lab={lab} />
        <button type="button" className="button secondary" onClick={() => labStore.reset()}>Reset the lab</button>
      </section>
    );
  }
  if (pathname.replace(/\/$/, "") === LAB_HOME) return <LabHomePage lab={lab} />;
  if (pathname.replace(/\/$/, "") === LAB_ROUTE.to) return <RoutePage lab={lab} />;
  const concept = labConceptForPath(pathname.replace(/\/$/, ""));
  if (!concept) return <Navigate to={LAB_HOME} replace />;
  const Page = PAGES[concept.id];
  return <Page lab={lab} />;
}
