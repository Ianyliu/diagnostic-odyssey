import { useId, useMemo } from "react";
import { WorkspaceDisclosure } from "../../components/WorkspaceDisclosure";
import { answerCalendar, answerLimits, type CalendarAnswer } from "../answers";
import { Handle, Hatch, scale, ticks, useWidth } from "../components/figure";
import { LabPage } from "../components/LabFrame";
import { count, people, percent, plural } from "../format";
import { labInputs, labStore } from "../labStore";
import { clearTheLine, type ArrivalPattern, type StaffingPattern } from "../model/calendar";
import { choosePlaces, type Lab } from "../useLab";

export const ARRIVALS: readonly [ArrivalPattern, string][] = [["even", "Evenly"], ["slow-start", "Slowly at first"], ["early-rush", "Mostly early"]];
const STAFFING: readonly [StaffingPattern, string][] = [["even", "All open from day one"], ["build-up", "Built up over four months"], ["late-opening", "Opened in month four"]];

export function ArrivalsChoice({ lab }: { lab: Lab }) {
  return (
    <fieldset className="lab-choice">
      <legend>People come forward</legend>
      {ARRIVALS.map(([value, label]) => (
        <label key={value}><input type="radio" name="lab-arrivals" checked={lab.state.arrivals === value} onChange={() => labStore.set({ arrivals: value })} /><span>{label}</span></label>
      ))}
    </fieldset>
  );
}

export function CalendarPage({ lab }: { lab: Lab }) {
  const { state, plan, world, scenario } = lab;
  const answer = useMemo(() => answerCalendar(lab), [lab]);
  const { result, arrivals, places } = answer;
  const outcomes = useMemo(() => STAFFING.map(([staffing, label]) => {
    const { stillWaiting } = answerCalendar(labInputs({ ...state, staffing, drawn: null }, scenario)).result;
    return { staffing, label, effect: stillWaiting === 0 ? "everyone starts" : `${count(stillWaiting)} still waiting at the end` };
  }), [state, scenario]);
  const topNow = answerLimits(lab, "uptake").hold;
  const topYearly = useMemo(() => answerLimits(labInputs({ ...state, arrivals: "even", staffing: "even", drawn: null }, scenario), "uptake").hold, [state, scenario]);

  /** Monthly places become shares of the plan. More places than planned means a bigger plan, at its cost. */
  const setPlaces = (next: readonly number[]) => {
    const staffed = plan.places * world.delivery;
    if (staffed <= 0) return;
    const shares = next.map(value => value / staffed);
    const total = shares.reduce((a, b) => a + b, 0);
    labStore.set({ drawn: total > 1 ? shares.map(share => share / total) : shares });
    if (total > 1 + 1e-9) choosePlaces(lab, Math.ceil(plan.places * total - 1e-6));
  };
  const firstWait = result.months.find(month => month.waiting >= 0.5)?.month ?? 1;
  const from = Math.min(firstWait + 1, places.length);
  const cleared = result.stillWaiting > 0 ? clearTheLine(arrivals, places, from) : null;
  const extra = cleared ? cleared.reduce((a, b) => a + b, 0) - result.totalPlaces : 0;

  return (
    <LabPage
      id="calendar" lab={lab} answer={answer.sentence}
      limits={<>
        <p>This is a simple line: first come, first served. It assumes nobody gives up while waiting and nobody needs a second place. Real lines lose people, so the waiting shown here is not a forecast.</p>
        <p>Strategy Lab compares yearly totals only. What you choose here carries into the lab’s limits, challenge and commitment, but not into Strategy Lab. Both patterns are your assumptions.</p>
      </>}
    >
      <div className="lab-choices">
        <ArrivalsChoice lab={lab} />
        <fieldset className="lab-choice has-effects">
          <legend>Places are</legend>
          {outcomes.map(({ staffing, label, effect }) => (
            <label key={staffing}><input type="radio" name="lab-staffing" checked={!state.drawn && state.staffing === staffing} onChange={() => labStore.set({ staffing, drawn: null })} /><span>{label}<small>{effect}</small></span></label>
          ))}
          {state.drawn && <span className="lab-choice-note">Set by hand</span>}
        </fieldset>
      </div>

      <CalendarFigure answer={answer} onPlaces={setPlaces} />

      {plan.timing && (
        <div className="lab-compare">
          <div>
            <h2>Comparing yearly totals</h2>
            <p>{result.totalArrivals <= plan.places * world.delivery + 0.5 ? "Everyone fits." : `${count(result.totalArrivals - plan.places * world.delivery)} do not fit.`}</p>
            <small>{topYearly?.highBreaks ? `The plan works until ${percent(topYearly.high)} come forward` : `${count(result.totalArrivals)} people, ${count(plan.places * world.delivery)} places`}</small>
          </div>
          <div>
            <h2>Following the calendar</h2>
            <p>{result.stillWaiting === 0 ? "Everyone starts." : `${count(result.stillWaiting)} are still waiting at the end.`}{result.longestWait > 0 && ` Some wait ${plural(result.longestWait, "month")}.`}</p>
            <small>{topNow === null ? "The plan never works" : topNow.highBreaks ? `The plan works until ${percent(topNow.high)} come forward` : `${count(result.totalPlaces)} places open in time`}</small>
          </div>
        </div>
      )}

      {cleared && extra >= 0.5 && (
        <div className="lab-suggest">
          <p><strong>{count(extra)} more places</strong>, spread evenly from month {from}, would let everyone start before the end.</p>
          <button type="button" className="button secondary" onClick={() => setPlaces(cleared)}>Add them to the plan</button>
        </div>
      )}
      {result.stillWaiting > 0 && !cleared && <p className="lab-note">The people still waiting come forward too late for extra places to help. A longer pilot would.</p>}

      <WorkspaceDisclosure id="lab-calendar-table" title="Month by month as a table">
        <div className="lab-table-wrap">
          <table className="lab-table">
            <thead><tr><th scope="col">Month</th><th scope="col">Come forward</th><th scope="col">Places</th><th scope="col">Start</th><th scope="col">Waiting</th></tr></thead>
            <tbody>{result.months.map(month => (
              <tr key={month.month}><th scope="row">{month.month}</th><td>{count(month.arrive)}</td><td>{count(month.places)}</td><td>{count(month.started)}</td><td>{count(month.waiting)}</td></tr>
            ))}</tbody>
          </table>
          <p className="lab-quiet">Rounded to whole people.</p>
        </div>
      </WorkspaceDisclosure>
    </LabPage>
  );
}

function CalendarFigure({ answer, onPlaces }: { answer: CalendarAnswer; onPlaces: (places: readonly number[]) => void }) {
  const id = useId();
  const [ref, width] = useWidth();
  const { result, places } = answer;
  const months = result.months;
  const narrow = width < 560;
  const left = narrow ? 40 : 56, right = width - 8;
  const topValue = Math.max(10, ...months.map(month => Math.max(month.arrive, month.places))) * 1.2;
  // People waiting hang below the axis on the same scale as the places above it, so heights compare.
  const waitValue = result.longestLine.people > 0 ? Math.max(result.longestLine.people, topValue * 0.3) : topValue * 0.08;
  const drawn = narrow ? 320 : 370, middle = 16 + (drawn * topValue) / (topValue + waitValue), height = 16 + drawn + 46;
  const up = scale({ low: 0, high: topValue }, middle, 16);
  const down = scale({ low: 0, high: waitValue }, middle, 16 + drawn);
  const slot = (right - left) / months.length;
  const at = (index: number) => left + slot * index;
  const bar = Math.max(6, slot * 0.62);
  const step = topValue > 1000 ? 25 : topValue > 200 ? 10 : 1;
  const everyLabel = slot < 24 ? 3 : 1;
  const setMonth = (index: number, value: number) => onPlaces(places.map((current, position) => (position === index ? value : current)));
  const longest = result.longestLine;
  const longestX = at(longest.month - 1) + slot / 2;

  return (
    <figure className="lab-figure">
      <div ref={ref}>
        <svg width={width} height={height} role="group" aria-label={`Places and people by month, with the line waiting below. ${answer.sentence}`}>
          <defs><Hatch id={`${id}w`} className="lab-hatch-fail" /></defs>
          {ticks({ low: 0, high: topValue }, 3).map(value => (
            <g key={value}>
              <line className="lab-grid" x1={left} x2={right} y1={up.at(value)} y2={up.at(value)} />
              <text className="lab-tick" x={left - 8} y={up.at(value) + 4} textAnchor="end">{count(value)}</text>
            </g>
          ))}
          {months.map((month, index) => month.waiting >= 0.5 && (
            <g key={month.month}>
              <rect className="lab-wait" x={at(index) + (slot - bar) / 2} y={middle} width={bar} height={Math.max(1, down.at(month.waiting) - middle)} />
              <rect x={at(index) + (slot - bar) / 2} y={middle} width={bar} height={Math.max(1, down.at(month.waiting) - middle)} fill={`url(#${id}w)`} />
            </g>
          ))}
          {months.map((month, index) => {
            const x = at(index) + (slot - bar) / 2, y = up.at(month.places);
            return (
              <g key={month.month}>
                <rect className="lab-places" x={x} y={y} width={bar} height={Math.max(0, middle - y)} />
                <rect className="lab-places-used" x={x} y={up.at(month.started)} width={bar} height={Math.max(0, middle - up.at(month.started))} />
                {index % everyLabel === 0 && <text className="lab-tick" x={at(index) + slot / 2} y={height - 8} textAnchor="middle">{month.month}</text>}
                <Handle
                  along="y" cx={x + bar / 2} cy={y} label={`Places in month ${month.month}`} value={Math.round(month.places)} valueText={`${count(month.places)} places, ${people(month.waiting)} waiting`}
                  min={0} max={Math.round(topValue * 2)} step={step} toValue={up.back} onChange={value => setMonth(index, value)}
                >
                  <rect className="lab-grip is-chosen" x={x + bar / 2 - Math.min(12, bar / 2)} y={y - 4} width={Math.min(24, bar)} height={8} rx={4} />
                </Handle>
              </g>
            );
          })}
          <path className="lab-arrivals" d={months.map((month, index) => `${index === 0 ? "M" : "L"}${at(index)} ${up.at(month.arrive)}H${at(index + 1)}`).join("")} />
          <line className="lab-axis" x1={left} x2={right} y1={middle} y2={middle} />
          {longest.people > 0 && (
            <text className="lab-wait-label" x={longestX > right - 60 ? right : Math.max(left + 40, longestX)} y={down.at(longest.people) + 16} textAnchor={longestX > right - 60 ? "end" : "middle"}>{count(longest.people)} waiting</text>
          )}
        </svg>
      </div>
      <figcaption>
        <span className="lab-key is-places">Places open</span>
        <span className="lab-key is-used">Places used</span>
        <span className="lab-key is-arrivals">People who come forward</span>
        {longest.people > 0 && <span className="lab-key is-fail">People waiting</span>}
        <span>Drag the top of a bar to change that month.</span>
      </figcaption>
    </figure>
  );
}
