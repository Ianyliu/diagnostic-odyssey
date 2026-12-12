import { useEffect, useRef, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Brief } from "./Brief.tsx";
import { Document } from "./Document.tsx";
import { ActiveChapterProvider, CHAPTERS, useActiveChapter } from "./parts.tsx";
import { applyTheme, currentTheme, type Theme } from "./theme.ts";

function ThemeButton({ className = "bar-button" }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>(currentTheme);
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        applyTheme(next);
        setTheme(next);
      }}
    >
      {next === "dark" ? "Dark" : "Light"}
      <span className="visually-hidden"> theme</span>
    </button>
  );
}

/** The contents list as a menu, for screens too narrow to keep it beside the text. */
function ContentsMenu() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const menu = useRef<HTMLDivElement>(null);
  const { active } = useActiveChapter();
  const here = CHAPTERS.find(chapter => chapter.id === active);
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);
  return (
    <div className="contents-menu" ref={menu}>
      <button type="button" className="bar-button" aria-expanded={open} aria-controls="contents-list" onClick={() => setOpen(value => !value)}>
        Contents
        {here && here.id !== "cover" ? <span className="contents-here">: {here.title}</span> : null}
      </button>
      {open ? (
        <nav id="contents-list" className="contents-sheet" aria-label="Contents">
          <ol>
            {CHAPTERS.map(chapter => (
              <li key={chapter.id}>
                <Link to={chapter.id === "cover" ? "/" : `/c/${chapter.id}`} onClick={() => setOpen(false)}>
                  {chapter.number ? <span className="contents-number">{chapter.number}</span> : null}
                  {chapter.title}
                </Link>
              </li>
            ))}
          </ol>
          <ThemeButton className="link-button sheet-theme" />
        </nav>
      ) : null}
    </div>
  );
}

function Bar() {
  const location = useLocation();
  const onBrief = location.pathname === "/brief";
  return (
    <header className="bar">
      <div className="bar-inner">
        <Link className="wordmark" to="/">Diagnostic Odyssey</Link>
        <span className="bar-title">{onBrief ? "The issued brief" : "Long COVID in West Virginia, a working brief"}</span>
        <div className="bar-actions">
          {onBrief ? null : <ContentsMenu />}
          <ThemeButton className="bar-button bar-theme" />
          {onBrief ? <Link className="button" to="/c/assumed">Back to the draft</Link> : <Link className="button" to="/brief">Issue brief</Link>}
        </div>
      </div>
    </header>
  );
}

export function App() {
  return (
    <ActiveChapterProvider>
      <button type="button" className="skip" onClick={() => document.getElementById("main")?.focus()}>Skip to the text</button>
      <Bar />
      <Routes>
        <Route path="/" element={<Document />} />
        <Route path="/c/:chapter" element={<Document />} />
        <Route path="/brief" element={<Brief />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ActiveChapterProvider>
  );
}
