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
