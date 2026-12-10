import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useArtifact } from "../data/ArtifactContext";
import { buildPaletteCommands, filterPaletteCommands, type PaletteCommand } from "../data/commandPalette";
import { useUncertaintyLens } from "./UncertaintyLens";
import "./CommandPalette.css";

function PaletteDialog({ advisorAvailable, onOpenRoadmap, onClose }: {
  advisorAvailable: boolean;
  onOpenRoadmap: () => void;
  onClose: () => void;
}) {
  const { bundle, localContext } = useArtifact();
  const lens = useUncertaintyLens();
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const commands = useMemo(() => buildPaletteCommands({ bundle, localContext, advisorAvailable }), [bundle, localContext, advisorAvailable]);
  const results = useMemo(() => filterPaletteCommands(commands, query), [commands, query]);
  const active = results[Math.min(activeIndex, results.length - 1)] ?? null;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousFocus = document.activeElement;
    if (!dialog.open) dialog.showModal();
    inputRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  useEffect(() => {
    document.getElementById(`${listId}-${active?.id ?? ""}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  const run = (command: PaletteCommand) => {
    onClose();
    if (command.run.type === "navigate") void navigate(command.run.to);
    else if (command.run.action === "toggle-uncertainty-lens") lens.toggle();
    else onOpenRoadmap();
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex(index => (results.length === 0 ? 0 : (Math.min(index, results.length - 1) + 1) % results.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(index => (results.length === 0 ? 0 : (Math.min(index, results.length - 1) - 1 + results.length) % results.length));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(Math.max(0, results.length - 1));
    } else if (event.key === "Enter" && active) {
      event.preventDefault();
      run(active);
    }
  };

  let lastGroup = "";
  return (
    <dialog
      ref={dialogRef}
      className="command-palette"
      aria-label="Search and commands"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === dialogRef.current) onClose(); }}
    >
      <div className="command-palette-panel">
        <input
          ref={inputRef}
          className="command-palette-input"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={active ? `${listId}-${active.id}` : undefined}
          aria-autocomplete="list"
          aria-label="Search pages, measures, indicators and assumptions"
          placeholder="Search pages, measures, indicators, assumptions…"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={event => { setQuery(event.target.value); setActiveIndex(0); }}
          onKeyDown={onKeyDown}
        />
        <ul id={listId} className="command-palette-list" role="listbox" aria-label="Results">
          {results.map(command => {
            const heading = command.group !== lastGroup ? command.group : null;
            lastGroup = command.group;
            const selected = command === active;
            return (
              <li
                key={command.id}
                id={`${listId}-${command.id}`}
                role="option"
                aria-selected={selected}
                className={"command-palette-option" + (selected ? " is-active" : "") + (heading ? " has-heading" : "")}
                data-group={heading ?? undefined}
                onMouseMove={() => setActiveIndex(results.indexOf(command))}
                onClick={() => run(command)}
              >
                <span>{command.label}</span>
                <small>{command.hint}</small>
              </li>
            );
          })}
        </ul>
        {results.length === 0 && <p className="command-palette-empty" role="status">Nothing matches “{query}”.</p>}
        <p className="command-palette-foot" aria-hidden="true">
          <kbd>↑</kbd><kbd>↓</kbd> move <kbd>Enter</kbd> open <kbd>Esc</kbd> close
        </p>
      </div>
    </dialog>
  );
}

/** Header search button plus the Ctrl/⌘ + K shortcut. The dialog is mounted only while open. */
export function CommandPalette({ advisorAvailable, onOpenRoadmap }: { advisorAvailable: boolean; onOpenRoadmap: () => void }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(current => !current);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <button
        type="button"
        className="command-palette-trigger"
        aria-label="Search"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        title="Search pages, measures and assumptions (Ctrl K)"
        onClick={() => setOpen(true)}
      >
        <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="8.6" cy="8.6" r="5.4" />
          <path d="M12.8 12.8L17 17" />
        </svg>
        <span>Search</span>
        <kbd aria-hidden="true">Ctrl K</kbd>
      </button>
      {open && createPortal(
        <PaletteDialog advisorAvailable={advisorAvailable} onOpenRoadmap={onOpenRoadmap} onClose={() => setOpen(false)} />,
        document.body
      )}
    </>
  );
}
