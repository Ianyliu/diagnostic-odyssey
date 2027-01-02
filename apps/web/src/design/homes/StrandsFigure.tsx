import { useMemo, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { getBrowserMediaQuery, readMediaQueryMatches, subscribeToMediaQuery } from "../../browserMedia";
import { useEditionDrawer } from "../../components/EditionDrawerContext";
import { useArtifact } from "../../data/ArtifactContext";
import { LAB_ROUTE, labConceptsEnabled } from "../../data/labConcepts";
import { KIND_WORDS, RECORD_KINDS, looseRecords, openingRecord, type LooseRecord, type RecordKind } from "../records";
import { nearestStrand, strandPath, type Composition } from "../strands";

const narrowQuery = () => getBrowserMediaQuery("(max-width: 760px)");

/** Phones get a composition of their own instead of a small copy of the wide one. */
export function useNarrow(): boolean {
  return useSyncExternalStore(onChange => subscribeToMediaQuery(narrowQuery(), onChange), () => readMediaQueryMatches(narrowQuery()), () => false);
}

export function useRecords() {
  const { bundle, localContext, localContextStatus, scenario } = useArtifact();
  const records = useMemo(() => looseRecords({
    bundle, localContext: localContextStatus === "loaded" ? localContext : null, scenario, routeTo: labConceptsEnabled ? LAB_ROUTE.to : "/pilot"
  }), [bundle, localContext, localContextStatus, scenario]);
  const [chosen, choose] = useState<string | null>(null);
  const active = records.find(record => record.id === chosen) ?? openingRecord(records);
  return { records, active, choose: (record: LooseRecord) => choose(record.id) };
}

/**
 * One line for every record. The picture is for the eye and the pointer; the reader beneath it says the
 * same things in words and works from the keyboard, so the picture itself is hidden from assistive tools.
 */
export function StrandsFigure({ composition, active, onChoose, className = "", children }: {
  composition: Composition; active: LooseRecord | undefined; onChoose: (record: LooseRecord) => void; className?: string; children?: ReactNode;
}) {
  const { width, height, strands, down } = composition;
  const lines = useMemo(() => strands.map(strand => ({ ...strand, d: strandPath(strand.points, down) })), [strands, down]);
  const current = lines.find(line => line.record.id === active?.id);
  const point = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const near = nearestStrand(composition, { x: ((event.clientX - box.left) / box.width) * width, y: ((event.clientY - box.top) / box.height) * height }, down ? 14 : 12);
    if (near && near.id !== active?.id) onChoose(near);
  };
  return (
    <svg className={`dh-strands ${className}`} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" focusable="false" onPointerMove={event => { if (event.pointerType === "mouse") point(event); }} onPointerDown={point}>
      <g className="dh-strand-lines">
        {lines.map(({ record, d }) => <path key={record.id} d={d} className={`is-${record.kind}${record.kind === active?.kind ? " is-kin" : ""}`} />)}
      </g>
      <g className="dh-strand-starts">
        {lines.map(({ record, points }) => <circle key={record.id} cx={points[0]!.x} cy={points[0]!.y} r={down ? 1.7 : 2.6} className={`is-${record.kind}`} />)}
      </g>
      {current && (
        <g className={`dh-strand-active is-${current.record.kind}`}>
          <path d={current.d} className="is-casing" />
          <path d={current.d} />
          <circle cx={current.points[0]!.x} cy={current.points[0]!.y} r={down ? 4 : 6} />
        </g>
      )}
      {children}
    </svg>
  );
}

/** What the lines are, how many, and one of them read out. Pressing a kind shows its first record. */
export function RecordReader({ records, active, onChoose }: { records: readonly LooseRecord[]; active: LooseRecord | undefined; onChoose: (record: LooseRecord) => void }) {
  if (!active) return null;
  const kin = records.filter(record => record.kind === active.kind);
  const step = (by: number) => onChoose(kin[(kin.indexOf(active) + by + kin.length) % kin.length]!);
  return (
    <div className="dh-reader">
      <div className="dh-reader-kinds" role="group" aria-label="What the decision is made from">
        {RECORD_KINDS.map(kind => {
          const all = records.filter(record => record.kind === kind);
          if (all.length === 0) return null;
          const words = KIND_WORDS[kind];
          return (
            <button key={kind} type="button" className={`is-${kind}`} aria-pressed={kind === active.kind} onClick={() => { if (kind !== active.kind) onChoose(kind === "national" ? openingRecord(all)! : all[0]!); }}>
              <LineKey kind={kind} /><span><strong>{all.length}</strong> {all.length === 1 ? words.one : words.many}</span>
            </button>
          );
        })}
      </div>
      <p className="dh-reader-note">One line for each record. A thicker band means more records, not stronger evidence.</p>
      <div className={`dh-reader-record is-${active.kind}`}>
        <p aria-live="polite"><span className="dh-reader-figure">{active.figure}</span><span><b>{active.text}</b><small>{active.note}</small></span></p>
        <div className="dh-reader-actions">
          <button type="button" aria-label="Previous record" onClick={() => step(-1)}><span aria-hidden="true">‹</span></button>
          <span>{kin.indexOf(active) + 1} of {kin.length}</span>
          <button type="button" aria-label="Next record" onClick={() => step(1)}><span aria-hidden="true">›</span></button>
          <Link to={active.to}>{active.kind === "missing" ? "Why it is missing" : active.kind === "assumed" ? "Change it" : "Open the record"}</Link>
        </div>
      </div>
    </div>
  );
}

/** Solid is known, dashed is assumed, dotted is missing: the rule set on 29 December 2026. */
export function LineKey({ kind }: { kind: RecordKind }) {
  return <svg className={`dh-line-key is-${kind}`} viewBox="0 0 34 6" aria-hidden="true" focusable="false"><line x1="2" y1="3" x2="32" y2="3" /></svg>;
}

/** Names the one live edition, and opens the list of planned ones: the product is wider than one condition. */
export function EditionLine() {
  const { openEdition } = useEditionDrawer();
  return (
    <button type="button" className="dh-edition" aria-haspopup="dialog" onClick={() => openEdition()}>
      <span>First edition: Long COVID, United States and West Virginia</span> <b>What comes next</b>
    </button>
  );
}
