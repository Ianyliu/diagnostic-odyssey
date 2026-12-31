import { useId, useMemo } from "react";
import { WorkspaceDisclosure } from "../../components/WorkspaceDisclosure";
import { answerCalendar, type CalendarAnswer } from "../answers";
import { Handle, Hatch, scale, ticks, useWidth } from "../components/figure";
import { LabPage } from "../components/LabFrame";
import { count, people, plural } from "../format";
import { labStore, planSignature } from "../labStore";
import { clearTheLine, type ArrivalPattern, type StaffingPattern } from "../model/calendar";
import type { Lab } from "../useLab";

const ARRIVALS: readonly [ArrivalPattern, string][] = [["even", "Evenly"], ["slow-start", "Slowly at first"], ["early-rush", "Mostly early"]];
const STAFFING: readonly [StaffingPattern, string][] = [["build-up", "Built up over four months"], ["late-opening", "Opened in month four"], ["even", "Full from day one"]];

export function CalendarPage({ lab }: { lab: Lab }) {
  const answer = useMemo(() => answerCalendar(lab, lab.state), [lab]);
  const { result, arrivals, places, yearlyTurnedAway } = answer;
  const { state, plan } = lab;
  const drawn = state.drawnPlaces?.for === planSignature(plan);
  const setPlaces = (next: readonly number[]) => labStore.set({ drawnPlaces: { for: planSignature(plan), places: next } });
  const firstOpen = result.months.find(month => month.waiting > 0)?.month ?? 1;
  const cleared = result.stillWaiting > 0 ? clearTheLine(arrivals, places, Math.min(firstOpen + 1, places.length)) : null;
  const extra = cleared ? cleared.reduce((a, b) => a + b, 0) - result.totalPlaces : 0;

  return (
    <LabPage
      id="calendar" lab={lab} answer={answer.sentence}
      limits={<>
        <p>This is a simple line: first come, first served. It assumes nobody gives up while waiting and nobody needs a second place. Real lines lose people, so the waiting shown here is not a forecast.</p>
        <p>Strategy Lab compares yearly totals only. This view uses the same totals and adds when places open and when people come forward. Both patterns are your assumptions.</p>
      </>}
    >
      <div className="lab-choices">
        <fieldset className="lab-choice">
          <legend>People come forward</legend>
          {ARRIVALS.map(([value, label]) => (
            <label key={value}><input type="radio" name="lab-arrivals" checked={state.arrivals === value} onChange={() => labStore.set({ arrivals: value })} /><span>{label}</span></label>
          ))}
        </fieldset>
        <fieldset className="lab-choice">
          <legend>Places are</legend>
          {STAFFING.map(([value, label]) => (
            <label key={value}><input type="radio" name="lab-staffing" checked={!drawn && state.staffing === value} onChange={() => labStore.set({ staffing: value, drawnPlaces: null })} /><span>{label}</span></label>
          ))}
          {drawn && <span className="lab-choice-note">Set by hand</span>}
        </fieldset>
      </div>

      <CalendarFigure answer={answer} onPlaces={setPlaces} />

      <div className="lab-compare">
        <div>
          <h2>What the yearly total says</h2>
          <p>{yearlyTurnedAway === 0 ? "Everyone fits." : `${count(yearlyTurnedAway)} people do not fit.`}</p>
          <small>{count(result.totalArrivals)} people, {count(plan.places)} places</small>
        </div>
        <div>
          <h2>What the calendar says</h2>
          <p>{result.stillWaiting === 0 ? "Everyone starts." : `${count(result.stillWaiting)} never start.`}{result.longestWait > 0 && ` Some wait ${plural(result.longestWait, "month")}.`}</p>
          <small>{count(result.totalPlaces)} places open in time{result.unused > 0 ? `, ${count(result.unused)} of them empty` : ""}</small>
        </div>
      </div>

      {cleared && extra > 0 && (
        <div className="lab-suggest">
          <p><strong>{count(extra)} more places</strong>, spread evenly from month {Math.min(firstOpen + 1, places.length)}, would let everyone start before the end.</p>
          <button type="button" className="button secondary" onClick={() => setPlaces(cleared)}>Add them to the calendar</button>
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
  const topValue = Math.max(10, ...months.map(month => Math.max(month.arrive, month.places))) * 1.15;
  // People waiting hang below the axis on the same scale as the places above it, so heights compare.
  const waitValue = Math.max(result.longestLine.people, topValue * 0.35);
  const drawn = narrow ? 330 : 380, middle = 16 + (drawn * topValue) / (topValue + waitValue), height = 16 + drawn + 46;
  const up = scale({ low: 0, high: topValue }, middle, 16);
  const down = scale({ low: 0, high: waitValue }, middle, 16 + drawn);
  const slot = (right - left) / months.length;
  const at = (index: number) => left + slot * index;
  const bar = Math.max(6, slot * 0.62);
  const step = topValue > 1000 ? 25 : topValue > 200 ? 10 : 1;
  const everyLabel = slot < 24 ? 3 : 1;
  const setMonth = (index: number, value: number) => onPlaces(places.map((current, position) => (position === index ? value : current)));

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
          {months.map((month, index) => month.waiting > 0 && (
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
                  along="y" cx={x + bar / 2} cy={y} label={`Places in month ${month.month}`} value={month.places} valueText={`${count(month.places)} places, ${people(month.waiting)} waiting`}
                  min={0} max={Math.round(topValue * 2)} step={step} toValue={up.back} onChange={value => setMonth(index, value)}
                >
                  <rect className="lab-grip is-chosen" x={x + bar / 2 - Math.min(12, bar / 2)} y={y - 4} width={Math.min(24, bar)} height={8} rx={4} />
                </Handle>
              </g>
            );
          })}
          <path className="lab-arrivals" d={months.map((month, index) => `${index === 0 ? "M" : "L"}${at(index)} ${up.at(month.arrive)}H${at(index + 1)}`).join("")} />
          <line className="lab-axis" x1={left} x2={right} y1={middle} y2={middle} />
          {result.longestLine.people > 0 && (() => {
            const index = result.longestLine.month - 1;
            const x = at(index) + slot / 2;
            const nearEnd = x > right - 60;
            return <text className="lab-wait-label" x={nearEnd ? right : Math.max(left + 40, x)} y={down.at(result.longestLine.people) + 16} textAnchor={nearEnd ? "end" : "middle"}>{count(result.longestLine.people)} waiting</text>;
          })()}
        </svg>
      </div>
      <figcaption>
        <span className="lab-key is-places">Places open</span>
        <span className="lab-key is-used">Places used</span>
        <span className="lab-key is-arrivals">People who come forward</span>
        <span className="lab-key is-fail">People waiting</span>
        <span>Drag the top of a bar to change that month.</span>
      </figcaption>
    </figure>
  );
}
