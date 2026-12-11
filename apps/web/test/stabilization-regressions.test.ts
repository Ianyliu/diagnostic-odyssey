import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { getCoverageCatalogEntry } from "../src/data/coverageCatalog.ts";

/** Regressions found in the 2026-12-11 stabilization audit (docs/audit-2026-12-11). */
const readSource = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

test("'More states' opens the planned-geography entry, not the first planned edition of any kind", () => {
  const page = readSource("../src/pages/LocalContextPage.tsx");
  assert.match(page, /getCoverageCatalogEntry\("additional-geographies"\)/);
  assert.match(page, /openEdition\(plannedGeographies\.id\)/);
  assert.doesNotMatch(page, /upcomingGeographies\[0\]/);
  // The count of every planned module (diseases, lenses, pathways) is not a count of states.
  assert.doesNotMatch(page, /More states: preview planned editions \(/);
  const entry = getCoverageCatalogEntry("additional-geographies");
  assert.ok(entry);
  assert.notEqual(entry.status, "live");
});

test("the Burden page's linked-condition link has a target whether or not that evidence loads", () => {
  assert.match(readSource("../src/pages/BurdenPage.tsx"), /to="\/burden\/medical#linked-condition-secondary-heading"/);
  const footprint = readSource("../src/components/LinkedConditionServiceUseFootprint.tsx");
  const unavailable = footprint.slice(footprint.indexOf("export function LinkedConditionServiceUseUnavailable"));
  assert.match(unavailable, /<h2 id="linked-condition-secondary-heading">/);
  assert.doesNotMatch(footprint, /secondary-unavailable-heading/);
});

test("evidence awaiting review is never styled or labelled as reviewed and released", () => {
  const matrix = readSource("../src/components/EvidenceCoverageMatrix.tsx");
  assert.match(matrix, /cell\.columnId === "pending" \? "is-pending" : "is-filled"/);
  assert.match(matrix, /Awaiting review \(not released\)/);
  const css = readSource("../src/components/InsightTools.css");
  const pendingRules = css.split("}").filter(rule => rule.includes(".is-pending")).join("}");
  assert.ok(pendingRules.length > 0);
  assert.doesNotMatch(pendingRules, /--do-reviewed-/);
  // Each colour key wraps together with its own label.
  assert.match(matrix, /<span className="coverage-legend-item"><span className="coverage-key is-pending"/);
});

test("synthesis default study labels follow table row numbers and small heterogeneity is not shown as zero", () => {
  const page = readSource("../src/pages/SynthesisPage.tsx");
  assert.match(page, /\.map\(\(row, index\) => \(\{ row, number: index \+ 1 \}\)\)/);
  assert.match(page, /label: row\.label\.trim\(\) \|\| `Study \$\{number\}`/);
  assert.match(page, /maximumSignificantDigits: 3/);
  assert.match(page, /τ² \{heterogeneityScale\.format\(analysis\.result\.heterogeneity\.tauSquared\)\}/);
  assert.match(page, /heterogeneityScale\.format\(analysis\.result\.heterogeneity\.tau\)/);
  // A τ² of 0.0004 must not read as 0, as fixed three-decimal formatting would show it.
  assert.equal(new Intl.NumberFormat("en-US", { maximumSignificantDigits: 3 }).format(0.0004), "0.0004");
});

test("a county the local test did not cover reads as not analysed, never as no significant pattern", () => {
  const page = readSource("../src/pages/CountyMapPage.tsx");
  assert.doesNotMatch(page, /\?\? "not-significant"/);
  assert.match(page, /cluster \?\? "missing"/);
  assert.match(page, /const NOT_ANALYSED = "Not analysed"/);
});

test("Strategy Lab is never called by its retired name", () => {
  for (const path of ["../src/pages/EvidencePage.tsx", "../src/concept/CompareStrategies.tsx"]) {
    assert.doesNotMatch(readSource(path), /Return to Simulate/, path);
  }
});

test("saving a scenario is refused while an edited input is not applied", () => {
  const panel = readSource("../src/pages/pilot/SavedScenariosPanel.tsx");
  assert.match(panel, /if \(invalidDraft\) \{ report\(DRAFT_NOT_SAVED\); return; \}/);
  assert.match(panel, /if \(invalidDraft\) report\(DRAFT_NOT_SAVED\); else void library\.saveVersion\(\)/);
  assert.match(readSource("../src/pages/PilotPage.tsx"), /<SavedScenariosPanel invalidDraft=\{invalidDraft\} \/>/);
  // Compare selections that no longer exist do not count toward the three-version limit.
  assert.match(panel, /const live = current\.filter\(id => versionsById\.has\(id\)\)/);
});

test("every preset and the defaults sit on a slider step, and sliders speak the applied value", async () => {
  const { SLIDERS } = await import("../src/pages/pilot/pilotConfig.ts");
  const { PILOT_STRATEGY_PRESETS, createPlanningScenarioDefaults } = await import("../src/data/planningScenarioDefaults.ts");
  const scenarios = [createPlanningScenarioDefaults(), ...PILOT_STRATEGY_PRESETS.map(preset => preset.values)];
  for (const spec of SLIDERS) {
    for (const values of scenarios) {
      const raw = (values as unknown as Record<string, number>)[spec.key]!;
      const value = spec.key === "reach" ? Math.round(raw * 100 * 1e9) / 1e9 : raw;
      const steps = (value - spec.min) / spec.step;
      assert.ok(Math.abs(steps - Math.round(steps)) < 1e-9, `${spec.key}=${value} is off the slider step ${spec.step}`);
    }
  }
  assert.match(readSource("../src/pages/pilot/AssumptionsForm.tsx"), /aria-valuetext=\{!sliderDecoupled && helper \? helper : undefined\}/);
});

test("a command-palette measure result opens that measure, not the top of a domain page", async () => {
  const { buildPaletteCommands } = await import("../src/data/commandPalette.ts");
  const { loadReviewedMepsArtifact } = await import("../src/data/reviewedArtifact.ts");
  const bundle = loadReviewedMepsArtifact();
  const measures = buildPaletteCommands({ bundle, localContext: null, advisorAvailable: false })
    .filter(command => command.group === "Burden measures");
  assert.equal(measures.length, 21);
  for (const command of measures) {
    const estimateId = command.id.slice("measure:".length);
    assert.deepEqual(command.run, { type: "navigate", to: `/burden#burden-measure-${estimateId}` });
  }
  // BurdenPage opens the domain that holds the linked measure and focuses it.
  assert.match(readSource("../src/pages/BurdenPage.tsx"), /hash === `#burden-measure-\$\{measure\.estimate_id\}`/);
});

test("data-request text that reaches JSON and AI exports does not depend on the browser locale", async () => {
  const templates = readSource("../../../packages/acquisition-hints/src/dataRequestTemplates.ts");
  assert.doesNotMatch(templates, /toLocaleString\(\)/);
  const { createSensitivityDataRequest } = await import("../src/data/dataRequestTemplates.ts");
  const { createPlanningScenarioDefaults } = await import("../src/data/planningScenarioDefaults.ts");
  const request = createSensitivityDataRequest({ ...createPlanningScenarioDefaults(), capacity: 12345 }, "capacity");
  assert.match(request.rationale, /assumes capacity of 12,345 participants/);
});

test("with the uncertainty lens on, skewed measures lead with the interval of the mean and keep the spread separate", () => {
  const figure = readSource("../src/components/DistributionSummaryText.tsx");
  // Lens off: unchanged mean / typical range / median text.
  assert.match(figure, /if \(!on\) return <DistributionSummaryText estimate=\{estimate\} \/>/);
  // Lens on: the same EstimateFigure every other reviewed estimate uses, then the labelled descriptive spread.
  assert.match(figure, /<EstimateFigure estimate=\{estimate\} point=\{formatEstimateValue\(estimate\)\} \/>\s*<span className="distribution-descriptive">/);
  assert.match(figure, /Spread of responses \(descriptive, not uncertainty in the mean\):/);
  const list = readSource("../src/components/BurdenMeasureList.tsx");
  assert.doesNotMatch(list, /<DistributionSummaryText/);
  assert.equal(list.match(/<DistributionSummaryFigure estimate=/g)?.length, 2, "list row and provenance drawer");
  // The detail chart draws the confidence interval under the lens, the IQR otherwise.
  assert.match(list, /const iqrBand = estimate\.distribution_summary !== undefined && !lensOn;/);
  assert.match(list, /intervalStyle=\{iqrBand \? "range" : "confidence"\}/);
  // Print and export surfaces keep their explicit mean / range / CI columns.
  assert.match(readSource("../src/pages/BriefPage.tsx"), /<DistributionSummaryText estimate=\{finding\} \/>/);
});

test("the AI dialog states the Brief's own record counts rather than fixed numbers", () => {
  const dialog = readSource("../src/components/AiHandoff.tsx");
  assert.doesNotMatch(dialog, /21-measure \/ 34-indicator/);
  assert.match(dialog, /\$\{brief\.burden_findings\.length\} national measures and \$\{brief\.local_context\.length\} selected local indicators/);
});

test("saved-scenario actions keep keyboard focus and are described by the scenario they act on", () => {
  const panel = readSource("../src/pages/pilot/SavedScenariosPanel.tsx");
  assert.match(panel, /setFocusTarget\(`saved-confirm-\$\{family\.scenarioId\}`\)/);
  assert.match(panel, /setFocusTarget\(`saved-delete-\$\{family\.scenarioId\}`\)/);
  assert.match(panel, /setFocusTarget\(result\.ok \? "saved-scenarios-title"/);
  assert.match(panel, /<h3 id="saved-scenarios-title" tabIndex=\{-1\}>/);
  assert.match(panel, /aria-describedby=\{describedBy\} onClick=\{\(\) => report\(library\.restore/);
  // Visible names stay exactly as the browser suites find them.
  assert.match(panel, />Restore<\/button>/);
});
