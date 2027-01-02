import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { reducedMotionRequested, sessionStorageOrNull } from "../../pages/openingMotion";
import { strategyLabHome } from "../designStore";
import { RECORD_KINDS, KIND_WORDS, type LooseRecord } from "../records";
import { VOYAGE_STOPS, confluence, voyage, voyageLanes, type Composition } from "../strands";
import { PARTNERS, PlatformStory } from "./PlatformStory";
import { EditionLine, RecordReader, StrandsFigure, useNarrow, useRecords } from "./StrandsFigure";

/** The lines draw themselves once per tab and design. Anyone who asked for less motion sees them finished. */
function useDrawnOnce(design: string): boolean {
  const key = `diagnostic-odyssey.drawn.${design}`;
  const [drawing, setDrawing] = useState(() => {
    if (reducedMotionRequested()) return false;
    try { return sessionStorageOrNull()?.getItem(key) !== "yes"; } catch { return false; }
  });
  useEffect(() => {
    if (!drawing) return;
    try { sessionStorageOrNull()?.setItem(key, "yes"); } catch { /* It may draw again next time. */ }
    const timer = window.setTimeout(() => setDrawing(false), 3200);
    return () => window.clearTimeout(timer);
  }, [drawing, key]);
  return drawing;
}

const countOf = (records: readonly LooseRecord[], kind: LooseRecord["kind"]) => records.filter(record => record.kind === kind).length;

/**
 * Hybrid, light. From 24 November: the centred question, its blue italic and the curves that cross. The
 * question is not November's: that one promised a cost the evidence cannot give. From
 * Clarity: the first screen already shows real figures. From 29 December: solid, dashed and dotted. New:
 * the curves are made of the records themselves, so the picture answers the headline: how much of the
 * answer is known, how much is assumed and how much is still missing.
 */
export function ConfluenceHome({ advisorAvailable }: { advisorAvailable: boolean }) {
  const narrow = useNarrow(), drawing = useDrawnOnce("confluence");
  const { records, active, choose } = useRecords();
  const composition = useMemo(() => confluence(records, narrow), [records, narrow]);
  return (
    <div className={`dh dh-platform dh-confluence${drawing ? " is-drawing" : ""}`}>
      <section className="dh-hero" aria-labelledby="overview-title">
        <div className="dh-inner dh-opening">
          <EditionLine />
          <h1 id="overview-title">What do we <em>really know</em> about chronic illness?</h1>
          <p className="dh-sub">Some of it is known, some is assumed and some is still missing. Diagnostic Odyssey keeps the three apart, for {PARTNERS}.</p>
          <div className="dh-actions">
            <a className="button" href="#dh-story">See how it works</a>
            <Link className="dh-ghost" to="/burden">Open the workspace</Link>
          </div>
        </div>
        <div className="dh-inner dh-weave">
          <StrandsFigure composition={composition} active={active} onChoose={choose}>
            {/* Gives the crossing its meaning: kinds are read side by side and never added up. */}
            {!narrow && <text className="dh-weave-note" x="570" y="66">read together, never combined</text>}
            <ConfluenceBrief records={records} narrow={narrow} />
          </StrandsFigure>
        </div>
        <div className="dh-inner"><RecordReader records={records} active={active} onChoose={choose} /></div>
      </section>
      <PlatformStory advisorAvailable={advisorAvailable} arrival />
    </div>
  );
}

/** The page the lines arrive at. It counts what came in, each on its own line. */
function ConfluenceBrief({ records, narrow }: { records: readonly LooseRecord[]; narrow: boolean }) {
  const rows = narrow ? [46, 93, 134, 160] : [68, 135, 192, 228];
  return (
    <g className="dh-strand-brief">
      <path className="is-page" d={narrow ? "M304 14H340L354 28V186H304Z" : "M1070 24H1194L1226 56V264H1070Z"} />
      <path className="is-fold" d={narrow ? "M340 14V28H354" : "M1194 24V56H1226"} />
      {RECORD_KINDS.map((kind, index) => (
        <g key={kind} className={`is-${kind}`}>
          {!narrow && <text x="1086" y={rows[index]! + 7}>{countOf(records, kind)}</text>}
          <line x1={narrow ? 311 : 1122} x2={narrow ? 346 : 1208} y1={rows[index]} y2={rows[index]} />
        </g>
      ))}
    </g>
  );
}

/** The route ends at a page, and each kind goes on as a line of its own. */
function VoyageBrief({ composition }: { composition: Composition }) {
  const arrivals = [...voyageLanes(composition, "end")];
  return (
    <g className="dh-strand-brief">
      <path className="is-page" d={composition.down ? "M36 478H122V518H36Z" : "M1122 8H1196L1224 36V148H1122Z"} />
      {!composition.down && <path className="is-fold" d="M1196 8V36H1224" />}
      {arrivals.map(([kind, at]) => <g key={kind} className={`is-${kind}`}>{composition.down ? <line x1={at.x} x2={at.x} y1="486" y2="508" /> : <line x1="1138" x2="1206" y1={at.y} y2={at.y} />}</g>)}
    </g>
  );
}

/**
 * Hybrid, dark. From 23 November: the midnight stage and the route that climbs to a brief. New: the route
 * is no longer a drawing of the menu. Loose records lie around it, and each kind joins at the stage that
 * gathers it, so the route grows with what is known, assumed and still missing.
 */
export function VoyageHome({ advisorAvailable }: { advisorAvailable: boolean }) {
  const narrow = useNarrow(), drawing = useDrawnOnce("voyage");
  const { records, active, choose } = useRecords();
  const composition = useMemo(() => voyage(records, narrow), [records, narrow]);
  return (
    <div className={`dh dh-platform dh-voyage${drawing ? " is-drawing" : ""}`}>
      <section className="dh-hero ink" aria-labelledby="overview-title">
        <div className="dh-inner dh-opening">
          <EditionLine />
          <h1 id="overview-title">From scattered evidence to <em>a decision you can explain.</em></h1>
          <p className="dh-sub">Decision intelligence for chronic illness. What is known, assumed and missing stays apart, for {PARTNERS}.</p>
          <div className="dh-actions">
            <a className="button" href="#dh-story">See how it works</a>
            <Link className="dh-ghost" to="/burden">Open the workspace</Link>
          </div>
        </div>
        <div className="dh-inner dh-route-map">
          <StrandsFigure composition={composition} active={active} onChoose={choose}>
            <VoyageBrief composition={composition} />
            <g className="dh-strand-stops">
              {[...voyageLanes(composition, "join")].map(([kind, at]) => <circle key={kind} cx={at.x} cy={at.y} r={narrow ? 5 : 7} className={`is-${kind}`} />)}
            </g>
          </StrandsFigure>
          <ol className="dh-stops">
            {VOYAGE_STOPS.map((stop, index) => {
              const many = stop.kind ? countOf(records, stop.kind) : 0;
              return (
                <li key={stop.to} className={`is-stop-${index}`}>
                  <Link to={stop.to === "/pilot" ? strategyLabHome("voyage") : stop.to}>
                    <b>{stop.label}</b>
                    <span>{stop.kind ? `${many} ${many === 1 ? KIND_WORDS[stop.kind].one : KIND_WORDS[stop.kind].many}` : "One page, each kind marked"}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
        <div className="dh-inner"><RecordReader records={records} active={active} onChoose={choose} /></div>
      </section>
      <PlatformStory advisorAvailable={advisorAvailable} arrival />
    </div>
  );
}
