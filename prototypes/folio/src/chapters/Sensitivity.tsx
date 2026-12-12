import { Link } from "react-router-dom";
import {
  figureFromAssumption,
  formatAssumption,
  formatResult,
  refreshRequest,
  requestFromSensitivity,
  resultMark,
  sensitivity,
  SENSITIVITY_FIELDS,
  SENSITIVITY_NOTE,
  sensitivityRequestStatus,
  upsertRequest,
  withInput,
  type ResultKey,
  type SensitivityField
} from "@kit";
import { Figure } from "../Figure.tsx";
import { Block } from "../parts.tsx";
import { useWorkspace } from "../workspace.tsx";

const COPY: Readonly<Record<SensitivityField, { title: string; head: string }>> = {
  capacity: { title: "If the program could take more people, or fewer", head: "If capacity were" },
  reach: { title: "If it reached more of them, or fewer", head: "If reach were" },
  alternative_window_months: { title: "If the planning window were longer or shorter", head: "If the window were" }
};

const COLUMNS: readonly { key: ResultKey; head: string }[] = [
  { key: "reached_participants", head: "Served" },
  { key: "capacity_gap", head: "Over capacity" },
  { key: "program_resource_requirement", head: "Requirement" },
  { key: "difference_person_months", head: "Person-months" }
];

/** The question an assumption raises, and the one thing a planner can do about it: ask. */
function Query({ field }: { field: SensitivityField }) {
  const { state, evidence, update } = useWorkspace();
  const scenario = state.scenario;
  const status = sensitivityRequestStatus(state, field);
  return (
    <div className="query">
      <p className="query-text">
        {field === "capacity" ? (
          <>Is <Figure figure={figureFromAssumption("capacity", scenario)} bare /> real? Nobody has measured what a program here could actually take.</>
        ) : field === "reach" ? (
          <>Could it find and enrol <Figure figure={figureFromAssumption("reach", scenario)} bare /> of them? Nobody has measured it here.</>
        ) : (
          <>
            Is <Figure figure={figureFromAssumption("alternative_window_months", scenario)} bare /> months within reach, and is{" "}
            <Figure figure={figureFromAssumption("baseline_window_months", scenario)} bare /> what happens today? Nobody has measured either here.
          </>
        )}
      </p>
      {status === "absent" ? (
        <button type="button" className="button button-quiet" onClick={() => update(current => upsertRequest(current, requestFromSensitivity(current.scenario, field)))}>
          Draft a request
        </button>
      ) : status === "current" ? (
        <p className="query-state">Request drafted. <Link to="/c/unknown">Read the letter</Link></p>
      ) : (
        <p className="query-state">
          The request is out of date: the plan has changed.{" "}
          <button type="button" className="link-button" onClick={() => update(current => refreshRequest(current, evidence, requestFromSensitivity(current.scenario, field).request_id))}>
            Refresh it
          </button>
        </p>
      )}
    </div>
  );
}

function TestTable({ field }: { field: SensitivityField }) {
  const { state } = useWorkspace();
  const scenario = state.scenario;
  const { points, error } = sensitivity(scenario, field);
  if (error) return <p className="plate-lede">{error}</p>;
  return (
    <table className="ftable ftable-test">
      <caption>{COPY[field].title}</caption>
      <thead>
        <tr>
          <th scope="col">{COPY[field].head}</th>
          {COLUMNS.map(column => <th key={column.key} scope="col" className="frow-value">{column.head}</th>)}
        </tr>
      </thead>
      <tbody>
        {points.map(point => {
          const isDraft = point.input_value === scenario[field];
          return (
            <tr key={point.input_value} className={isDraft ? "is-draft" : undefined}>
              <th scope="row">
                <span className="test-input" data-do-class="assumption" data-do-id={`test:${field}:${point.input_value}`}>
                  {formatAssumption(field, withInput(scenario, field, point.input_value))}
                </span>
                {isDraft ? <span className="test-draft"> as drafted</span> : null}
              </th>
              {COLUMNS.map(column => (
                <td key={column.key} className={`frow-value${column.key === "capacity_gap" && point.result.capacity_gap > 0 ? " is-over" : ""}`}>
                  <span {...resultMark(column.key, point.result[column.key])} data-do-id={`test:${field}:${point.input_value}:${column.key}`}>
                    {formatResult(column.key, point.result)}
                  </span>
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function Sensitivity() {
  return (
    <>
      <h3 className="passage-title" id="what-would-change">What would change this plan</h3>
      <Block>
        <p>
          Each table moves one assumption and holds the others still. The requirement is a requirement, not a saving; the person-months follow from
          the windows you assumed.
        </p>
        <p className="fine-print">{SENSITIVITY_NOTE}</p>
      </Block>
      {SENSITIVITY_FIELDS.map(field => (
        <Block key={field} margin={<Query field={field} />}>
          <TestTable field={field} />
        </Block>
      ))}
    </>
  );
}
