import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { splitRangeUnit, useUncertaintyLens } from "../components/UncertaintyLens";
import { useArtifact } from "../data/ArtifactContext";
import {
  buildBoardroomDeck,
  describeEpistemicState,
  describeSlideEyebrow,
  findSlideIndex,
  type BoardroomDeck,
  type BoardroomSlide,
  type SlideRole
} from "../data/boardroomDeck";
import { isFullscreenAvailable, leaveFullscreen, toggleFullscreen } from "../data/boardroomFullscreen";
import {
  BOARDROOM_KEY_HELP,
  BOARDROOM_RETURN_STATE,
  boardroomKeyAction,
  boardroomTouchAction
} from "../data/boardroomKeys";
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

type Overlay = "overview" | "help" | null;

/** The slide named in the address, so a reload keeps the place. */
function initialSlideIndex(deck: BoardroomDeck): number {
  try {
    const id = decodeURIComponent(window.location.hash.slice(1));
    return findSlideIndex(deck, id);
  } catch {
    return 0;
  }
}

function FigureValue({ slide, lensOn }: { slide: Extract<BoardroomSlide, { kind: "figure" }>; lensOn: boolean }) {
  // With the uncertainty lens on, the published interval leads and the point estimate follows.
  // Both are always on the slide; the lens only changes which one is larger.
  if (lensOn && slide.range) {
    const [numbers, unit] = splitRangeUnit(slide.range);
    return (
      <div className="boardroom-figure is-lens">
        <p className="boardroom-value is-range">{numbers}{unit && <span className="boardroom-unit"> {unit}</span>}</p>
        <p className="boardroom-interval">{slide.interval} · point estimate {slide.value}</p>
      </div>
    );
  }
  return (
    <div className="boardroom-figure">
      <p className="boardroom-value">{slide.value}</p>
      <p className="boardroom-interval">{slide.interval ?? "No published interval"}</p>
    </div>
  );
}

function SlideBody({ slide, lensOn }: { slide: BoardroomSlide; lensOn: boolean }) {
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
          <FigureValue slide={slide} lensOn={lensOn} />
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
  const lens = useUncertaintyLens();
  const [index, setIndex] = useState(() => initialSlideIndex(deck));
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [idle, setIdle] = useState(false);
  const [fullscreen, setFullscreen] = useState(() => document.fullscreenElement !== null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const overviewRef = useRef<HTMLDialogElement>(null);
  const helpRef = useRef<HTMLDialogElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const idleTimer = useRef<number | undefined>(undefined);
  const total = deck.slides.length;
  const current = Math.min(index, total - 1);
  const slide = deck.slides[current]!;
  const fullscreenAvailable = isFullscreenAvailable(document);

  const goTo = useCallback((next: number) => setIndex(Math.max(0, Math.min(total - 1, next))), [total]);
  const exit = useCallback(() => {
    leaveFullscreen(document);
    // Replace, not push: Back after leaving the deck must not reopen it.
    void navigate("/brief", { replace: true, state: BOARDROOM_RETURN_STATE });
  }, [navigate]);

  useEffect(() => {
    document.title = pageTitleForPath("/brief/present");
  }, []);

  // Keep the place in the address by slide id, not position, so a deck that gains or loses a
  // conditional slide still opens on the same section. Replace, never push: Back leaves the deck.
  useEffect(() => {
    const url = `${window.location.pathname}${window.location.search}#${encodeURIComponent(slide.id)}`;
    window.history.replaceState(window.history.state, "", url);
  }, [slide.id]);

  // Overlays are modal dialogs; the browser traps focus inside and closes them on Esc.
  useEffect(() => {
    for (const [name, dialog] of [["overview", overviewRef.current], ["help", helpRef.current]] as const) {
      if (!dialog) continue;
      if (overlay === name && !dialog.open) {
        if (typeof dialog.showModal === "function") dialog.showModal();
        else dialog.setAttribute("open", "");
        if (name === "overview") dialog.querySelector<HTMLButtonElement>("[aria-current='step']")?.focus();
      } else if (overlay !== name && dialog.open) {
        dialog.close();
      }
    }
  }, [overlay]);

  // Reading starts at the top of each slide: move focus to its heading, unless the presenter is
  // driving the deck from an on-screen control that is still usable.
  useEffect(() => {
    const active = document.activeElement;
    const onLiveControl = active instanceof HTMLElement && active.closest(".boardroom-controls") !== null &&
      !(active instanceof HTMLButtonElement && active.disabled);
    if (!onLiveControl && !overviewRef.current?.open) headingRef.current?.focus({ preventScroll: true });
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
    // An open panel handles its own keys, including Esc, which closes it rather than the deck. Ask
    // the dialogs themselves: the browser closes one on Esc before React state catches up.
    if (overviewRef.current?.open || helpRef.current?.open) return;
    const action = boardroomKeyAction(event, target.closest("button, a") !== null);
    if (!action) return;
    event.preventDefault();
    if (action === "next") goTo(current + 1);
    else if (action === "previous") goTo(current - 1);
    else if (action === "first") goTo(0);
    else if (action === "last") goTo(total - 1);
    else if (action === "fullscreen") toggleFullscreen(document);
    else if (action === "overview") setOverlay("overview");
    else if (action === "help") setOverlay("help");
    else if (action === "lens") lens.toggle();
    else if (action === "exit") exit();
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    touchStart.current = event.pointerType === "touch" ? { x: event.clientX, y: event.clientY } : null;
  };
  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || event.pointerType !== "touch" || overviewRef.current?.open || helpRef.current?.open) return;
    if ((event.target as HTMLElement).closest("a, button, dialog")) return;
    const action = boardroomTouchAction({
      dx: event.clientX - start.x, dy: event.clientY - start.y, x: event.clientX, width: window.innerWidth
    });
    if (action === "next") goTo(current + 1);
    else if (action === "previous") goTo(current - 1);
  };

  const closeOverlay = () => setOverlay(null);
  // A dialog's close event arrives after the fact; it must not close a panel opened since.
  const onDialogClosed = (name: Exclude<Overlay, null>) => () => setOverlay(current => (current === name ? null : current));
  const jumpTo = (target: number) => {
    goTo(target);
    setOverlay(null);
  };
  const moveInOverview = (event: KeyboardEvent<HTMLOListElement>) => {
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button"));
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1
      : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0 || at === -1) return;
    event.preventDefault();
    buttons[Math.max(0, Math.min(buttons.length - 1, at + step))]?.focus();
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
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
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
              <SlideBody slide={slide} lensOn={lens.on} />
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
        <button type="button" className="boardroom-control" aria-haspopup="dialog" onClick={() => setOverlay("overview")}>
          Slides
        </button>
        <button type="button" className="boardroom-control" aria-pressed={lens.on} onClick={lens.toggle}>
          Uncertainty
        </button>
        {fullscreenAvailable && (
          <button type="button" className="boardroom-control" aria-pressed={fullscreen} onClick={() => toggleFullscreen(document)}>
            Full screen
          </button>
        )}
        <button type="button" className="boardroom-control" aria-haspopup="dialog" aria-label="Keyboard help" onClick={() => setOverlay("help")}>
          ?
        </button>
        <Link className="boardroom-control is-exit" to="/brief" replace state={BOARDROOM_RETURN_STATE} onClick={() => leaveFullscreen(document)}>
          Exit to the Brief
        </Link>
      </nav>

      <dialog ref={overviewRef} className="boardroom-dialog" aria-labelledby="boardroom-overview-title" onClose={onDialogClosed("overview")}>
        <div className="boardroom-dialog-head">
          <h2 id="boardroom-overview-title">All slides</h2>
          <button type="button" className="boardroom-control" onClick={closeOverlay}>Close</button>
        </div>
        <ol className="boardroom-overview" onKeyDown={moveInOverview}>
          {deck.slides.map((item, itemIndex) => (
            <li key={item.id}>
              <button type="button" aria-current={itemIndex === current ? "step" : undefined} onClick={() => jumpTo(itemIndex)}>
                <span className="boardroom-overview-number" aria-hidden="true">{itemIndex + 1}</span>
                <span className="boardroom-overview-eyebrow">{describeSlideEyebrow(item)}</span>
                <span className="boardroom-overview-title">
                  {item.title}{item.pages > 1 ? ` (${item.page} of ${item.pages})` : ""}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </dialog>

      <dialog ref={helpRef} className="boardroom-dialog is-help" aria-labelledby="boardroom-help-title" onClose={onDialogClosed("help")}>
        <div className="boardroom-dialog-head">
          <h2 id="boardroom-help-title">Presenting the Brief</h2>
          <button type="button" className="boardroom-control" onClick={closeOverlay}>Close</button>
        </div>
        <dl className="boardroom-keys">
          {BOARDROOM_KEY_HELP.map(entry => <div key={entry.action}><dt><kbd>{entry.keys}</kbd></dt><dd>{entry.action}</dd></div>)}
        </dl>
        <ul className="boardroom-help-notes">
          <li>In browser full screen, the first Esc leaves full screen and the second leaves the presentation.</li>
          <li>On a touch screen, swipe sideways or tap near the left or right edge.</li>
          <li>The address keeps your place on reload. Anyone else who opens it sees the Brief from their own workspace, which may differ from yours.</li>
          <li>Slides are not printed. To hand out the Brief, use Print / save PDF or the JSON companion on the Planning Brief.</li>
        </ul>
      </dialog>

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
