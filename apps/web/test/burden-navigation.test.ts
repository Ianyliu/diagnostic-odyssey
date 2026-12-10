import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { stageViewsForPath } from "../src/data/workspaceNavigation.ts";
const page = readFileSync(new URL("../src/pages/BurdenPage.tsx", import.meta.url), "utf8");

test("Costs page provides clean category tabs and slide-over methodology drawer", () => {
  for (const label of ["All", "Medical", "Time", "Human"]) {
    assert.ok(page.includes(label), label);
  }
  assert.match(page, /<DetailDrawer/);
  assert.match(page, /Methods &amp; Limits/);
});

test("direct burden links preserve standalone domain pages and U09 secondary navigation", () => {
  assert.match(page, /to="\/burden\/medical#linked-condition-secondary-heading"/);
  // The domain ledgers and Evidence limits are listed once, in the bar under the header.
  const views = stageViewsForPath("/burden")!.views.map(view => view.to);
  for (const to of ["/burden/medical", "/burden/admin", "/burden/human", "/evidence"]) assert.ok(views.includes(to), to);
  // The domain with no released measures stays named on the page itself.
  assert.match(page, /WORK_FUNCTION_GAP = \{ to: "\/burden\/work", label: "Work & function \(unavailable\)" \}/);
  assert.match(page, /to="\/local-context"/);
  assert.match(page, /<BurdenMeasureList\s+estimates=\{domain\.measures\}/);
});
