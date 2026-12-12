import type { RefObject } from "react";
import { figureById } from "../model/evidence.ts";
import { peopleField, people, usd, workingFor } from "../model/planView.ts";
import { BLANK_KIND_LABEL, standingBlanks } from "../model/unknowns.ts";
import { hrefFor } from "../router.ts";
import { useStore } from "../state.tsx";
import { PeopleFieldView, Pictogram, Whisker } from "../ui/charts.tsx";
import { Blank, Ink, Legend, Pencil, Result } from "../ui/materials.tsx";
import { familyScaleMax } from "../model/evidence.ts";

export function Home({ headingRef }: { headingRef: RefObject<HTMLHeadingElement | null> }) {
  const { figures, state, result, evidence } = useStore();
  const population = figureById(figures, "meps24-current-long-covid-population");
  const total = figureById(figures, "meps24-gross-all-cause-spending-total");
  const mean = figureById(figures, "meps24-gross-all-cause-spending-mean");
  const paperwork = figureById(figures, "meps24-healthcare-paperwork-time-mean");
  const distress = figureById(figures, "meps24-k6-serious-distress");
  const working = result ? workingFor(state.scenario, result) : null;
  const field = result ? peopleField(state.scenario.eligible_population, result) : null;
  const blanks = standingBlanks(evidence.bundle);

  return (
    <>
      <section className="wrap hero" aria-labelledby="home-title">
        <div>
          <p className="kicker rise">Edition 01 · <b>Long COVID</b> · U.S. national evidence with West Virginia context</p>
          <h1 id="home-title" ref={headingRef} tabIndex={-1} className="rise rise-2">
            Every health plan is part <span className="h-ink">evidence</span>, part <span className="h-you">assumption</span> and part <span className="h-blank">unknown</span>.
          </h1>
          <p className="hero-sub rise rise-3">Most plans hide which is which. This one shows it.</p>
          <p className="hero-copy rise rise-3">
            Diagnostic Odyssey turns reviewed Long COVID evidence into a pilot plan you can defend line by line: evidence printed in black, your assumptions in colour, and what nobody knows yet left blank.
          </p>
          <div className="hero-actions rise rise-4">
            <a className="btn btn-solid" href={hrefFor("plan")}>Sketch a pilot <span className="arrow" aria-hidden="true">→</span></a>
            <a className="btn btn-quiet" href={hrefFor("known")}>See what is known</a>
          </div>
        </div>

        <article className="sheet plan-card rise rise-3" aria-labelledby="plan-card-title">
          <div className="plan-card-head">
            <h2 id="plan-card-title" className="kicker">A plan, in one paragraph. Try changing it.</h2>
            <span className="tag tag-you">Live</span>
          </div>
          <div className="plan-prose">
            <p>
              In 2024, an estimated <Ink figure={population} note={1} /> U.S. adults aged 18⁠–⁠64 reported current Long COVID.
              Their health care spending, from all causes, came to <Ink figure={total} note={2} />.
            </p>
            <p>
              Suppose a West Virginia program assumes <Pencil field="eligible_population" /> adults could be eligible and aims to reach <Pencil field="reach" /> of them, with modeled capacity for <Pencil field="capacity" />.
              {result && working ? (
                <>
                  {" "}It would serve <Result fact="plan.reached_participants#home" text={people(result.reached_participants)} working={working.reached} /> participants
                  {result.capacity_gap > 0 ? <>, leaving <Result fact="plan.capacity_gap#home" text={people(result.capacity_gap)} working={working.gap} /> intended participants beyond modeled capacity</> : null}
                  , for a resource requirement of <Result fact="plan.program_resource_requirement#home" text={usd(result.program_resource_requirement)} working={working.resources} />.
                </>
              ) : <> The current draft cannot be calculated; open Strategy Lab to see why.</>}
            </p>
            <p>
              Whether that would change anyone's spending, time or distress: <Blank title={blanks[0]?.question ?? "Pilot effect"} why={blanks[0]?.why ?? ""} fill={blanks[0]?.fill ?? ""} />
            </p>
          </div>
          <p className="footnotes">
            <sup>1, 2</sup> Reviewed national estimates (AHRQ MEPS 2024, U.S. adults aged 18⁠–⁠64). They are not West Virginia figures, and no number in the plan is derived from them.
          </p>
          <Legend />
        </article>
      </section>

      <section className="section" aria-labelledby="known-title">
        <div className="wrap">
          <div className="section-head">
            <p className="kicker"><span className="glyph glyph-ink" aria-hidden="true" /> Known</p>
            <h2 id="known-title">The burden, each in its own units.</h2>
            <p>Three reviewed national figures. Money, time and distress are measured differently, so they are shown apart and never added into one score.</p>
          </div>
          <div className="ledgers">
            <div className="ledger">
              <p className="kicker">Money</p>
              <p className="ledger-figure"><Ink figure={mean} /><span className="unit">per person</span></p>
              <p className="ledger-what">Mean health care spending from all causes in 2024.</p>
              <Whisker figure={mean} max={familyScaleMax(figures, mean)} />
              <p className="ledger-ci">{mean.intervalText}</p>
              {mean.typicalRange ? <p className="small">Median <b className="mono" data-fact={`${mean.id}.p50`}>{mean.typicalRange.p50}</b>; the middle half spent <span className="mono" data-fact={`${mean.id}.p25`}>{mean.typicalRange.p25}</span>–<span className="mono" data-fact={`${mean.id}.p75`}>{mean.typicalRange.p75}</span> (Typical Range, not a confidence interval).</p> : null}
              <p className="ledger-caution">{mean.caution}</p>
            </div>
            <div className="ledger">
              <p className="kicker">Time</p>
              <p className="ledger-figure"><Ink figure={paperwork} /><span className="unit">hours a year</span></p>
              <p className="ledger-what">Mean annualized hours on health care paperwork and navigation.</p>
              <Whisker figure={paperwork} max={familyScaleMax(figures, paperwork)} />
              <p className="ledger-ci">{paperwork.intervalText}</p>
              {paperwork.typicalRange ? <p className="small">Median <b className="mono" data-fact={`${paperwork.id}.p50`}>{paperwork.typicalRange.p50}</b> hours; the middle half reported <span className="mono" data-fact={`${paperwork.id}.p25`}>{paperwork.typicalRange.p25}</span>–<span className="mono" data-fact={`${paperwork.id}.p75`}>{paperwork.typicalRange.p75}</span> (Typical Range).</p> : null}
              <p className="ledger-caution">{paperwork.caution}</p>
            </div>
            <div className="ledger">
              <p className="kicker">Distress</p>
              <p className="ledger-figure"><Ink figure={distress} /></p>
              <p className="ledger-what">Met the K6 threshold for serious psychological distress.</p>
              <Pictogram figure={distress} />
              <p className="ledger-ci">{distress.intervalText} · one dot per percentage point</p>
              <p className="ledger-caution">{distress.caution}</p>
            </div>
            <div className="ledger">
              <p className="kicker">Work and function</p>
              <div className="ledger-blank">
                <span className="tag tag-blank">{BLANK_KIND_LABEL["not-measured"]}</span>
                <p className="small">No work or function measures are released in Edition 01, and nothing stands in for them.</p>
              </div>
            </div>
          </div>
          <div className="known-foot">
            <p>National estimates for U.S. adults aged 18⁠–⁠64 with current Long COVID (MEPS 2024). They are not West Virginia figures.</p>
            <a className="linkish" href={hrefFor("known")}>All {figures.length} reviewed estimates and the West Virginia ground →</a>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="assumed-title">
        <div className="wrap assumed-teaser">
          <div>
            <div className="section-head">
              <p className="kicker"><span className="glyph glyph-you" aria-hidden="true" /> Assumed</p>
              <h2 id="assumed-title">A pilot is a set of numbers you choose.</h2>
              <p>Reach, capacity, time to recognition, cost. Everything in colour is yours to set and yours to defend; the arithmetic is shown, and none of it is evidence of effect.</p>
            </div>
            {result && working ? (
              <dl className="teaser-figures">
                <div><dt>Intended participants</dt><dd><Result fact="plan.intended_reach#teaser" text={people(result.intended_reach)} working={working.intended} /></dd></div>
                <div><dt>Within modeled capacity</dt><dd><Result fact="plan.reached_participants#teaser" text={people(result.reached_participants)} working={working.reached} /></dd></div>
                <div><dt>Beyond modeled capacity</dt><dd><Result fact="plan.capacity_gap#teaser" text={people(result.capacity_gap)} working={working.gap} /></dd></div>
                <div><dt>Resource requirement</dt><dd><Result fact="plan.program_resource_requirement#teaser" text={usd(result.program_resource_requirement)} working={working.resources} /></dd></div>
              </dl>
            ) : null}
            <a className="btn btn-you" href={hrefFor("plan")}>Open Strategy Lab <span className="arrow" aria-hidden="true">→</span></a>
          </div>
          <div className="sheet picture-teaser">
            {field && result ? <PeopleFieldView field={field} result={result} /> : <p className="muted">The current draft cannot be drawn.</p>}
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="unknown-title">
        <div className="wrap">
          <div className="section-head">
            <p className="kicker"><span className="glyph glyph-blank" aria-hidden="true" /> Unknown</p>
            <h2 id="unknown-title">Some blanks no arithmetic can fill.</h2>
            <p>They stay blank until the right evidence exists. Other gaps are local and can be asked about today.</p>
          </div>
          <div className="blank-row">
            {blanks.map(blank => (
              <article className="blank-box" key={blank.id}>
                <span className={`tag tag-blank kind kind-${blank.kind}`}><span className="kind-glyph" aria-hidden="true" />{BLANK_KIND_LABEL[blank.kind]}</span>
                <h3>{blank.question}</h3>
                <div className="empty" aria-hidden="true">blank</div>
              </article>
            ))}
          </div>
          <div className="known-foot">
            <p>Six local questions can be started now: three from Strategy Lab assumptions, three from national findings.</p>
            <a className="linkish" href={hrefFor("unknown")}>See the questions →</a>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="brief-title">
        <div className="wrap brief-teaser">
          <div className="section-head">
            <p className="kicker"><span className="glyph glyph-sheet" aria-hidden="true" /> Planning Brief</p>
            <h2 id="brief-title">Everything above, on one sheet.</h2>
            <p>The Brief is built by Diagnostic Odyssey's own Planning Brief composer, so it carries the same reviewed figures, requests, boundaries and JSON as the production workspace.</p>
            <div><a className="btn btn-solid" href={hrefFor("brief")}>Open the Planning Brief <span className="arrow" aria-hidden="true">→</span></a></div>
          </div>
          <div className="sheet mini-sheet" aria-hidden="true">
            <p className="kicker">Planning Brief · Edition 01</p>
            <div className="mini-band"><span className="kicker">Known</span><div className="mini-lines"><i /><i /><i className="w60" /></div></div>
            <div className="mini-band"><span className="kicker">Assumed</span><div className="mini-lines you"><i /><i className="w80" /><i className="w40" /></div></div>
            <div className="mini-band"><span className="kicker">Unknown</span><div className="mini-lines blank"><i /><i className="w70" /></div></div>
          </div>
        </div>
      </section>
    </>
  );
}
