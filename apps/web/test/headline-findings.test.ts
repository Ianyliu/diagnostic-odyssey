import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { canExportEstimate } from "@diagnostic-odyssey/contracts";
import { loadReviewedMepsArtifact } from "../src/data/reviewedArtifact.ts";
import { BRIEF_HEADLINE_IDS } from "../src/data/briefExecutiveHeadlines.ts";
import { HEADLINE_FINDINGS, PRIMARY_TIME_ID, SEPARATE_TIME_ID, selectHeadlineFindings, selectSeparateTime } from "../src/data/headlineFindings.ts";

const bundle = loadReviewedMepsArtifact();

test("headline findings resolve to reviewed export-eligible national estimates", () => {
  const rows = selectHeadlineFindings(bundle);
  assert.equal(rows.length, HEADLINE_FINDINGS.length);
  for (const { estimate } of rows) {
    assert.ok(canExportEstimate(estimate));
    assert.equal(typeof estimate.value, "number");
  }
});

test("U09 and unreviewed measures never enter Overview", () => {
  for (const spec of HEADLINE_FINDINGS) {
    assert.match(spec.estimateId, /^meps24-/);
    assert.doesNotMatch(spec.estimateId, /u09|linked-condition/i);
  }
});

test("headline interpretations remain descriptive and screening is not diagnosis", () => {
  const labels = selectHeadlineFindings(bundle).map(({ spec, estimate }) => spec.label(estimate)).join(" ");
  assert.doesNotMatch(labels, /caused by|attributable|savings|ROI|diagnosed with depression/i);
  assert.match(labels, /a screen, not a diagnosis/);
  assert.match(labels, /all causes/);
  assert.match(labels, /medical bills and insurance/);
  assert.match(labels, /K6 threshold/);
});

test("one administrative-time figure leads everywhere, and the other keeps its own name", () => {
  assert.equal(BRIEF_HEADLINE_IDS.paperwork, PRIMARY_TIME_ID, "the Brief and Burden lead with the same record");
  const strata = readFileSync(new URL("../src/components/LandingBurdenStrata.tsx", import.meta.url), "utf8");
  assert.ok(strata.includes(`const paperwork = byId.get("${PRIMARY_TIME_ID}")`), "and so does the homepage");
  const ids = HEADLINE_FINDINGS.map(spec => spec.estimateId);
  assert.ok(ids.includes(PRIMARY_TIME_ID) && !ids.includes(SEPARATE_TIME_ID));
  const primary = selectHeadlineFindings(bundle).find(({ estimate }) => estimate.estimate_id === PRIMARY_TIME_ID)!;
  assert.match(primary.spec.label(primary.estimate), /hours per person a year, on average, .*paperwork and navigation/, "it says it is an average");
  // The mean lies above the middle half of responses, so pages must never show it without the median.
  assert.ok((primary.estimate.value ?? 0) > primary.estimate.distribution_summary!.p75);
  assert.match(readFileSync(new URL("../src/pages/BurdenPage.tsx", import.meta.url), "utf8"), /typicalResponse\(estimate\)/);
  const separate = selectSeparateTime(bundle)!;
  assert.equal(separate.estimate_id, SEPARATE_TIME_ID);
  assert.notEqual(separate.denominator, primary.estimate.denominator, "the two questions have different respondents");
});

test("the separate time measure passes the same release gate", () => {
  const withheld = structuredClone(bundle);
  for (const domain of withheld.burden_domains) for (const measure of domain.measures) {
    if (measure.estimate_id === SEPARATE_TIME_ID) (measure as { release_status: string }).release_status = "suppressed";
  }
  assert.equal(selectSeparateTime(withheld), null);
});

test("ordinary estimate count uses reviewed export eligibility rather than a literal", () => {
  const selected = bundle.burden_domains.flatMap(domain => domain.measures).filter(canExportEstimate);
  assert.equal(selected.length, 21);
  const overview = readFileSync(new URL("../src/pages/OverviewPage.tsx", import.meta.url), "utf8");
  assert.match(overview, /filter\(canExportEstimate\)\.length/);
  assert.doesNotMatch(overview, /Explore all 21/);
});

test("Overview keeps Two-Lens separation without blending and displays concise descriptive captions", () => {
  const source = readFileSync(new URL("../src/pages/OverviewPage.tsx", import.meta.url), "utf8");
  assert.match(source, /National reality\. Local ground\./);
  assert.match(source, /State indicators cannot be used to rescale national estimates/);
  assert.match(source, /National spending is all-cause and descriptive/);
  assert.doesNotMatch(source, /overview-role-grid|roles\.map/);
});
