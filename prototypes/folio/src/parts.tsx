import { createContext, useContext, useState, type ReactNode } from "react";
import type { FigureModel } from "@kit";
import { Blank, Figure, FigureRecord, RangeBar } from "./Figure.tsx";
import { useWorkspace } from "./workspace.tsx";

export const CHAPTERS = [
  { id: "cover", number: "", title: "Cover" },
  { id: "measured", number: "1", title: "What is measured" },
  { id: "here", number: "2", title: "What it is like here" },
  { id: "gap", number: "", title: "The gap" },
  { id: "assumed", number: "3", title: "What we are assuming" },
  { id: "unknown", number: "4", title: "What nobody has measured" },
  { id: "brief", number: "5", title: "The brief" }
] as const;

export type ChapterId = (typeof CHAPTERS)[number]["id"];

/** Which chapter the reader is in, shared between the document and the top bar. */
const ActiveChapterContext = createContext<{ active: ChapterId; setActive: (id: ChapterId) => void } | null>(null);

export function ActiveChapterProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<ChapterId>("cover");
  return <ActiveChapterContext.Provider value={{ active, setActive }}>{children}</ActiveChapterContext.Provider>;
}

export function useActiveChapter() {
  const value = useContext(ActiveChapterContext);
  if (!value) throw new Error("useActiveChapter must be used inside ActiveChapterProvider");
  return value;
}

/** A passage of text with its notes beside it. On narrow screens the notes fold underneath. */
export function Block({ children, margin, wide = false, className = "" }: { children: ReactNode; margin?: ReactNode; wide?: boolean; className?: string }) {
  return (
    <div className={`block${wide ? " block-wide" : ""}${className ? ` ${className}` : ""}`}>
      <div className="block-text">{children}</div>
      {margin ? <div className="block-margin">{margin}</div> : null}
    </div>
  );
}

/** Margin notes for the figures in a passage: a drawn range each, or the full record of the chosen one. */
export function FigureNotes({ figures }: { figures: readonly (FigureModel | undefined)[] }) {
  const { pinned, pin } = useWorkspace();
  const present = figures.filter((figure): figure is FigureModel => figure !== undefined && figure.figureClass !== "missing");
  const chosen = present.find(figure => figure.id === pinned);
  if (chosen) return <FigureRecord figure={chosen} onClose={() => pin(null)} />;
  return (
    <ul className="notes">
      {present.map(figure => (
        <li key={figure.id} className="note">
          <RangeBar figure={figure} />
          <span className="note-label">{figure.label}</span>
        </li>
      ))}
    </ul>
  );
}

export function ChapterHeading({ id, children }: { id: ChapterId; children: ReactNode }) {
  const chapter = CHAPTERS.find(entry => entry.id === id);
  return (
    <h2 className="chapter-title" id={`title-${id}`}>
      {chapter?.number ? <span className="chapter-number">{chapter.number}</span> : null}
      {children}
    </h2>
  );
}

/** A reviewed national figure by id, or an empty bracket if the release does not carry it. */
export function National({ id, noun, again = false }: { id: string; noun?: ReactNode; again?: boolean }) {
  const { nationalById } = useWorkspace();
  const entry = nationalById.get(id);
  if (!entry) return <Blank id={id}>not in this release</Blank>;
  return noun === undefined ? <Figure figure={entry.figure} again={again} /> : <Figure figure={entry.figure} noun={noun} again={again} />;
}

/** A numbered plate: a table or map that opens in place for readers who want all of it. */
export function Plate({ id, number, title, invitation, children }: { id: string; number: number; title: string; invitation: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`plate${open ? " is-open" : ""}`} id={id}>
      <div className="inner plate-head">
        <p className="plate-title">
          <span className="plate-number">Plate {number}.</span> {title}
        </p>
        <button type="button" className="link-button" aria-expanded={open} aria-controls={`${id}-body`} onClick={() => setOpen(value => !value)}>
          {open ? "Close the plate" : invitation}
        </button>
      </div>
      {open ? (
        <div className="inner plate-body" id={`${id}-body`}>
          {children}
        </div>
      ) : null}
    </div>
  );
}
