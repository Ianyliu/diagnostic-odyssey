import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { useArtifact } from "../data/ArtifactContext";
import {
  buildBoardroomDeck,
  describeEpistemicState,
  describeSlideEyebrow,
  type BoardroomDeck,
  type BoardroomSlide,
  type SlideRole
} from "../data/boardroomDeck";
import { isFullscreenAvailable, leaveFullscreen, toggleFullscreen } from "../data/boardroomFullscreen";
import { BOARDROOM_RETURN_STATE, boardroomKeyAction } from "../data/boardroomKeys";
import { describeBriefDecisionState } from "../data/briefDecisionState";
import { buildVerifiedNationalBriefSection } from "../data/planningInsights";
import { useScenarioLibrary } from "../data/ScenarioLibraryContext";
import { describeScenario } from "../data/scenarioPresentation";
import { usePlanningBrief } from "../data/usePlanningBrief";
import { pageTitleForPath } from "../data/workspaceNavigation";
import "./BoardroomPage.css";

const ROLE_STATUS_CLASS: Record<SlideRole, string> = {
  reviewed: "status-reviewed",
  context: "status-reviewed",
  assumption: "status-assumption",
  result: "status-assumption",
  gap: "status-gap",
  neutral: "status-neutral"
};

const CONTROLS_IDLE_MS = 3000;

function SlideBody({ slide }: { slide: BoardroomSlide }) {
  switch (slide.kind) {
    case "title":
      return (
        <>
          <p className="boardroom-subtitle">{slide.subtitle}</p>
          <dl className="boardroom-facts">
            {slide.pairs.map(pair => <div key={pair.term}><dt>{pair.term}</dt><dd>{pair.value}</dd></div>)}
          </dl>
        </>
      );
    case "decision-state":
      return (
        <>
          <dl className="boardroom-decision">
            {slide.rows.map(row => (
              <div key={row.label} className={`is-${row.state}`}>
                <dt><span className="boardroom-state-tag">{describeEpistemicState(row.state)}</span>{row.label}</dt>
                <dd>{row.status}</dd>
              </div>
            ))}
          </dl>
          {slide.note && <p className="boardroom-note" role="note">{slide.note}</p>}
        </>
      );
    case "figure":
      return (
        <>
          <div className="boardroom-figure">
            <p className="boardroom-value">{slide.value}</p>
            <p className="boardroom-interval">{slide.interval ?? "No published interval"}</p>
          </div>
          <p className="boardroom-boundary">{slide.boundary}</p>
          <p className="boardroom-note">{slide.note}</p>
          <p className="boardroom-source">{slide.sourceLabel}</p>
        </>
      );
    case "list":
      return (
        <>
          <ul className="boardroom-list">
            {slide.items.map(item => (
              <li key={item.label}>
                <span className="boardroom-item-label">{item.label}</span>
                {item.value && <strong className="boardroom-item-value">{item.value}</strong>}
                {item.detail && <small className="boardroom-item-detail">{item.detail}</small>}
              </li>
            ))}
          </ul>
          {slide.note && <p className="boardroom-note">{slide.note}</p>}
        </>
      );
    case "pairs":
      return (
        <>
          <dl className="boardroom-pairs">
            {slide.pairs.map((pair, index) => <div key={`${pair.term}-${index}`}><dt>{pair.term}</dt><dd>{pair.value}</dd></div>)}
          </dl>
          {slide.note && <p className="boardroom-note">{slide.note}</p>}
        </>
      );
    case "empty":
      return (
        <div className="boardroom-empty">
          <p className="boardroom-empty-message">{slide.message}</p>
          {slide.detail && <p>{slide.detail}</p>}
          {slide.action && <Link className="button secondary" to={slide.action.to}>{slide.action.label} →</Link>}
        </div>
      );
  }
}

function BoardroomStage({ deck }: { deck: BoardroomDeck }) {
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [idle, setIdle] = useState(false);
  const [fullscreen, setFullscreen] = useState(() => document.fullscreenElement !== null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const idleTimer = useRef<number | undefined>(undefined);
  const total = deck.slides.length;
  const current = Math.min(index, total - 1);
  const slide = deck.slides[current]!;
  const fullscreenAvailable = isFullscreenAvailable(document);

  const goTo = useCallback((next: number) => setIndex(Math.max(0, Math.min(total - 1, next))), [total]);
  const exit = useCallback(() => {
    leaveFullscreen(document);
    navigate("/brief", { state: BOARDROOM_RETURN_STATE });
  }, [navigate]);

  useEffect(() => {
    document.title = pageTitleForPath("/brief/present");
  }, []);

  // Reading starts at the top of each slide: move focus to its heading, unless the presenter is
  // driving the deck from an on-screen control that is still usable.
  useEffect(() => {
    const active = document.activeElement;
    const onLiveControl = active instanceof HTMLElement && active.closest(".boardroom-controls") !== null &&
      !(active instanceof HTMLButtonElement && active.disabled);
    if (!onLiveControl) headingRef.current?.focus({ preventScroll: true });
  }, [slide.id]);

  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      leaveFullscreen(document);
    };
  }, []);

  const wake = useCallback(() => {
    setIdle(false);
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => setIdle(true), CONTROLS_IDLE_MS);
  }, []);
  useEffect(() => {
    wake();
    return () => window.clearTimeout(idleTimer.current);
  }, [wake]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (event.defaultPrevented || target.closest("input, textarea, select, [contenteditable='true']")) return;
    const action = boardroomKeyAction(event, target.closest("button, a") !== null);
    if (!action) return;
    event.preventDefault();
    if (action === "next") goTo(current + 1);
    else if (action === "previous") goTo(current - 1);
    else if (action === "first") goTo(0);
    else if (action === "last") goTo(total - 1);
    else if (action === "fullscreen") toggleFullscreen(document);
    else if (action === "exit") exit();
  };

  const position = `Slide ${current + 1} of ${total}`;
  const continuation = slide.pages > 1 ? ` (${slide.page} of ${slide.pages})` : "";

  return (
    <main
      className={"boardroom" + (idle ? " is-idle" : "")}
      aria-label="Planning Brief presentation"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onPointerMove={wake}
      onFocus={wake}
    >
      <div className="boardroom-viewport">
        <div className="boardroom-stage">
          <section
            key={slide.id}
            className={`boardroom-slide role-${slide.role} kind-${slide.kind}`}
            aria-roledescription="slide"
            aria-label={`${position}: ${slide.title}${continuation}`}
          >
            <p className="boardroom-eyebrow">
              <span className={`status ${ROLE_STATUS_CLASS[slide.role]}`}>{describeSlideEyebrow(slide)}</span>
            </p>
            <h1 ref={headingRef} tabIndex={-1}>
              {slide.title}
              {continuation && <span className="boardroom-continuation">{continuation}</span>}
            </h1>
            <div className="boardroom-body">
              <SlideBody slide={slide} />
            </div>
          </section>
          <footer className="boardroom-footer">
            <span className="boardroom-footer-facts">
              {deck.edition} · {deck.artifactVersion}{deck.scenarioLabel ? ` · ${deck.scenarioLabel}` : ""}
            </span>
            <svg className="boardroom-progress" viewBox="0 0 100 2" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <rect className="boardroom-progress-track" width="100" height="2" />
              <rect className="boardroom-progress-fill" width={((current + 1) / total) * 100} height="2" />
            </svg>
            <span className="boardroom-position" aria-hidden="true">{current + 1} / {total}</span>
          </footer>
        </div>
      </div>

      <nav className="boardroom-controls" aria-label="Presentation controls">
        <button type="button" className="boardroom-control" onClick={() => goTo(current - 1)} disabled={current === 0}>
          <span aria-hidden="true">←</span> Previous
        </button>
        <button type="button" className="boardroom-control" onClick={() => goTo(current + 1)} disabled={current === total - 1}>
          Next <span aria-hidden="true">→</span>
        </button>
        {fullscreenAvailable && (
          <button type="button" className="boardroom-control" aria-pressed={fullscreen} onClick={() => toggleFullscreen(document)}>
            Full screen
          </button>
        )}
        <Link className="boardroom-control is-exit" to="/brief" state={BOARDROOM_RETURN_STATE} onClick={() => leaveFullscreen(document)}>
          Exit to the Brief
        </Link>
      </nav>

      <p className="sr-only" aria-live="polite">{`${position}: ${slide.title}${continuation}`}</p>
    </main>
  );
}

function BoardroomDeckView() {
  const { bundle, localContext, localContextStatus, availableDataRequests, selectedDataRequests } = useArtifact();
  const { brief, staleSelectedDataRequestCount } = usePlanningBrief();
  const { linkedFamily, linkedVersion, hasUnsavedChanges } = useScenarioLibrary();

  const deck = useMemo(() => {
    if (!bundle || !brief) return null;
    const localContextAvailable = localContextStatus === "loaded" && localContext !== null;
    const scenarioLabel = !brief.scenario ? null
      : linkedFamily
        ? `${linkedFamily.currentName} · v${linkedVersion?.revision ?? linkedFamily.versionIds.length}${hasUnsavedChanges ? " (edited)" : ""}`
        : describeScenario(brief.scenario.input).label;
    return buildBoardroomDeck({
      brief,
      national: buildVerifiedNationalBriefSection(brief, bundle),
      decisionState: describeBriefDecisionState({
        brief, evidence: bundle.evidence, localContextAvailable, selectedDataRequestCount: selectedDataRequests.length
      }),
      scenarioLabel,
      localContextAvailable,
      dataRequestsAvailable: availableDataRequests.length > 0,
      staleRequestCount: staleSelectedDataRequestCount
    });
  }, [
    bundle, brief, localContext, localContextStatus, availableDataRequests, selectedDataRequests,
    staleSelectedDataRequestCount, linkedFamily, linkedVersion, hasUnsavedChanges
  ]);

  if (!deck) {
    return <main className="boardroom boardroom-state"><p role="status">Opening the Planning Brief…</p></main>;
  }
  return <BoardroomStage deck={deck} />;
}

function BoardroomUnavailable() {
  return (
    <main className="boardroom boardroom-state">
      <div className="state-card error" role="alert">
        <p className="eyebrow">PRESENT</p>
        <h1>The Planning Brief could not be built from the current workspace.</h1>
        <p>No partial deck is shown. Check the applied scenario in Strategy Lab, then present again.</p>
        <p><Link className="button secondary" to="/pilot">Open Strategy Lab</Link> <Link className="text-button" to="/brief">Back to the Brief</Link></p>
      </div>
    </main>
  );
}

/** Boardroom mode: the current Planning Brief, full screen, one section at a time. */
export default function BoardroomPage() {
  return (
    <ErrorBoundary fallback={<BoardroomUnavailable />}>
      <BoardroomDeckView />
    </ErrorBoundary>
  );
}
