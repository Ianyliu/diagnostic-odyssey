import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { buildPlanningBrief, serializeBriefJson } from "@diagnostic-odyssey/brief-core";
import { longCovidAdapter, mecfsAdapter } from "@diagnostic-odyssey/condition-adapters";
import { canExportEstimate } from "@diagnostic-odyssey/contracts";
import { buildPaletteCommands, filterPaletteCommands } from "../src/data/commandPalette.ts";
import { describeConditionCompatibility } from "../src/data/conditionCompatibility.ts";
import {
  assertCountyCandidate,
  classify,
  COUNTY_CANDIDATE_VERSION,
  indicatorValues,
  loadCountyCandidate,
  quantileBreaks
} from "../src/data/countyCandidate.ts";
import { describeEditionReadiness } from "../src/data/editionReadiness.ts";
import { describeEvidenceCoverage } from "../src/data/evidenceCoverage.ts";
import { buildForestAxis, formatEffect } from "../src/data/forestPlot.ts";
import { formatEstimateRange } from "../src/data/formatEstimateValue.ts";
import { runMetaAnalysis } from "../src/data/metaAnalysis.ts";
import { describePayerLens } from "../src/data/payerLens.ts";
import { loadReviewedMepsArtifact } from "../src/data/reviewedArtifact.ts";
import { loadReviewedWvLocalContextArtifact } from "../src/data/reviewedLocalContext.ts";
import { bivariateAssociation, buildSpatialSamples, globalMoran, localMoran } from "../src/data/spatialAssociation.ts";

const readSource = (path: string) =>
  readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const bundle = loadReviewedMepsArtifact();

test("evidence coverage counts come from the reviewed bundle and keep every gap visible", () => {
  const [burden, intervention] = describeEvidenceCoverage(bundle, longCovidAdapter);
  assert.deepEqual(burden!.rows.map(row => [row.id, row.cells.map(cell => cell.count)]), [
    ["economic-healthcare", [13, 13, burden!.rows[0]!.cells[2]!.count]],
    ["healthcare-work-admin", [4, 4, burden!.rows[1]!.cells[2]!.count]],
    ["mental-human", [4, 4, burden!.rows[2]!.cells[2]!.count]],
    ["work-function", [0, 0, 0]]
  ]);
  const typicalRanges = burden!.rows.reduce((sum, row) => sum + row.cells[2]!.count, 0);
  assert.equal(typicalRanges, bundle.burden_domains.flatMap(domain => domain.measures).filter(estimate => canExportEstimate(estimate) && estimate.distribution_summary !== undefined).length);
  assert.equal(burden!.rows[3]!.to, "/burden/work");
  // No approved intervention record exists, so every pathway step is an explicit gap.
  assert.ok(intervention!.rows.every(row => row.to === "/evidence"));
  assert.deepEqual(intervention!.rows.map(row => row.id), longCovidAdapter.pathway_steps.map(step => step.id));
  assert.ok(intervention!.rows.every(row => row.cells.every(cell => cell.count === 0)));
  const matrix = readSource("../src/components/EvidenceCoverageMatrix.tsx");
  assert.match(matrix, /It does not mean nothing is known/);
  assert.match(matrix, /This is a gap in the reviewed release, not a finding/);
});

test("payer lens shows only the nested component the release reports and invents no payer split", () => {
  const lens = describePayerLens(bundle);
  assert.equal(lens.status, "available");
  if (lens.status !== "available") return;
  assert.deepEqual(lens.pairs.map(pair => pair.id), ["total", "per-person"]);
  for (const pair of lens.pairs) {
    assert.equal(pair.outOfPocket.component_of_measure_id, pair.total.measure_id);
    assert.equal(pair.pointShare, pair.outOfPocket.value! / pair.total.value!);
    assert.ok(pair.pointShare > 0.1 && pair.pointShare < 0.2);
  }
  // A component not declared as nested in the total is never drawn inside it.
  const detached = structuredClone(bundle);
  for (const estimate of detached.burden_domains.flatMap(domain => domain.measures)) estimate.component_of_measure_id = null;
  assert.equal(describePayerLens(detached).status, "unavailable");

  const component = readSource("../src/components/PayerLens.tsx");
  assert.match(component, /Not yet split by payer/);
  assert.match(component, /all-cause\s+rather than attributable to the condition/);
  assert.match(component, /a ratio of two reviewed\s+point estimates, with no interval of its own/);
  assert.doesNotMatch(component, /Medicaid pays|Medicare pays|private insurance pays/i);
  assert.doesNotMatch(component, /style=\{\{/);
});

test("edition onboarding checklist is answered from the adapter and released data", () => {
  const mecfs = describeEditionReadiness(mecfsAdapter, describeConditionCompatibility(mecfsAdapter));
  assert.equal(mecfs.requiredTotal, 5);
  assert.deepEqual(mecfs.steps.filter(step => step.done).map(step => step.id), ["local"]);
  assert.equal(mecfs.requiredDone, 1);
  assert.equal(mecfs.steps.find(step => step.id === "evidence")!.required, false);

  const released = Object.fromEntries(bundle.burden_domains.map(domain => [domain.domain_id, domain.measures.filter(canExportEstimate).length]));
  const live = describeEditionReadiness(longCovidAdapter, describeConditionCompatibility(longCovidAdapter, released));
  assert.equal(live.requiredDone, live.requiredTotal);
  assert.equal(live.steps.find(step => step.id === "evidence")!.done, false, "the live edition is itself assumption-based");
  assert.match(live.steps.find(step => step.id === "burden")!.detail, /^3 of 3 burden domains/);
});

test("uncertainty lens leads with the published interval and never invents one", () => {
  const measures = bundle.burden_domains.flatMap(domain => domain.measures);
  const spending = measures.find(estimate => estimate.measure_id === "gross-all-cause-spending-total")!;
  assert.equal(formatEstimateRange(spending), "$72.0B–$122.5B");
  assert.equal(formatEstimateRange({ ...spending, interval_low: null }), null);
  // A unit that follows the numbers is split off so a long unit can wrap without breaking the range.
  const hours = measures.find(estimate => estimate.unit === "hours/person/year")!;
  const hoursRange = formatEstimateRange(hours)!;
  assert.match(hoursRange, /^[\d.]+–[\d.]+ hours\/person\/year$/);
  const lens = readSource("../src/components/UncertaintyLens.tsx");
  assert.match(lens, /const \[numbers, unit\] = splitRangeUnit\(range\)/);
  assert.match(lens, /No published interval/);
  assert.match(lens, /if \(!on \|\| estimate\.value === null\) return <>\{point\}<\/>/);
  assert.match(lens, /aria-pressed=\{on\}/);
  assert.doesNotMatch(lens, /localStorage|sessionStorage/);
});

test("provenance lineage reads only fields the reviewed artifact carries", () => {
  const graph = readSource("../src/components/ProvenanceGraph.tsx");
  for (const field of ["statistics_method", "weight_variable", "variance_stratum_variable", "cohort_definition", "source_locator", "code_commit"]) {
    assert.match(graph, new RegExp(field));
  }
  assert.match(graph, /bundle\.sources\.find\(candidate => candidate\.source_ref === estimate\.source_ref\)/);
  assert.match(graph, /rel="noopener noreferrer"/);
  assert.match(readSource("../src/components/BurdenMeasureList.tsx"), /<ProvenanceGraph estimate=\{activeEstimate\} \/>/);
});

test("forest plot axis always contains every study, the pooled interval and the no-effect line", () => {
  const studies = [0.72, 0.91, 0.58, 1.04].map((ratio, index) => ({ id: `s${index}`, label: `S${index}`, effect: Math.log(ratio), standardError: 0.12 + index * 0.03 }));
  const result = runMetaAnalysis(studies);
  const axis = buildForestAxis(result, "ratio");
  for (const study of result.studies) {
    assert.ok(axis.x(study.interval.low) > 0 && axis.x(study.interval.high) < 1000);
  }
  assert.ok(axis.nullX > 0 && axis.nullX < 1000);
  assert.ok(axis.ticks.some(tick => tick.label === "1"));
  assert.ok(axis.ticks.every(tick => tick.x >= 0 && tick.x <= 1000));
  assert.equal(formatEffect(Math.log(0.8), "ratio"), "0.80");
  const difference = buildForestAxis(runMetaAnalysis([
    { id: "a", label: "A", effect: -2, standardError: 0.5 }, { id: "b", label: "B", effect: 1, standardError: 0.6 }, { id: "c", label: "C", effect: 0.2, standardError: 0.4 }
  ]), "difference");
  assert.ok(difference.ticks.some(tick => tick.label === "0"));
  assert.ok(difference.ticks.length >= 3 && difference.ticks.length <= 12);
});

test("synthesis workbench labels its example as made up and stays outside the Brief", () => {
  const page = readSource("../src/pages/SynthesisPage.tsx");
  assert.match(page, /Illustrative example · made-up numbers, not real studies/);
  assert.match(page, /Exploratory arithmetic, not admitted evidence/);
  assert.match(page, /never enter Strategy Lab, the Planning Brief or any export/);
  assert.match(page, /Nothing you enter is saved or sent anywhere/);
  assert.doesNotMatch(page, /useArtifact|setScenario|localStorage|sessionStorage|fetch\(/);
  assert.doesNotMatch(page, /style=\{\{/);
  // Example labels never look like citations.
  assert.doesNotMatch(page, /et al\.|\b(19|20)\d{2}\b/);
});

test("tiny differences generate a bounded forest axis and keep nonzero output visible", () => {
  const result = runMetaAnalysis([
    { id: "a", label: "A", effect: 1e-20, standardError: 1e-21 },
    { id: "b", label: "B", effect: 2e-20, standardError: 2e-21 }
  ]);
  const axis = buildForestAxis(result, "difference");
  assert.ok(axis.ticks.length >= 3 && axis.ticks.length <= 12);
  assert.ok(axis.ticks.every(tick => Number.isFinite(tick.x)));
  assert.equal(formatEffect(1e-20, "difference"), "1.00e-20");
  assert.throws(() => runMetaAnalysis([
    { id: "a", label: "A", effect: 1, standardError: 1e-190 },
    { id: "b", label: "B", effect: 2, standardError: 1e-190 }
  ]), /precision is outside the numeric range/);
});

test("county candidate is real, complete, unreviewed and bound to one exact version", () => {
  const candidate = loadCountyCandidate();
  assert.equal(candidate.manifest.artifact_version, COUNTY_CANDIDATE_VERSION);
  assert.equal(candidate.manifest.release_status, "candidate_unreviewed");
  assert.match(candidate.manifest.code_commit ?? "", /^[0-9a-f]{40}$/);
  assert.match(candidate.indicators.find(indicator => indicator.source_measure_id === "ACCESS2")?.label ?? "", /^Lack of health insurance \(ages 18–64\)$/);
  assert.match(candidate.indicators.find(indicator => indicator.source_measure_id === "GHLTH")?.label ?? "", /^Fair or poor self-rated health$/);
  assert.equal(candidate.geography.state_fips, "54");
  assert.equal(candidate.counties.length, 55);
  assert.ok(candidate.counties.every(county => county.fips.startsWith("54") && county.path.startsWith("M")));
  assert.ok(candidate.indicators.length >= 5);
  assert.ok(candidate.indicators.every(indicator => indicator.source_ref === "cdc-places-county" || indicator.source_ref === "acs-5year-profile-county"));
  // Contiguity is symmetric and has no isolates.
  for (const [fips, neighbours] of Object.entries(candidate.adjacency)) {
    assert.ok(neighbours.length > 0, `${fips} has no neighbour`);
    for (const neighbour of neighbours) assert.ok(candidate.adjacency[neighbour]!.includes(fips), `${fips}-${neighbour} is one-way`);
  }
  // Every value sits inside its published limits and is a plausible percentage.
  for (const county of candidate.counties) {
    for (const entry of Object.values(county.values)) {
      if (!entry) continue;
      assert.ok(entry.value >= 0 && entry.value <= 100);
      if (entry.interval_low !== null && entry.interval_high !== null) assert.ok(entry.interval_low <= entry.value && entry.value <= entry.interval_high);
    }
  }
  assert.ok(candidate.sources.every(source => /^[0-9a-f]{64}$/.test(source.sha256) && !/[?&]key=/.test(source.source_locator)));
  assert.match(candidate.limitations.join(" "), /not Long COVID prevalence, burden or cost/);

  assert.throws(() => assertCountyCandidate({ ...candidate, manifest: { ...candidate.manifest, release_status: "reviewed_released" } }), /must be an unreviewed candidate/);
  assert.throws(() => assertCountyCandidate({ ...candidate, manifest: { ...candidate.manifest, artifact_version: "other" } }), /does not match/);
  assert.throws(() => assertCountyCandidate({ ...candidate, counties: candidate.counties.slice(1) }), /inconsistent/);
  const fips = candidate.counties[0]!.fips;
  assert.throws(() => assertCountyCandidate({ ...candidate, adjacency: { ...candidate.adjacency, [fips]: [fips] } }), /invalid adjacency/);
  assert.throws(() => assertCountyCandidate({ ...candidate, manifest: { ...candidate.manifest, code_commit: null } }), /missing its verified generator revision/);
});

test("spatial statistics run on the county candidate and are reproducible", () => {
  const candidate = loadCountyCandidate();
  const [first, second] = candidate.indicators;
  const { samples, excluded } = buildSpatialSamples(candidate.adjacency, indicatorValues(candidate, first!.indicator_id), indicatorValues(candidate, second!.indicator_id));
  assert.deepEqual(excluded, []);
  assert.equal(samples[0]!.ids.length, 55);
  const moran = globalMoran(samples[0]!);
  assert.deepEqual(moran, globalMoran(samples[0]!));
  assert.ok(moran.statistic > -1 && moran.statistic < 1);
  assert.ok(moran.pValue >= 1 / 1000 && moran.pValue <= 1);
  const local = localMoran(samples[0]!);
  assert.equal(local.length, 55);
  const pair = bivariateAssociation(samples[0]!, samples[1]!);
  assert.ok(Math.abs(pair.pearson.r) <= 1);
  assert.equal(pair.n, 55);
});

test("quantile classes cover every value and split evenly when values are distinct", () => {
  const values = Array.from({ length: 55 }, (_, index) => index + 1);
  const breaks = quantileBreaks(values, 5);
  assert.equal(breaks.length, 4);
  const counts = Array.from({ length: 5 }, (_, klass) => values.filter(value => classify(value, breaks) === klass).length);
  assert.deepEqual(counts, [11, 11, 11, 11, 11]);
  assert.deepEqual(quantileBreaks([], 5), []);
  assert.equal(classify(-5, breaks), 0);
  assert.equal(classify(999, breaks), 4);
});

test("the county candidate never reaches the reviewed loaders, the Brief or any export", () => {
  for (const path of [
    "../src/data/ArtifactContext.tsx", "../src/data/reviewedLocalContext.ts", "../src/pages/BriefPage.tsx",
    "../src/data/aiHandoff.ts", "../src/pages/LocalContextPage.tsx", "../src/pages/DataRequestsPage.tsx",
    "../../../packages/brief-core/src/index.ts"
  ]) {
    assert.doesNotMatch(readSource(path), /countyCandidate|county-context\.candidate|COUNTY_CANDIDATE/, path);
  }
  const brief = buildPlanningBrief({
    context: bundle.context,
    estimates: bundle.burden_domains.flatMap(domain => domain.measures),
    localContext: loadReviewedWvLocalContextArtifact().indicators,
    evidence: [], dataRequests: [], generatedAt: "2026-12-10T00:00:00Z"
  });
  const json = serializeBriefJson(brief);
  assert.doesNotMatch(json, /county\.places|candidate_unreviewed|cdc-places/);
  assert.ok(brief.local_context.every(record => record.geography_type === "state"));
  const page = readSource("../src/pages/CountyMapPage.tsx");
  assert.match(page, /Unreviewed candidate preview/);
  assert.match(page, /never enter the Planning\s+Brief or any export/);
  assert.match(page, /Read these as geographic co-occurrence, not cause/);
  assert.match(page, /View county values as a table/);
  assert.doesNotMatch(page, /style=\{\{/);
  // Only the lazily loaded map page imports the candidate.
  assert.match(readSource("../src/App.tsx"), /const CountyMapPage = lazy\(\(\) => import\("\.\/pages\/CountyMapPage"\)\)/);
});

test("command palette finds pages, measures, indicators and assumptions, ranking label matches first", () => {
  const commands = buildPaletteCommands({ bundle, localContext: loadReviewedWvLocalContextArtifact(), advisorAvailable: false });
  assert.equal(commands.filter(command => command.group === "Burden measures").length, 21);
  assert.equal(commands.filter(command => command.group === "Local indicators").length, 34);
  assert.equal(commands.filter(command => command.group === "Assumptions").length, 8);
  assert.equal(commands.some(command => command.id === "go:/advisor"), false);
  assert.equal(buildPaletteCommands({ bundle: null, localContext: null, advisorAvailable: true }).some(command => command.id === "go:/advisor"), true);
  assert.equal(new Set(commands.map(command => command.id)).size, commands.length);

  const empty = filterPaletteCommands(commands, "  ");
  assert.ok(empty.every(command => command.group === "Go to" || command.group === "Actions"));
  assert.equal(filterPaletteCommands(commands, "meta analysis")[0]!.id, "go:/synthesis");
  assert.equal(filterPaletteCommands(commands, "moran")[0]!.id, "go:/map");
  assert.equal(filterPaletteCommands(commands, "planning brief")[0]!.id, "go:/brief");
  assert.equal(filterPaletteCommands(commands, "present")[0]!.id, "go:/brief/present");
  assert.equal(filterPaletteCommands(commands, "boardroom")[0]!.id, "go:/brief/present");
  assert.equal(filterPaletteCommands(commands, "uncertainty")[0]!.id, "action:lens");
  const capacity = filterPaletteCommands(commands, "program capacity");
  assert.equal(capacity[0]!.run.type === "navigate" && capacity[0]!.run.to, "/pilot#pilot-assumptions");
  assert.ok(filterPaletteCommands(commands, "out-of-pocket").every(command => command.group === "Burden measures"));
  assert.deepEqual(filterPaletteCommands(commands, "zzzz-no-match"), []);
  assert.ok(filterPaletteCommands(commands, "e", 5).length <= 5);

  const palette = readSource("../src/components/CommandPalette.tsx");
  assert.match(palette, /role="combobox"/);
  assert.match(palette, /aria-activedescendant/);
  assert.match(palette, /event\.metaKey \|\| event\.ctrlKey/);
});

test("saved scenarios are wired as an explicit Strategy Lab tab and the scope strip tells the truth", () => {
  const config = readSource("../src/pages/pilot/pilotConfig.ts");
  assert.match(config, /\{ id: "saved", label: "Saved scenarios" \}/);
  const provider = readSource("../src/data/ScenarioLibraryContext.tsx");
  // A change is adopted only after the browser confirms the write.
  assert.match(provider, /if \(written\.status !== "saved"\) \{/);
  const rejectsUnconfirmedWrite = provider.indexOf('if (written.status !== "saved")');
  const adoptsSavedCatalog = provider.indexOf("setLibrary({ catalog: outcome.catalog,");
  assert.ok(rejectsUnconfirmedWrite >= 0 && adoptsSavedCatalog > rejectsUnconfirmedWrite);
  assert.doesNotMatch(provider, /useEffect/, "nothing is saved or restored automatically");
  const panel = readSource("../src/pages/pilot/SavedScenariosPanel.tsx");
  assert.match(panel, /A scenario is saved only when you choose to save it/);
  assert.match(panel, /no score,\s+ranking or recommended scenario/);
  // Each compared version keeps its assumption and evidence basis (issue #32).
  assert.match(panel, /Basis \(as saved\)/);
  assert.match(panel, /National evidence release/);
  assert.match(panel, /browser storage is not encrypted/);
  assert.doesNotMatch(panel, /style=\{\{/);
  const strip = readSource("../src/components/WorkspaceContextStrip.tsx");
  assert.match(strip, /Only scenarios you explicitly save in Strategy Lab are kept/);
  // The workspace itself is still not persisted.
  assert.doesNotMatch(readSource("../src/data/ArtifactContext.tsx"), /localStorage|sessionStorage/);
});

test("reviewed-evidence styling is reserved for released evidence", () => {
  // Exploratory arithmetic, unreviewed candidates and saved assumptions must not look reviewed.
  const notEvidence = [
    "../src/pages/SynthesisPage.tsx",
    "../src/pages/SynthesisPage.css",
    "../src/pages/CountyMapPage.tsx",
    "../src/pages/CountyMapPage.css",
    "../src/pages/pilot/SavedScenariosPanel.tsx",
    "../src/pages/pilot/SavedScenariosPanel.css",
    "../src/components/CommandPalette.css"
  ];
  for (const path of notEvidence) {
    assert.doesNotMatch(readSource(path), /status-reviewed|--do-reviewed-/, path);
  }
  const tools = readSource("../src/components/InsightTools.css");
  const rulesFor = (selector: string) =>
    tools.split("}").filter(rule => rule.includes(selector)).join("}");
  assert.doesNotMatch(rulesFor(".lens-toggle"), /--do-reviewed-/);
  assert.doesNotMatch(rulesFor(".edition-readiness-"), /--do-reviewed-/);
});
