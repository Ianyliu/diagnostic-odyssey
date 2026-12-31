import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { answerCommitment } from "../answers";
import { COMMITMENT_STATEMENT, DECISIONS, buildCommitment, checkInMonths, commitmentJson, commitmentMarkdown } from "../commitmentDocument";
import { scale, ticks, useWidth } from "../components/figure";
import { LabPage, PlanSource } from "../components/LabFrame";
import { NumberField } from "../components/LabInputsEditor";
import { count, lowerFirst } from "../format";
import { inputSignature, labStore, type DecisionValue } from "../labStore";
import { checkIn, type Corridor, type CorridorMonth } from "../model/commitment";
import type { Lab } from "../useLab";
import { ArrivalsChoice } from "./CalendarPage";

export function CommitmentPage({ lab }: { lab: Lab }) {
  const { sentence, lines } = useMemo(() => answerCommitment(lab, lab.state), [lab]);
  const assumes = useMemo(() => buildCommitment(lab, lab.state, lab.known).checkInsAssume, [lab]);
  return (
    <LabPage
      id="commitment" lab={lab} answer={sentence}
      limits={<>
        <p>The corridor shows how many people should have come forward by each month if they keep coming in the pattern you chose and the pilot ends inside its limits. Leaving it means look again, not that the program failed.</p>
        <p>{COMMITMENT_STATEMENT}</p>
      </>}
    >
      <ArrivalsChoice lab={lab} />
      {lines && <CorridorFigure lines={lines} assumes={assumes} />}

      <CommitmentPaper lab={lab} />
      <PlanSource lab={lab} />
    </LabPage>
  );
}

/** What would be signed: the decision, its terms, and a copy to take away. */
export function CommitmentPaper({ lab }: { lab: Lab }) {
  const paper = useMemo(() => buildCommitment(lab, lab.state, lab.known), [lab]);
  const [message, setMessage] = useState("");
  const { state } = lab;
  const signature = inputSignature(lab);
  const decision = state.decision?.signature === signature ? state.decision.value : null;
  const stale = [
    ...(state.decision && decision === null ? ["decision"] : []),
    ...(state.agreed && state.agreed.signature !== signature ? ["challenge"] : [])
  ];

  const download = (kind: "md" | "json") => {
    const now = new Date().toISOString();
    const text = kind === "md" ? commitmentMarkdown(paper, now) : commitmentJson(lab, state, lab.known, now);
    let url: string | undefined;
    const anchor = document.createElement("a");
    try {
      url = URL.createObjectURL(new Blob([text], { type: kind === "md" ? "text/markdown" : "application/json" }));
      anchor.href = url;
      anchor.download = `pilot-commitment-draft-${now.slice(0, 10)}.${kind}`;
      document.body.append(anchor);
      anchor.click();
      setMessage("Download requested.");
    } catch {
      setMessage("The download could not start. Nothing was lost; try again.");
    } finally {
      anchor.remove();
      if (url) { const used = url; setTimeout(() => URL.revokeObjectURL(used), 1000); }
    }
  };

  return (
    <section className="lab-paper" aria-labelledby="commitment-paper">
      <h2 id="commitment-paper">The commitment</h2>
      <fieldset className="lab-choice">
        <legend>We will</legend>
        {(Object.keys(DECISIONS) as DecisionValue[]).map(value => (
          <label key={value}><input type="radio" name="lab-decision" checked={decision === value} onChange={() => labStore.set({ decision: { value, signature } })} /><span>{lowerFirst(DECISIONS[value])}</span></label>
        ))}
      </fieldset>
      {stale.length > 0 && <p className="lab-note">The plan has changed since your {stale.join(" and ")}, so {stale.length > 1 ? "they no longer apply" : "it no longer applies"}. <Link to="/lab/challenge">Challenge it again</Link></p>}
      {decision === "go" && paper.conditions.length > 0 && <p className="lab-note">There is still something to confirm before starting. Going ahead now means starting without it.</p>}
      {decision === "go-if" && paper.conditions.length === 0 && <p className="lab-note">There are no conditions yet. <Link to="/lab/challenge">The challenge</Link> helps you find them.</p>}

      <dl className="lab-terms">
        <div className="is-known">
          <dt>What we know</dt>
          <dd>
            {lab.known.length === 0 ? <span className="lab-empty">No reviewed evidence is cited</span> : (
              <ul>{lab.known.map(fact => <li key={fact.id}><Link to={fact.to}>{fact.text}</Link>. <small>{fact.caution}</small></li>)}</ul>
            )}
          </dd>
        </div>
        <Term name="The plan">{paper.plan}.</Term>
        <Term name="If our best guesses are right" assumed>{paper.expected}.</Term>
        <Term name="We promise to" items={paper.promise} empty="Nothing yet" />
        <Term name="We do not know" items={paper.unknown} assumed />
        <Term name="Before we start" items={paper.conditions} empty={<>No conditions set. <Link to="/lab/challenge">Find some in the challenge</Link></>} />
        <Term name="While it runs" items={[...paper.watch, ...paper.checkIns]} empty="No level of turnout keeps the promise" />
        <Term name="We accept that this could happen" items={paper.acceptedRisks} empty="No risks accepted yet" />
        <Term name="How sturdy it is">{paper.strength}. {paper.spread}</Term>
        <Term name="We find out first">{paper.findOutFirst}.</Term>
        <Term name={paper.teachIsExample ? "The pilot could show (example)" : "The pilot could show"}>{paper.teach}</Term>
      </dl>
      <div className="lab-actions">
        <button type="button" className="button" onClick={() => download("md")}>Download the draft</button>
        <button type="button" className="text-button" onClick={() => download("json")}>Download as JSON</button>
        <span role="status">{message}</span>
      </div>
    </section>
  );
}

function Term({ name, items, empty, assumed = false, children }: { name: string; items?: readonly string[]; empty?: ReactNode; assumed?: boolean; children?: ReactNode }) {
  return (
    <div className={assumed ? "is-assumed" : undefined}>
      <dt>{name}</dt>
      <dd>{items ? (items.length > 0 ? <ul>{items.map(item => <li key={item}>{item}</li>)}</ul> : <span className="lab-empty">{empty}</span>) : children}</dd>
    </div>
  );
}

export function CorridorFigure({ lines, assumes }: { lines: Corridor; assumes: string }) {
  const [ref, width] = useWidth();
  const { months, safe } = lines;
  const [month, setMonth] = useState(Math.min(3, months.length));
  const [seen, setSeen] = useState<number | null>(null);
  const narrow = width < 560;
  const left = narrow ? 46 : 60, right = width - 14, top = 16, height = 330, bottom = height - 44;
  const last = months[months.length - 1]!;
  const most = Math.max(10, last.plan, last.high ?? Math.max(last.plan, last.low ?? 0) * 1.4, seen ?? 0) * 1.08;
  const x = scale({ low: 0, high: months.length }, left, right);
  const y = scale({ low: 0, high: most }, bottom, top);
  const line = (list: readonly CorridorMonth[], pick: (item: CorridorMonth) => number) => `M${x.at(0)} ${y.at(0)}${list.map(item => `L${x.at(item.month)} ${y.at(pick(item))}`).join("")}`;
  const area = (list: readonly CorridorMonth[]) => `${line(list, item => item.high ?? most)}${[...list].reverse().map(item => `L${x.at(item.month)} ${y.at(item.low ?? 0)}`).join("")}Z`;
  const at = months[Math.min(month, months.length) - 1]!;
  const status = seen === null ? null : checkIn(at, seen);
  const safely = seen !== null && safe !== null && checkIn(safe[at.month - 1]!, seen) === "inside";
  const checks = checkInMonths(months);

  return (
    <figure className="lab-figure">
      <div ref={ref}>
        <svg width={width} height={height} role="img" aria-label={`Running total of people who come forward. ${checks.map(item => `Month ${item.month}: ${item.low === null ? "no lower limit" : `at least ${count(item.low)}`}, ${item.high === null ? "no upper limit" : `at most ${count(item.high)}`}, plan ${count(item.plan)}`).join(". ")}.`}>
          {ticks({ low: 0, high: most }, 4).map(value => (
            <g key={value}><line className="lab-grid" x1={left} x2={right} y1={y.at(value)} y2={y.at(value)} /><text className="lab-tick" x={left - 8} y={y.at(value) + 4} textAnchor="end">{count(value)}</text></g>
          ))}
          <path className="lab-corridor" d={area(months)} />
          {safe && <path className="lab-corridor-safe" d={area(safe)} />}
          {last.low !== null && <path className="lab-corridor-edge" d={line(months, item => item.low ?? 0)} />}
          {last.high !== null && <path className="lab-corridor-edge" d={line(months, item => item.high ?? most)} />}
          <path className="lab-corridor-plan" d={line(months, item => item.plan)} />
          {checks.map(item => (
            <g key={item.month}>
              <line className="lab-check" x1={x.at(item.month)} x2={x.at(item.month)} y1={y.at(item.high ?? most)} y2={y.at(item.low ?? 0)} />
              {[item.low, item.high].map((value, index) => value !== null && <circle key={index} className="lab-check-dot" cx={x.at(item.month)} cy={y.at(value)} r={3.5} />)}
              {!narrow && item.high !== null && <text className="lab-check-label" x={x.at(item.month) - 8} y={y.at(item.high) - 6} textAnchor="end">{count(item.high)}</text>}
              {!narrow && item.low !== null && <text className="lab-check-label" x={x.at(item.month) + 8} y={y.at(item.low) + 16}>{count(item.low)}</text>}
            </g>
          ))}
          {seen !== null && <circle className={`lab-seen is-${status}`} cx={x.at(at.month)} cy={y.at(seen)} r={7} />}
          {ticks({ low: 0, high: months.length }, narrow ? 4 : 6).filter(Number.isInteger).map(value => <text key={value} className="lab-tick" x={x.at(value)} y={bottom + 20} textAnchor="middle">{value}</text>)}
          <text className="lab-axis-title" x={right} y={height - 6} textAnchor="end">Month</text>
        </svg>
      </div>
      <figcaption>
        <span className="lab-key is-plan">Plan</span>
        <span className="lab-key is-corridor">Works at your best guess for staffing and cost</span>
        {safe && <span className="lab-key is-safe">Works even with both at their worst</span>}
      </figcaption>
      <p className="lab-note lab-corridor-note">{assumes}</p>
      <div className="lab-checkin">
        <NumberField label="By month" value={month} min={1} max={months.length} onCommit={value => setMonth(Math.round(value ?? 1))} />
        <NumberField label="People who have come forward" value={seen} empty="try a number" min={0} max={1e8} onCommit={setSeen} />
        <p role="status">
          {status === null ? "Try a check-in: enter a total to see what it would mean."
            : status === "below" ? `${count(at.low! - seen!)} below the corridor. Review the plan.`
              : status === "above" ? `${count(seen! - at.high!)} above the corridor. Review the plan: more places, or a narrower offer.`
                : safely ? "Inside the corridor, even if staffing and cost turn out at their worst."
                  : "Inside the corridor, at your best guess for staffing and cost."}
        </p>
      </div>
    </figure>
  );
}
