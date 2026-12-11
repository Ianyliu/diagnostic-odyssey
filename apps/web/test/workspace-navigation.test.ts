import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import test from "node:test";
import {
  activeStageView,
  stageViewsForPath,
  workspaceStages,
  workspaceStageForPath
} from "../src/data/workspaceNavigation.ts";
import {bottomTabForFragment} from "../src/data/pilotFragmentScroll.ts";

const readSource = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

test("reviewed evidence means descriptive burden, with separate companion routes and domain routes mapped to their stage", () => {
  assert.deepEqual(workspaceStages.map(stage => stage.to), ["/burden", "/local-context", "/pilot", "/brief"]);
  assert.equal(workspaceStageForPath("/burden/medical"), "/burden");
  assert.equal(workspaceStageForPath("/evidence"), "/burden");
  assert.equal(workspaceStageForPath("/data-requests"), null);
  assert.equal(workspaceStageForPath("/concept/future-ai"), null);
  assert.equal(workspaceStageForPath("/advisor"), null);
  assert.equal(workspaceStageForPath("/"), null);
});

test("every supporting tool is listed with the stage it serves", () => {
  const burden = stageViewsForPath("/burden")!;
  assert.deepEqual(burden.views.map(view => view.to), [
    "/burden", "/burden/medical", "/burden/admin", "/burden/human", "/evidence", "/synthesis"
  ]);
  // The same list on every page of the stage, so a tool is found in one place.
  for (const path of ["/burden/medical", "/burden/work", "/evidence", "/synthesis"]) {
    assert.equal(stageViewsForPath(path), burden, path);
  }
  assert.equal(activeStageView("/synthesis", burden), "/synthesis");
  assert.equal(activeStageView("/burden", burden), "/burden");
  // The reserved ledger has no released measures and is not offered as a view.
  assert.equal(activeStageView("/burden/work", burden), null);

  const local = stageViewsForPath("/map")!;
  assert.equal(stageViewsForPath("/local-context"), local);
  assert.deepEqual(local.views.map(view => [view.to, view.tag]), [["/local-context", undefined], ["/map", "preview"]]);
  assert.equal(activeStageView("/map", local), "/map");

  // Data requests is already a destination in the header and has no views of its own.
  assert.equal(stageViewsForPath("/data-requests"), null);
  assert.equal(stageViewsForPath("/"), null);
});

test("Strategy AI sits with the Brief it reads, and only when the build includes it", () => {
  assert.equal(stageViewsForPath("/brief"), null);
  assert.equal(stageViewsForPath("/advisor"), null);
  const brief = stageViewsForPath("/brief", {advisorAvailable: true})!;
  assert.deepEqual(brief.views.map(view => view.label), ["Brief", "Strategy AI"]);
  assert.equal(stageViewsForPath("/advisor", {advisorAvailable: true}), brief);
  assert.equal(activeStageView("/concept/future-ai", brief), "/advisor");
  // Browser suites count links named "Open Strategy AI Studio"; this entry must not add to them.
  assert.ok(brief.views.every(view => !/Open Strategy AI Studio/.test(view.label)));
});

test("Strategy Lab sections are fragment links whose tab opens before the page scrolls", () => {
  const lab = stageViewsForPath("/pilot")!;
  // The landmark name and the Sensitivity link are what the browser suites navigate by.
  assert.equal(lab.label, "Strategy Lab sections");
  assert.ok(lab.views.every(view => view.kind === "section" && view.to.startsWith("#")));
  assert.deepEqual(lab.views.map(view => view.label), ["Assumptions", "Outputs", "Sensitivity", "Compare", "Saved scenarios"]);
  assert.equal(activeStageView("/pilot", lab), null);

  assert.equal(bottomTabForFragment("#sensitivity"), "sensitivity");
  assert.equal(bottomTabForFragment("#pilot-compare"), "compare");
  assert.equal(bottomTabForFragment("#pilot-saved"), "saved");
  assert.equal(bottomTabForFragment("#pilot-context"), "context");
  assert.equal(bottomTabForFragment("#pilot-assumptions"), null);
  assert.equal(bottomTabForFragment(""), null);
  assert.equal(bottomTabForFragment("#toString"), null);

  // Every section the bar links to exists in the page, and every tab fragment has a tab.
  const pilotSources = ["AssumptionsForm", "ResultsPanel", "CompareStrategiesPanel", "SavedScenariosPanel"]
    .map(name => readSource(`../src/pages/pilot/${name}.tsx`))
    .concat(readSource("../src/components/SensitivityExplorer.tsx"))
    .join("\n");
  for (const view of lab.views) {
    assert.match(pilotSources, new RegExp(`id="${view.to.slice(1)}"`), view.to);
  }
  const config = readSource("../src/pages/pilot/pilotConfig.ts");
  for (const fragment of ["#sensitivity", "#pilot-compare", "#pilot-saved", "#pilot-context"]) {
    assert.match(config, new RegExp(`id: "${bottomTabForFragment(fragment)}"`), fragment);
  }
  const page = readSource("../src/pages/PilotPage.tsx");
  assert.match(page, /document\.addEventListener\("click", selectTabForLink, true\)/);
  assert.doesNotMatch(page, /aria-label="Strategy Lab sections"/, "one landmark of that name, in the bar");
});

test("the header keeps two tools; the rest are found with their stage or in Scope", () => {
  const shell = readSource("../src/components/AppShell.tsx");
  const controls = shell.slice(shell.indexOf('id="workspace-tools"'), shell.indexOf("</header>"));
  assert.ok(controls.length > 0);
  // The menu toggle precedes the navigation it opens, so keyboard focus moves into the menu next.
  assert.ok(shell.indexOf('className="menu-toggle"') < shell.indexOf('id="primary-navigation"'));
  assert.match(controls, /<CommandPalette /);
  assert.match(controls, /<ThemeControl \/>/);
  assert.doesNotMatch(controls, /UncertaintyLensToggle|header-ai-pill|edition-trigger/);
  // The roadmap is opened from the bar, so the drawer context has to wrap it.
  assert.ok(shell.indexOf("<EditionDrawerContext.Provider") < shell.indexOf("<WorkspaceContextStrip"));

  const bar = readSource("../src/components/WorkspaceContextStrip.tsx");
  assert.match(bar, /stageViewsForPath\(pathname, \{ advisorAvailable \}\)/);
  assert.match(bar, /aria-current=\{activeView === view\.to \? "page" : undefined\}/);
  assert.match(bar, /const showLens = pathname\.startsWith\("\/burden"\)/);
  assert.match(bar, /onClick=\{\(\) => openEdition\(\)\}/);
  // Scope facts are one disclosure, not a second row of chrome.
  const summary = bar.slice(bar.indexOf("<summary>"), bar.indexOf("</summary>"));
  assert.doesNotMatch(summary, /workspace-context-facts/);
  assert.match(bar.slice(bar.indexOf("</summary>")), /className="workspace-context-facts"/);
  assert.doesNotMatch(bar, /style=\{\{/);

  // A page does not repeat the views that the bar already lists.
  assert.doesNotMatch(readSource("../src/pages/BurdenPage.tsx"), /Focused ledgers|to="\/evidence"/);
  assert.doesNotMatch(readSource("../src/pages/EvidencePage.tsx"), /to="\/synthesis"|to="\/map"/);
  assert.doesNotMatch(readSource("../src/pages/LocalContextPage.tsx"), /to="\/map"/);
  const brief = readSource("../src/pages/BriefPage.tsx");
  assert.equal(brief.match(/Open Strategy AI Studio/g)?.length, 1, "one link to the studio on the Brief");
});
