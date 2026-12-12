import { useEffect, type ReactNode } from "react";
import { Link, Navigate, NavLink, Route, Routes, useNavigate } from "react-router-dom";
import { formatResult, listSavedVersions, matchingPreset } from "@kit";
import { Assumed } from "./Assumed";
import { Brief } from "./Brief";
import { Measured } from "./Measured";
import { PaperDefs } from "./PlanDiagram";
import { Seam } from "./Seam";
import { useStore } from "./store";
import { useTheme } from "./theme";

export type Focus = "none" | "measured" | "not-known" | "assumed";

function Bar() {
  const { state, evidence } = useStore();
  const { theme, toggle } = useTheme();
  const saved = listSavedVersions(state).find(version => version.isApplied);
  const draft = saved?.name ?? matchingPreset(state.scenario)?.label ?? "Your own draft";
  const place = evidence.local.geography.geography_name;
  return (
    <header className="bar">
      <Link className="bar-mark" to="/">Diagnostic Odyssey</Link>
      <details className="bar-edition">
        <summary>Long COVID, {place}</summary>
        <div className="bar-edition-panel">
          <p><strong>Loaded:</strong> Long COVID, United States and {place} (Edition 01).</p>
          <p>No other condition or place is loaded. Later editions would be listed here; they hold no data today.</p>
        </div>
      </details>
      <span className="bar-draft">{draft}</span>
      <span className="bar-space" />
      <Link className="button button-ink" to="/brief">Brief</Link>
      <button type="button" className="button button-quiet" onClick={toggle} aria-label={theme === "dark" ? "Switch to the light theme" : "Switch to the dark theme"}>
        {theme === "dark" ? "Light" : "Dark"}
      </button>
    </header>
  );
}

interface RegisterProps {
  readonly id: Exclude<Focus, "none">;
  readonly title: string;
  readonly meaning: string;
  readonly railNote: ReactNode;
  readonly stock: string;
  readonly focus: Focus;
  readonly children: ReactNode;
}

function Register({ id, title, meaning, railNote, stock, focus, children }: RegisterProps) {
  const focused = focus === id;
  const Heading = focused ? "h1" : "h2";
  const mode = focused ? "is-focused" : focus === "none" ? "is-rest" : "is-compressed";
  return (
    <section className={`register reg-${id} ${stock} ${mode}`} aria-labelledby={`title-${id}`}>
      <header className="reg-head">
        <Heading className="reg-title" id={`title-${id}`}>
          {focused ? title : <Link to={`/${id}`}>{title}<span className="visually-hidden">: bring into focus</span></Link>}
        </Heading>
        <p className="reg-meaning">{meaning}</p>
        <p className="reg-railnote">{railNote}</p>
        {focused && <Link className="reg-back" to="/">Back to the whole sheet</Link>}
      </header>
      <div className="reg-body">{children}</div>
    </section>
  );
}

function Sheet({ focus }: { focus: Focus }) {
  const { evidence, state, result } = useStore();
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "1") void navigate("/measured");
      else if (event.key === "2") void navigate("/not-known");
      else if (event.key === "3") void navigate("/assumed");
      else if (event.key === "0" || event.key === "Escape") void navigate("/");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  const context = evidence.bundle.context;
  const place = evidence.local.geography.geography_name;
  const measuredCount = evidence.bundle.burden_domains.reduce((count, domain) => count + domain.measures.length, 0);
  const asked = state.analystRequests.length;

  return (
    <div className={`sheet is-fixed focus-${focus}`}>
      <Bar />
      <main className="sheet-main">
      {focus === "none" && (
        <div className="titleblock">
          <h1>Plan a Long COVID program for {place} without blurring what is measured, what is assumed and what nobody knows.</h1>
          <dl className="titleblock-notes">
            <div><dt>National</dt><dd>AHRQ MEPS {context.evidence_year}, adults {context.age_range.replace("-", " to ")}</dd></div>
            <div><dt>State</dt><dd>{place}: HRSA and Census ACS</dd></div>
            <div><dt>Keys</dt><dd>1, 2, 3 bring a register forward; 0 returns</dd></div>
          </dl>
        </div>
      )}
      <div className="registers">
        <Register id="measured" title="Measured" focus={focus} stock="stock-print"
          meaning="What reviewed surveys and public records say. Every figure carries its range."
          railNote={`${measuredCount} national figures, ${evidence.local.indicators.length} for ${place}`}>
          <Measured working={focus === "measured"} />
        </Register>
        <Register id="not-known" title="Not known" focus={focus} stock="stock-blank"
          meaning="What nobody has measured. Some of it you can ask for."
          railNote={asked === 0 ? "Nothing asked yet" : `${asked} asked`}>
          <Seam working={focus === "not-known"} />
        </Register>
        <Register id="assumed" title="Assumed" focus={focus} stock="stock-graph"
          meaning="Your plan. Change a number and the arithmetic follows."
          railNote={`= ${formatResult("reached_participants", result)} served`}>
          <Assumed working={focus === "assumed"} />
        </Register>
      </div>
      </main>
      <nav className="switcher" aria-label="Registers">
        <NavLink to="/measured">Measured</NavLink>
        <NavLink to="/not-known">Not known</NavLink>
        <NavLink to="/assumed">Assumed</NavLink>
      </nav>
    </div>
  );
}

export function App() {
  return (
    <>
      <PaperDefs />
      <Routes>
        <Route path="/" element={<Sheet focus="none" />} />
        <Route path="/measured" element={<Sheet focus="measured" />} />
        <Route path="/not-known" element={<Sheet focus="not-known" />} />
        <Route path="/assumed" element={<Sheet focus="assumed" />} />
        <Route path="/brief" element={<div className="sheet"><Bar /><Brief /></div>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
