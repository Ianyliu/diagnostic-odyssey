import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { answerCommitment } from "../answers";
import { COMMITMENT_STATEMENT, DECISIONS, buildCommitment, checkInMonths, commitmentJson, commitmentMarkdown } from "../commitmentDocument";
import { scale, ticks, useWidth } from "../components/figure";
import { LabPage, PlanSource } from "../components/LabFrame";
import { NumberField } from "../components/LabInputsEditor";
import { count } from "../format";
import { labStore, type Decision } from "../labStore";
import { checkIn, type CorridorMonth } from "../model/commitment";
import type { Lab } from "../useLab";

export function CommitmentPage({ lab }: { lab: Lab }) {
  const { sentence, months } = useMemo(() => answerCommitment(lab, lab.state), [lab]);
  const document_ = useMemo(() => buildCommitment(lab, lab.state, lab.known), [lab]);
  const [message, setMessage] = useState("");
  const { state } = lab;

  const download = (kind: "md" | "json") => {
    const now = new Date().toISOString();
    const text = kind === "md" ? commitmentMarkdown(document_, now) : commitmentJson(lab, state, lab.known, now);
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
    <LabPage
      id="commitment" lab={lab} answer={sentence}
      limits={<>
        <p>The corridor shows how many people should have come forward by each month for the promise still to be within reach, if they keep coming in the pattern you assumed. Leaving it means stop and think, not that the program failed.</p>
        <p>{COMMITMENT_STATEMENT}</p>
      </>}
    >
      {months && <Corridor months={months} />}

      <section className="lab-paper" aria-labelledby="commitment-paper">
        <h2 id="commitment-paper">The commitment</h2>
        <fieldset className="lab-choice">
          <legend>We will</legend>
          {(Object.keys(DECISIONS) as Decision[]).map(value => (
            <label key={value}><input type="radio" name="lab-decision" checked={state.decision === value} onChange={() => labStore.set({ decision: value })} /><span>{DECISIONS[value].replace(/^./, letter => letter.toLowerCase())}</span></label>
          ))}
        </fieldset>
        {state.agreed && document_.strength.startsWith("Not tested") && <p className="lab-note">The plan has changed since you challenged it, so those conditions no longer apply. <Link to="/lab/challenge">Challenge it again</Link></p>}
        {state.decision === "go" && document_.conditions.length > 0 && <p className="lab-note">You set {document_.conditions.length === 1 ? "a condition" : "conditions"} in the challenge. Going ahead regardless means dropping {document_.conditions.length === 1 ? "it" : "them"}.</p>}
        {state.decision === "go-if" && document_.conditions.length === 0 && <p className="lab-note">There are no conditions yet. <Link to="/lab/challenge">The challenge</Link> helps you find them.</p>}

        <dl className="lab-terms">
          <div className="is-known">
            <dt>What we know</dt>
            <dd>
              {lab.known.length === 0 ? <span className="lab-empty">No reviewed evidence is cited</span> : (
                <ul>{lab.known.map(fact => <li key={fact.id}><Link to={fact.to}>{fact.text}</Link>. <small>{fact.caution}</small></li>)}</ul>
              )}
            </dd>
          </div>
          <Term name="The plan">{document_.plan}.</Term>
          <Term name="If our best guesses are right" assumed>{document_.expected}.</Term>
          <Term name="We promise to" items={document_.promise} empty="Nothing yet" />
          <Term name="We do not know" items={document_.unknown} assumed />
          <Term name="We start only if" items={document_.conditions} empty={<>No conditions set. <Link to="/lab/challenge">Find some in the challenge</Link></>} />
          <Term name="We accept that this could happen" items={document_.acceptedRisks} empty="No risks accepted yet" />
          <Term name="How sturdy it is">{document_.strength}.</Term>
          <Term name="We find out first">{document_.findOutFirst}.</Term>
          <Term name="We check in" items={document_.checkIns} empty="No level of turnout keeps the promise" />
          <Term name="The pilot could show">{document_.teach}</Term>
        </dl>
        <div className="lab-actions">
          <button type="button" className="button" onClick={() => download("md")}>Download the draft</button>
          <button type="button" className="text-button" onClick={() => download("json")}>Download as JSON</button>
          <span role="status">{message}</span>
        </div>
      </section>
      <PlanSource lab={lab} />
    </LabPage>
  );
}

function Term({ name, items, empty, assumed = false, children }: { name: string; items?: readonly string[]; empty?: React.ReactNode; assumed?: boolean; children?: React.ReactNode }) {
  return (
    <div className={assumed ? "is-assumed" : undefined}>
      <dt>{name}</dt>
      <dd>{items ? (items.length > 0 ? <ul>{items.map(item => <li key={item}>{item}</li>)}</ul> : <span className="lab-empty">{empty}</span>) : children}</dd>
    </div>
  );
}

function Corridor({ months }: { months: readonly CorridorMonth[] }) {
  const [ref, width] = useWidth();
  const [month, setMonth] = useState(Math.min(3, months.length));
  const [seen, setSeen] = useState<number | null>(null);
  const narrow = width < 560;
  const left = narrow ? 46 : 60, right = width - 14, top = 16, height = 330, bottom = height - 44;
  const last = months[months.length - 1]!;
  const top_ = Math.max(10, last.plan, last.high ?? last.plan * 1.4, seen ?? 0) * 1.08;
  const x = scale({ low: 0, high: months.length }, left, right);
  const y = scale({ low: 0, high: top_ }, bottom, top);
  const lowLine = months.map(item => [item.month, item.low ?? 0] as const);
  const highLine = months.map(item => [item.month, item.high ?? top_] as const);
  const path = (line: readonly (readonly [number, number])[]) => [[0, 0] as const, ...line].map(([m, v], index) => `${index === 0 ? "M" : "L"}${x.at(m)} ${y.at(v)}`).join(" ");
  const area = `${path(highLine)} ${[...lowLine].reverse().map(([m, v]) => `L${x.at(m)} ${y.at(v)}`).join(" ")} Z`;
  const at = months[Math.min(month, months.length) - 1]!;
  const status = seen === null ? null : checkIn(at, seen);
  const checks = checkInMonths(months);

  return (
    <figure className="lab-figure">
      <div ref={ref}>
        <svg width={width} height={height} role="img" aria-label={`Running total of people who come forward. ${checks.map(item => `Month ${item.month}: ${item.low === null ? "no lower limit" : `at least ${count(item.low)}`}, ${item.high === null ? "no upper limit" : `at most ${count(item.high)}`}, plan ${count(item.plan)}`).join(". ")}.`}>
          {ticks({ low: 0, high: top_ }, 4).map(value => (
            <g key={value}><line className="lab-grid" x1={left} x2={right} y1={y.at(value)} y2={y.at(value)} /><text className="lab-tick" x={left - 8} y={y.at(value) + 4} textAnchor="end">{count(value)}</text></g>
          ))}
          <path className="lab-corridor" d={area} />
          {at.low !== null && <path className="lab-corridor-edge" d={path(lowLine)} />}
          {at.high !== null && <path className="lab-corridor-edge" d={path(highLine)} />}
          <path className="lab-corridor-plan" d={path(months.map(item => [item.month, item.plan] as const))} />
          {checks.map(item => (
            <g key={item.month}>
              <line className="lab-check" x1={x.at(item.month)} x2={x.at(item.month)} y1={y.at(item.high ?? item.plan)} y2={y.at(item.low ?? item.plan)} />
              {[item.low, item.high].map((value, index) => value !== null && <circle key={index} className="lab-check-dot" cx={x.at(item.month)} cy={y.at(value)} r={3.5} />)}
              {!narrow && item.high !== null && <text className="lab-check-label" x={x.at(item.month) - 8} y={y.at(item.high) - 6} textAnchor="end">{count(item.high)}</text>}
              {!narrow && item.low !== null && <text className="lab-check-label" x={x.at(item.month) + 8} y={y.at(item.low) + 16}>{count(item.low)}</text>}
            </g>
          ))}
          {!narrow && <text className="lab-corridor-word" x={right - 6} y={y.at(((last.low ?? 0) + last.plan) / 2) + 4} textAnchor="end">keep going</text>}
          {seen !== null && <circle className={`lab-seen is-${status}`} cx={x.at(at.month)} cy={y.at(seen)} r={7} />}
          {ticks({ low: 0, high: months.length }, narrow ? 4 : 6).filter(Number.isInteger).map(value => <text key={value} className="lab-tick" x={x.at(value)} y={bottom + 20} textAnchor="middle">{value}</text>)}
          <text className="lab-axis-title" x={right} y={height - 6} textAnchor="end">Month</text>
        </svg>
      </div>
      <figcaption>
        <span className="lab-key is-plan">Plan</span>
        <span className="lab-key is-corridor">Promise still within reach</span>
      </figcaption>
      <div className="lab-checkin">
        <NumberField label="By month" value={month} min={1} max={months.length} onCommit={value => setMonth(Math.round(value ?? 1))} />
        <NumberField label="People who have come forward" value={seen} optional min={0} max={1e8} onCommit={setSeen} />
        <p role="status">
          {status === null ? "Try a check-in: enter a total to see what it would mean."
            : status === "inside" ? "Inside the corridor. Keep going."
              : status === "below" ? `Below the corridor by ${count(at.low! - seen!)}. Stop and rethink.`
                : `Above the corridor by ${count(seen! - at.high!)}. Stop and rethink: more places, or a narrower offer.`}
        </p>
      </div>
    </figure>
  );
}
