import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";
import type { Scenario } from "@diagnostic-odyssey/contracts";
import { useArtifact } from "../../data/ArtifactContext";
import { formatEstimateInterval } from "../../data/formatEstimateValue";
import { formatPlanningCurrency, formatPlanningNumber } from "../../data/planningNumberFormatting";
import { PRIMARY_TIME_ID } from "../../data/headlineFindings";
import { recordFigure, type RecordKind } from "../records";
import { PlatformStory } from "./PlatformStory";
import { EditionLine, LineKey } from "./StrandsFigure";
import { measureLink, useReviewed } from "./shared";

/**
 * New. No artwork: the first screen is the thing a visitor would leave with. One page, written in plain
 * sentences from the loaded records, in which every claim is underlined by how well it is known. Hiding
 * the guesses shows how little is left, which is the point of the product.
 */

type Lens = "all" | "known" | "assumed" | "missing";
const LENSES: readonly { readonly id: Lens; readonly label: string; readonly said: string }[] = [
  { id: "all", label: "The whole page", said: "Showing the whole page." },
  { id: "known", label: "Only what is known", said: "Showing only what is known. The assumptions and the open questions are covered." },
  { id: "assumed", label: "Only what we assume", said: "Showing only the assumptions." },
  { id: "missing", label: "Only what is missing", said: "Showing only the open questions." }
];

export function PageHome({ advisorAvailable }: { advisorAvailable: boolean }) {
  const { scenario } = useArtifact();
  return (
    <div className="dh dh-platform dh-page">
      <section className="dh-hero" aria-labelledby="overview-title">
        <div className="dh-inner dh-opening">
          <EditionLine />
          <h1 id="overview-title">Show what you know. <em>Mark what you don’t.</em></h1>
          <p className="dh-sub">Diagnostic Odyssey turns scattered health evidence into one page a decision can rest on. A guess is never dressed as a fact.</p>
        </div>
        {scenario && <MarkedPage scenario={scenario} />}
      </section>
      <PlatformStory advisorAvailable={advisorAvailable} />
    </div>
  );
}

function Mark({ kind, to, children }: { kind: RecordKind; to: string; children: ReactNode }) {
  return <Link to={to} className={`dh-mark is-${kind}`}>{children}</Link>;
}

function MarkedPage({ scenario }: { scenario: Scenario }) {
  const [lens, setLens] = useState<Lens>("all");
  const { localContext, localContextStatus } = useArtifact();
  const { measure } = useReviewed();
  const result = useMemo(() => calculateScenario(scenario), [scenario]);
  const people = measure("meps24-current-long-covid-population"), spending = measure("meps24-gross-all-cause-spending-total"), time = measure(PRIMARY_TIME_ID);
  const local = (id: string) => (localContextStatus === "loaded" ? localContext?.indicators.find(record => record.indicator_id === id && typeof record.value === "number") : undefined);
  const shortage = local("wv.hrsa.primary-care.designated-distinct-count"), uninsured = local("wv.acs.uninsured_pct"), vehicle = local("wv.acs.no_vehicle_pct");
  const median = time?.distribution_summary?.p50;
  const shows = (kind: Exclude<Lens, "all">) => lens === "all" || lens === kind;
  return (
    <div className="dh-inner dh-sheet-wrap">
      <div className="dh-lens" role="group" aria-label="What the page shows">
        {LENSES.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={lens === id} onClick={() => setLens(id)}>
            {id !== "all" && <LineKey kind={id === "known" ? "national" : id} />}{label}
          </button>
        ))}
      </div>
      <p className="sr-only" role="status">{LENSES.find(item => item.id === lens)!.said}</p>
      <article className="dh-sheet" aria-labelledby="dh-sheet-title">
        <h2 id="dh-sheet-title">Should West Virginia pilot care navigation for Long COVID?</h2>
        <Claim shown={shows("known")} note={<>AHRQ MEPS, 2024. {[people, spending, time].flatMap(item => (item ? [formatEstimateInterval(item)] : [])).join("; ")}. Spending is for all causes.</>}>
          {people && <><Mark kind="national" to={measureLink(people)}>{recordFigure(people)} U.S. adults</Mark> ages 18 to 64 reported current Long COVID symptoms in 2024. </>}
          {spending && <>Their health care came to <Mark kind="national" to={measureLink(spending)}>{recordFigure(spending)}</Mark>, for all causes. </>}
          {time && <>Those asked about health care paperwork spent <Mark kind="national" to={measureLink(time)}>{recordFigure(time)}</Mark> a year on it, on average{median !== undefined ? `, though half spent ${median} or fewer` : ""}.</>}
        </Claim>
        <Claim shown={shows("known")} note={<>HRSA; Census ACS 2020–2024. Conditions for delivering care, not Long COVID cases.</>}>
          {shortage && uninsured && vehicle
            ? <>West Virginia has <Mark kind="local" to="/local-context">{formatPlanningNumber(shortage.value as number)} primary care shortage designations</Mark>. <Mark kind="local" to="/local-context">{(uninsured.value as number).toFixed(1)}%</Mark> of its people have no health insurance and <Mark kind="local" to="/local-context">{(vehicle.value as number).toFixed(1)}%</Mark> of its homes have no vehicle.</>
            : <>Local indicators for West Virginia are not available right now.</>}
        </Claim>
        <Claim shown={shows("assumed")} note={<>Planning numbers, yours to change in Strategy Lab. No evidence sets them.</>}>
          We assume <Mark kind="assumed" to="/pilot">{formatPlanningNumber(scenario.eligible_population)} people are eligible</Mark> and <Mark kind="assumed" to="/pilot">{formatPlanningNumber(scenario.reach * 100)}% come forward</Mark>. {formatPlanningNumber(scenario.capacity)} places would then serve {formatPlanningNumber(result.reached_participants)} of them for <Mark kind="assumed" to="/pilot">{formatPlanningCurrency(result.program_resource_requirement)}</Mark>.
        </Claim>
        <Claim shown={shows("missing")} note={<>No reviewed record loaded here answers these. Each can become a data request.</>}>
          We have no reviewed figure for <Mark kind="missing" to="/local-context">how many West Virginians have Long COVID</Mark>, and no reviewed evidence on <Mark kind="missing" to="/evidence">whether care navigation would change any of this</Mark>.
        </Claim>
        <footer>
          <Link className="button" to="/brief">Open the full Planning Brief</Link>
          <Link className="dh-quiet" to="/pilot">Change the assumptions</Link>
        </footer>
      </article>
    </div>
  );
}

/** A covered claim keeps its place on the page, so what is missing from the picture can be seen. */
function Claim({ shown, note, children }: { shown: boolean; note: ReactNode; children: ReactNode }) {
  return (
    <div className={shown ? "dh-claim" : "dh-claim is-covered"}>
      <p><span>{children}</span></p>
      <small>{note}</small>
    </div>
  );
}
