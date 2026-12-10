import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { enterFullscreen, isFullscreenAvailable, leaveFullscreen, toggleFullscreen, type FullscreenDocument } from "../src/data/boardroomFullscreen.ts";
import {
  BOARDROOM_KEY_HELP,
  BOARDROOM_RETURN_STATE,
  boardroomKeyAction,
  boardroomTouchAction,
  isBoardroomReturn,
  type BoardroomKeyEvent
} from "../src/data/boardroomKeys.ts";
import { pageTitleForPath } from "../src/data/workspaceNavigation.ts";

const readSource = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const press = (key: string, extra: Partial<BoardroomKeyEvent> = {}): BoardroomKeyEvent =>
  ({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...extra });

test("keyboard and clicker keys map to slide actions; browser shortcuts and focused controls are left alone", () => {
  for (const key of ["ArrowRight", "PageDown", " ", "Enter"]) assert.equal(boardroomKeyAction(press(key), false), "next", key);
  for (const key of ["ArrowLeft", "PageUp"]) assert.equal(boardroomKeyAction(press(key), false), "previous", key);
  assert.equal(boardroomKeyAction(press(" ", { shiftKey: true }), false), "previous");
  assert.equal(boardroomKeyAction(press("Home"), false), "first");
  assert.equal(boardroomKeyAction(press("End"), false), "last");
  assert.equal(boardroomKeyAction(press("f"), false), "fullscreen");
  assert.equal(boardroomKeyAction(press("Escape"), false), "exit");
  // Clickers send PageUp/PageDown even while a control has focus.
  assert.equal(boardroomKeyAction(press("PageDown"), true), "next");
  // Space and Enter activate a focused control instead of turning the slide.
  assert.equal(boardroomKeyAction(press(" "), true), null);
  assert.equal(boardroomKeyAction(press("Enter"), true), null);
  for (const modifier of ["ctrlKey", "metaKey", "altKey"] as const) {
    assert.equal(boardroomKeyAction(press("ArrowRight", { [modifier]: true }), false), null, modifier);
    assert.equal(boardroomKeyAction(press("f", { [modifier]: true }), false), null, modifier);
  }
  assert.equal(boardroomKeyAction(press("x"), false), null);
});

function stubDocument(options: { enabled: boolean; refuse?: boolean }) {
  const calls: string[] = [];
  const doc: FullscreenDocument & { fullscreenElement: Element | null } = {
    fullscreenEnabled: options.enabled,
    fullscreenElement: null,
    documentElement: {
      requestFullscreen: () => {
        calls.push("request");
        if (options.refuse) return Promise.reject(new TypeError("Permissions check failed"));
        doc.fullscreenElement = {} as Element;
        return Promise.resolve();
      }
    },
    exitFullscreen: () => {
      calls.push("exit");
      doc.fullscreenElement = null;
      return Promise.resolve();
    }
  };
  return { doc, calls };
}

test("fullscreen is optional: requested only when available, refusals are swallowed, and leaving always cleans up", async () => {
  const unavailable = stubDocument({ enabled: false });
  assert.equal(isFullscreenAvailable(unavailable.doc), false);
  enterFullscreen(unavailable.doc);
  assert.deepEqual(unavailable.calls, []);

  const refused = stubDocument({ enabled: true, refuse: true });
  enterFullscreen(refused.doc);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(refused.calls, ["request"]);
  assert.equal(refused.doc.fullscreenElement, null);

  const allowed = stubDocument({ enabled: true });
  enterFullscreen(allowed.doc);
  enterFullscreen(allowed.doc);
  assert.deepEqual(allowed.calls, ["request"], "no second request while already full screen");
  toggleFullscreen(allowed.doc);
  assert.equal(allowed.doc.fullscreenElement, null);
  leaveFullscreen(allowed.doc);
  assert.deepEqual(allowed.calls, ["request", "exit"], "leaving when not full screen does nothing");
  toggleFullscreen(allowed.doc);
  assert.notEqual(allowed.doc.fullscreenElement, null);
});

test("boardroom mode is a lazy route beside the application shell, opened from the Brief and returning to it", () => {
  const app = readSource("../src/App.tsx");
  const brief = readSource("../src/pages/BriefPage.tsx");
  assert.match(app, /const BoardroomPage = lazy\(\(\) => import\("\.\/pages\/BoardroomPage"\)\)/);
  const presentRoute = app.indexOf('<Route path="brief/present"');
  const shellRoute = app.indexOf("<Route element={<AppShell");
  assert.ok(presentRoute !== -1 && presentRoute < shellRoute, "the route sits outside the AppShell layout");
  assert.ok(app.indexOf("<ScenarioLibraryProvider>") < presentRoute && app.indexOf("<UncertaintyLensProvider>") < presentRoute);
  // The Brief links to the route and never imports the page, so the deck stays out of the main bundle.
  assert.match(brief, /to="\/brief\/present"/);
  assert.match(brief, /ref=\{presentRef\}/);
  assert.match(brief, /isBoardroomReturn\(location\.state\)\) presentRef\.current\?\.focus\(\)/);
  assert.doesNotMatch(brief, /pages\/BoardroomPage|\.\/BoardroomPage/);
  assert.equal(isBoardroomReturn(BOARDROOM_RETURN_STATE), true);
  assert.equal(isBoardroomReturn(null), false);
  assert.equal(isBoardroomReturn({ boardroomReturn: "yes" }), false);
  assert.equal(pageTitleForPath("/brief/present"), "Present · Planning Brief | Diagnostic Odyssey");
});

test("the stage is accessible, uses no inline styles and reads only the Brief", () => {
  const page = readSource("../src/pages/BoardroomPage.tsx");
  const css = readSource("../src/pages/BoardroomPage.css");
  assert.doesNotMatch(page, /style=/);
  assert.match(page, /aria-roledescription="slide"/);
  assert.match(page, /aria-label=\{`\$\{position\}: \$\{slide\.title\}\$\{continuation\}`\}/);
  assert.match(page, /aria-live="polite"/);
  assert.match(page, /<nav className="boardroom-controls" aria-label="Presentation controls">/);
  assert.match(page, /headingRef\.current\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(page, /usePlanningBrief\(\)/);
  assert.match(page, /buildVerifiedNationalBriefSection\(brief, bundle\)/);
  assert.match(page, /describeBriefDecisionState\(\{/);
  assert.doesNotMatch(page, /metaAnalysis|spatialAssociation|countyCandidate|forestPlot|concept\/|aiHandoff|buildPlanningInsights|PlanningInsights"|FutureAI/);
  assert.doesNotMatch(page, /localStorage|sessionStorage|fetch\(/);
  // Slide changes animate only when the viewer has not asked for reduced motion.
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\n {2}\.boardroom-slide \{ animation:/);
  assert.match(css, /container-type: size/);
});

test("the Permissions-Policy header leaves fullscreen to its same-origin default", () => {
  const vercel = JSON.parse(readSource("../vercel.json")) as { headers: { headers: { key: string; value: string }[] }[] };
  const policy = vercel.headers.flatMap(rule => rule.headers).find(header => header.key === "Permissions-Policy");
  assert.ok(policy);
  assert.doesNotMatch(policy.value, /fullscreen=\(\)/);
});

test("presenter aids: overview, help and lens keys, touch gestures, and a help list that matches the bindings", () => {
  assert.equal(boardroomKeyAction(press("g"), false), "overview");
  assert.equal(boardroomKeyAction(press("G", { shiftKey: true }), false), "overview");
  assert.equal(boardroomKeyAction(press("?", { shiftKey: true }), false), "help");
  assert.equal(boardroomKeyAction(press("u"), false), "lens");
  assert.equal(boardroomKeyAction(press("g", { ctrlKey: true }), false), null);
  const helpKeys = BOARDROOM_KEY_HELP.map(entry => entry.keys).join(" ");
  for (const key of ["Page Down", "Page Up", "Shift+Space", "Home", "End", "G", "U", "F", "?", "Esc"]) {
    assert.ok(helpKeys.includes(key), key);
  }

  const width = 1000;
  assert.equal(boardroomTouchAction({ dx: -120, dy: 10, x: 400, width }), "next");
  assert.equal(boardroomTouchAction({ dx: 120, dy: -20, x: 600, width }), "previous");
  assert.equal(boardroomTouchAction({ dx: -80, dy: 200, x: 500, width }), null, "a vertical scroll is not a swipe");
  assert.equal(boardroomTouchAction({ dx: -30, dy: 0, x: 500, width }), null, "too short to be a swipe");
  assert.equal(boardroomTouchAction({ dx: 2, dy: 3, x: 950, width }), "next");
  assert.equal(boardroomTouchAction({ dx: 0, dy: 0, x: 50, width }), "previous");
  assert.equal(boardroomTouchAction({ dx: 0, dy: 0, x: 500, width }), null, "a tap in the middle does nothing");
});

test("the place is kept in the address by slide id, overlays are modal dialogs, and the lens keeps both numbers on screen", () => {
  const page = readSource("../src/pages/BoardroomPage.tsx");
  assert.match(page, /window\.history\.replaceState\(window\.history\.state, "", url\)/);
  assert.match(page, /#\$\{encodeURIComponent\(slide\.id\)\}/);
  assert.match(page, /findSlideIndex\(deck, id\)/);
  assert.doesNotMatch(page, /history\.pushState/);
  assert.match(page, /dialog\.showModal\(\)/);
  assert.match(page, /aria-labelledby="boardroom-overview-title"/);
  assert.match(page, /aria-labelledby="boardroom-help-title"/);
  assert.match(page, /if \(overviewRef\.current\?\.open \|\| helpRef\.current\?\.open\) return;/);
  assert.match(page, /setOverlay\(current => \(current === name \? null : current\)\)/);
  assert.match(page, /Anyone else who opens it sees the Brief from their own workspace/);
  assert.match(page, /the first Esc leaves full screen and the second leaves the presentation/);
  // Lens on: the interval leads, and the point estimate is still stated.
  assert.match(page, /\{slide\.interval\} · point estimate \{slide\.value\}/);
  assert.match(page, /useUncertaintyLens\(\)/);
  assert.match(readSource("../src/pages/BoardroomPage.css"), /touch-action: pan-y/);
});
