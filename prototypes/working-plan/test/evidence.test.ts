import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { canDisplayDistributionSummary, canExportEstimate, type Estimate } from "@diagnostic-odyssey/contracts";
import { loadReviewedMepsArtifact } from "../../../apps/web/src/data/reviewedArtifact.ts";
import { formatEstimateValue } from "../../../apps/web/src/data/formatEstimateValue.ts";
import { DEFAULT_FEATURED, figureById, groundGroups, loadEvidence, nationalFigures, quoteSentence, SHELVES, splitUnit } from "../src/model/evidence.ts";

const repo = path.resolve(fileURLToPath(new URL("../../../", import.meta.url)));
const evidence = loadEvidence();
const figures = nationalFigures(evidence.bundle);
const released = evidence.bundle.burden_domains.flatMap(domain => domain.measures).filter(canExportEstimate);

test("packages resolve inside this worktree, never another checkout", () => {
  const resolved = fileURLToPath(import.meta.resolve("@diagnostic-odyssey/contracts"));
  assert.ok(resolved.startsWith(path.join(repo, "packages") + path.sep), resolved);
});

test("the prototype loads exactly the production artifact through the production loader", () => {
  assert.deepEqual(evidence.bundle, loadReviewedMepsArtifact());
  assert.equal(evidence.localContextStatus, "loaded");
  assert.equal(evidence.localContext?.indicators.length, 34);
});

test("every released national estimate is shown once, on exactly one shelf; nothing unreleased is shown", () => {
  assert.equal(figures.length, released.length);
  assert.deepEqual(figures.map(f => f.id).sort(), released.map(e => e.estimate_id).sort());
  for (const figure of figures) assert.ok(SHELVES.some(shelf => shelf.id === figure.shelf));
  const shelfCounts = Object.fromEntries(SHELVES.map(shelf => [shelf.id, figures.filter(f => f.shelf === shelf.id).length]));
  assert.deepEqual(shelfCounts, { who: 1, spending: 4, care: 8, time: 4, distress: 4 });
  for (const figure of figures) assert.equal(figure.domainId, SHELVES.find(shelf => shelf.id === figure.shelf)?.domainId);
});

/** An independent formatter written for the test (not Intl compact), to catch any re-rounding. */
function independentFigure(e: Estimate): string {
  const v = e.value as number;
  const group = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  switch (e.unit) {
    case "proportion": return `${(v * 100).toFixed(1)}%`;
    case "USD/year": return `$${(v / 1e9).toFixed(1)}B`;
    case "USD/person/year": return `$${group(Math.round(v))}`;
    case "people": return `${(v / 1e6).toFixed(1)}M`;
    default: return Math.abs(v) >= 1 ? String(Number(v.toFixed(1))) : v.toFixed(2);
  }
}

test("number fidelity: each figure equals the production formatter and an independent rounding of the artifact value", () => {
  for (const figure of figures) {
    assert.equal(figure.valueText, formatEstimateValue(figure.estimate), figure.id);
    assert.equal(figure.figure, splitUnit(formatEstimateValue(figure.estimate), figure.estimate.unit), figure.id);
    assert.equal(figure.figure, independentFigure(figure.estimate), figure.id);
  }
  assert.equal(figureById(figures, "meps24-current-long-covid-population").figure, "6.8M");
  assert.equal(figureById(figures, "meps24-gross-all-cause-spending-total").figure, "$97.3B");
  assert.equal(figureById(figures, "meps24-gross-all-cause-spending-mean").figure, "$14,238");
  assert.equal(figureById(figures, "meps24-healthcare-paperwork-time-mean").figure, "24.5");
  assert.equal(figureById(figures, "meps24-k6-serious-distress").figure, "14.1%");
  assert.equal(figureById(figures, "meps24-gross-all-cause-spending-mean").intervalText, "95% CI $10,668–$17,807");
});

test("Typical Ranges appear only where the production gate allows, with the released quantiles", () => {
  const withRange = figures.filter(f => f.typicalRange).map(f => f.id).sort();
  const gated = released.filter(canDisplayDistributionSummary).map(e => e.estimate_id).sort();
  assert.deepEqual(withRange, gated);
  assert.deepEqual(withRange, ["meps24-gross-all-cause-spending-mean", "meps24-healthcare-paperwork-time-mean"]);
  const spend = figureById(figures, "meps24-gross-all-cause-spending-mean").typicalRange;
  assert.deepEqual([spend?.p25, spend?.p50, spend?.p75], ["$1,116", "$3,624", "$14,840"]);
  const hours = figureById(figures, "meps24-healthcare-paperwork-time-mean").typicalRange;
  assert.deepEqual([hours?.p25, hours?.p50, hours?.p75], ["0", "3", "12"]);
});

test("nested out-of-pocket figures point at their parent totals and are never summed", () => {
  assert.equal(figureById(figures, "meps24-out-of-pocket-spending-total").parentId, "meps24-gross-all-cause-spending-total");
  assert.equal(figureById(figures, "meps24-out-of-pocket-spending-mean").parentId, "meps24-gross-all-cause-spending-mean");
  assert.equal(figures.filter(f => f.parentId).length, 2);
});

test("plain labels keep every qualifier of the reviewed label", () => {
  for (const figure of figures) {
    const official = figure.official.toLowerCase();
    const plain = figure.plain.toLowerCase();
    if (official.includes("all-cause")) assert.match(plain, /all causes|any cause/, figure.id);
    if (official.startsWith("mean")) assert.match(plain, /\(mean\)/, figure.id);
    if (/k6|phq-2/.test(official)) assert.equal(figure.caution, "A screen, not a diagnosis.", figure.id);
    if (official.includes("annualized")) assert.match(plain, /annualized/, figure.id);
  }
});

test("quote sentences carry the production value and interval and nothing else numeric", () => {
  for (const figure of figures) {
    const sentence = quoteSentence(figure);
    assert.ok(sentence.includes(figure.valueText) && sentence.includes(figure.intervalText), figure.id);
    const numbers = sentence.replace(figure.valueText, "").replace(figure.intervalText, "").replace(figure.plain, "").match(/\d[\d,.]*/g) ?? [];
    assert.deepEqual(numbers.filter(n => !["18", "64", "2024"].includes(n)), [], figure.id);
  }
});

test("featured defaults are released estimates", () => {
  for (const id of DEFAULT_FEATURED) assert.ok(released.some(e => e.estimate_id === id), id);
});

test("West Virginia ground: every one of the 34 records appears exactly once, formatted by production", () => {
  const artifact = evidence.localContext;
  assert.ok(artifact);
  const placed = groundGroups(artifact).flatMap(group => group.records.map(record => record.indicator_id));
  assert.equal(placed.length, 34);
  assert.equal(new Set(placed).size, 34);
  assert.ok(!groundGroups(artifact).some(group => group.id === "other"));
});

test("measures from the later self-administered questionnaires name that narrower cohort when quoted", () => {
  for (const figure of figures) {
    const later = /SAQ/.test(figure.estimate.weight_variable ?? "");
    assert.equal(/later MEPS questionnaire/.test(quoteSentence(figure)), later, figure.id);
  }
  assert.equal(figures.filter(f => /SAQ/.test(f.estimate.weight_variable ?? "")).length, 8);
});
