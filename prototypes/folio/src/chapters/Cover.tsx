import { Link } from "react-router-dom";
import { figureFromAssumption, figureFromResult } from "@kit";
import { Blank, Figure } from "../Figure.tsx";
import { Block, National } from "../parts.tsx";
import { useWorkspace } from "../workspace.tsx";

/** The reading key. Each term is set in the mark it names, so the key carries no numbers of its own. */
function Key() {
  return (
    <div className="key">
      <p className="key-title">How to read it</p>
      <dl>
        <dt><span className="key-printed">Printed</span></dt>
        <dd>Reviewed national evidence. It always carries its range.</dd>
        <dt><abbr className="fig-stamp" title="West Virginia">WV</abbr><span className="key-printed">Stamped</span></dt>
        <dd>Reviewed figures about West Virginia. They describe access to care, not Long COVID.</dd>
        <dt><span className="key-hollow">Hollow</span></dt>
        <dd>Published but not yet reviewed. It cannot be cited.</dd>
        <dt><span className="key-pen">In pen</span></dt>
        <dd>Your assumption. Change it where it stands.</dd>
        <dt><span className="key-equals"><span aria-hidden="true">= </span>Worked out</span></dt>
        <dd>Arithmetic on your assumptions. It is not a forecast.</dd>
        <dt><span className="blank-mark" aria-label="An empty bracket">[<span className="blank-space" />]</span></dt>
        <dd>Nobody has measured this. It is not zero.</dd>
      </dl>
    </div>
  );
}

export function Cover() {
  const { state, evaluation, evidence } = useWorkspace();
  const scenario = state.scenario;
  const place = evidence.local.geography.geography_name;
  return (
    <section id="ch-cover" className="chapter cover" aria-labelledby="cover-title">
      <div className="inner">
        <h1 id="cover-title" className="cover-title">
          Long COVID in {place}: what is measured, what we are assuming, and what nobody has measured yet.
        </h1>
        <p className="standfirst">
          A planning brief you can edit. It keeps six kinds of number apart, and you can tell them apart by how they are printed.
        </p>
        <Block className="cover-abstract" margin={<Key />}>
          <p className="abstract">
            In {evidence.bundle.context.evidence_year} an estimated <National id="meps24-current-long-covid-population" /> U.S. adults aged 18 to 64 reported
            current Long COVID symptoms. How many of them live in {place} has not been measured: <Blank id="gap.local-prevalence">no reviewed figure</Blank>.{" "}
            {evaluation.ok ? (
              <>
                The plan below would serve <Figure figure={figureFromResult("reached_participants", scenario, evaluation.result)} noun="people" bare /> and
                require <Figure figure={figureFromResult("program_resource_requirement", scenario, evaluation.result)} />, if it reaches{" "}
                <Figure figure={figureFromAssumption("reach", scenario)} bare /> of <Figure figure={figureFromAssumption("eligible_population", scenario)} bare />{" "}
                eligible adults and has room for <Figure figure={figureFromAssumption("capacity", scenario)} bare />.
              </>
            ) : (
              <>The plan below needs a valid set of assumptions before it can be worked out.</>
            )}
          </p>
          <p className="cover-actions">
            <Link className="button" to="/c/measured">Start reading</Link>
            <Link className="button button-quiet" to="/c/assumed">Go to the plan</Link>
          </p>
        </Block>
        <p className="edition">
          Edition 1 draws on the 2024 Medical Expenditure Panel Survey, HRSA shortage designations and the Census American Community Survey. Other
          conditions and places would take the same form; none is loaded yet.
        </p>
      </div>
    </section>
  );
}
