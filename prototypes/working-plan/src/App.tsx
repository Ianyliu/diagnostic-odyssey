import { useEffect, useRef, useState } from "react";
import { Brief } from "./pages/Brief.tsx";
import { Home } from "./pages/Home.tsx";
import { Known } from "./pages/Known.tsx";
import { Plan } from "./pages/Plan.tsx";
import { Unknown } from "./pages/Unknown.tsx";
import { hrefFor, useRoute, type RouteId } from "./router.ts";
import { loadFailure, StoreProvider, useStore } from "./state.tsx";

const TITLES: Record<RouteId, string> = {
  home: "Diagnostic Odyssey · Working Plan",
  known: "Known · Diagnostic Odyssey",
  plan: "Assumed · Strategy Lab · Diagnostic Odyssey",
  unknown: "Unknown · Diagnostic Odyssey",
  brief: "Planning Brief · Diagnostic Odyssey"
};

const TABS: { id: Exclude<RouteId, "home">; label: string; glyph: string }[] = [
  { id: "known", label: "Known", glyph: "glyph-ink" },
  { id: "plan", label: "Assumed", glyph: "glyph-you" },
  { id: "unknown", label: "Unknown", glyph: "glyph-blank" },
  { id: "brief", label: "Brief", glyph: "glyph-sheet" }
];

const THEME_KEY = "working-plan.theme";

function ThemeToggle() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={`Switch to ${next === "dark" ? "night" : "day"} theme`}
      onClick={() => {
        document.documentElement.dataset.theme = next;
        try { localStorage.setItem(THEME_KEY, next); } catch { /* storage is optional */ }
        setTheme(next);
      }}
    >
      <span className="theme-dot" aria-hidden="true" />
      <span className="theme-label">{theme === "dark" ? "Night" : "Day"}</span>
    </button>
  );
}

function Mark({ large = false }: { large?: boolean }) {
  return (
    <span className={`mark${large ? " mark-lg" : ""}`} aria-hidden="true">
      <i className="g-ink" /><i className="g-you" /><i className="g-blank" />
    </span>
  );
}

function Shell() {
  const route = useRoute();
  const { figures, state } = useStore();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [announcement, setAnnouncement] = useState("");
  const first = useRef(true);

  useEffect(() => {
    document.title = TITLES[route.id];
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
    setAnnouncement(TITLES[route.id]);
  }, [route.id]);

  const counts: Record<string, string> = {
    known: String(figures.length),
    plan: "",
    unknown: state.analystDataRequests.length ? String(state.analystDataRequests.length) : "",
    brief: ""
  };

  const page = (() => {
    switch (route.id) {
      case "known": return <Known headingRef={headingRef} route={route} />;
      case "plan": return <Plan headingRef={headingRef} route={route} />;
      case "unknown": return <Unknown headingRef={headingRef} />;
      case "brief": return <Brief headingRef={headingRef} />;
      default: return <Home headingRef={headingRef} />;
    }
  })();

  return (
    <>
      <button type="button" className="skip-link" onClick={() => { const main = document.getElementById("main"); main?.focus(); }}>Skip to content</button>
      <header className="top">
        <div className="wrap top-inner">
          <a className="brand" href={hrefFor("home")} aria-label="Diagnostic Odyssey, Working Plan: home">
            <Mark />
            <span className="brand-name">Diagnostic Odyssey</span>
            <span className="brand-edition">Edition 01 · Long COVID</span>
          </a>
          <nav className="tabs" aria-label="Primary">
            {TABS.map(tab => (
              <a key={tab.id} className="tab" href={hrefFor(tab.id)} aria-current={route.id === tab.id ? "page" : undefined}>
                <span className={`glyph ${tab.glyph}`} aria-hidden="true" />
                {tab.label}
                {counts[tab.id] ? <span className="count" aria-hidden="true">{counts[tab.id]}</span> : null}
              </a>
            ))}
          </nav>
          <ThemeToggle />
        </div>
      </header>
      <main id="main" tabIndex={-1}>{page}</main>
      <footer className="footer">
        <div className="wrap footer-grid">
          <div>
            <p><b>Diagnostic Odyssey · Working Plan.</b> An independent concept prototype built on the repository's reviewed artifacts and planning code. It makes no network or AI calls and stores nothing beyond this browser tab.</p>
            <p>Descriptive planning evidence. Not medical advice, a forecast, or a savings estimate.</p>
            <p>Edition 01 (Long COVID, U.S. national evidence with West Virginia context) is the only live edition; planned editions load no data.</p>
          </div>
          <div>
            <p>Reviewed releases: <span className="mono">{figures[0]?.estimate.artifact_version}</span></p>
            <p><a href={hrefFor("unknown")}>What this prototype leaves out, and where it would go</a></p>
          </div>
        </div>
      </footer>
      <nav className="bottom-nav" aria-label="Primary, mobile">
        {TABS.map(tab => (
          <a key={tab.id} href={hrefFor(tab.id)} aria-current={route.id === tab.id ? "page" : undefined}>
            <span className={`glyph ${tab.glyph}`} aria-hidden="true" />
            {tab.label}
          </a>
        ))}
      </nav>
      <p className="sr-only" aria-live="polite">{announcement}</p>
    </>
  );
}

export function App() {
  if (loadFailure) {
    return (
      <main id="main" className="wrap page">
        <h1>The reviewed evidence could not be loaded</h1>
        <p className="lead">Nothing is shown rather than showing unchecked figures. {loadFailure}</p>
      </main>
    );
  }
  return <StoreProvider><Shell /></StoreProvider>;
}
