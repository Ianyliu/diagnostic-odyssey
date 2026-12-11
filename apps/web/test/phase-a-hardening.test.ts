import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

function readSource(path: string): string {
  return readFileSync(resolve(import.meta.dirname, path), "utf8");
}

test("AppShell exposes a working skip link and focusable main target", () => {
  const shell = readSource("../src/components/AppShell.tsx");
  assert.match(shell, /className="skip-link" href="#main-content"/);
  assert.match(shell, /<main id="main-content" tabIndex=\{-1\}[^>]*>/);
});

test("unexpected render failures use an accessible evidence-honest fallback", () => {
  const boundary = readSource("../src/components/ErrorBoundary.tsx");
  const app = readSource("../src/App.tsx");
  assert.match(app, /<ErrorBoundary>\s*<ArtifactProvider>/);
  assert.match(boundary, /className="skip-link" href="#main-content"/);
  assert.match(boundary, /<main id="main-content"[^>]*tabIndex=\{-1\}/);
  assert.match(boundary, /role="alert"/);
  assert.match(boundary, /unexpected error/i);
  assert.match(boundary, /No substitute evidence or estimate has been created/);
  assert.match(boundary, /window\.location\.reload/);
  assert.doesNotMatch(boundary, /artifact is invalid|invalid artifact/i);
});

test("Planning Brief print contract hides chrome but retains substantive content and provenance", () => {
  const styles = readSource("../src/styles.css");
  const tokens = readSource("../../../packages/ui/src/styles.css");
  const briefStyles = readSource("../src/pages/BriefPage.css");
  const brief = readSource("../src/pages/BriefPage.tsx");
  assert.match(styles, /@media print/);
  for (const selector of [
    "\\.site-header",
    "\\.site-footer",
    "\\.brief-export-actions"
  ]) {
    assert.match(styles, new RegExp(selector));
  }
  assert.doesNotMatch(styles, /\.brief-content\s*\{[^}]*display:\s*none/i);
  assert.match(tokens, /@media print\s*\{\s*:root,\s*:root\[data-theme="dark"\]\s*\{/);
  assert.match(tokens, /--do-canvas:\s*#ffffff/);
  assert.match(briefStyles, /@media print\s*\{/);
  assert.match(briefStyles, /\.planning-brief-page \.brief-burden-table\s*\{[^}]*table-layout:\s*fixed/);
  assert.match(briefStyles, /\.planning-brief-page \.brief-burden-details::details-content\s*\{\s*content-visibility:\s*visible\s*!important/);
  assert.match(brief, /className="print-provenance"/);
  assert.match(brief, /National reviewed artifact:<\/b> \{brief\.artifact_version\}/);
  assert.match(brief, /brief\.context\.local_context_id &&/);
  assert.match(brief, /Reviewed local-context artifact:/);
  assert.match(brief, /Generated:<\/b> \{brief\.generated_at\}/);
});

test("JSON companion remains derived from the same gated brief object and artifact version", () => {
  const brief = readSource("../src/pages/BriefPage.tsx");
  assert.match(brief, /serializeBriefJson\(brief\)/);
  assert.match(brief, /anchor\.download\s*=\s*brief\.artifact_version \+ "-planning-brief\.json"/);
  // The Brief is composed in one shared module, which the page reads through usePlanningBrief.
  const composition = readSource("../src/data/planningBriefComposition.ts");
  assert.match(brief, /const \{ brief, staleSelectedDataRequestCount \} = usePlanningBrief\(\)/);
  // One shared composer: the Brief page and the boardroom deck read the same Brief object.
  assert.match(readSource("../src/data/usePlanningBrief.ts"), /composeSharedPlanningBrief\(\{/);
  assert.match(composition, /compose: \(sources: PlanningBriefSources\) => PlanningBrief = composePlanningBrief/);
  assert.match(composition, /dataRequests: selectedDataRequests/);
  assert.match(composition, /localContext: briefLocalContext/);
  assert.match(composition, /withStaleSelectedDataRequestWarning/);
});

test("shell keeps navigation and editions available at narrow widths without sticky overlap", () => {
  const shell = readSource("../src/components/AppShell.tsx");
  const workspace = readSource("../src/workspace.css");
  const styles = readSource("../src/styles.css");
  const main = readSource("../src/main.tsx");

  assert.match(shell, /aria-expanded=\{menuOpen\}/);
  assert.match(shell, /aria-controls="primary-navigation workspace-tools"/);
  assert.match(shell, /event\.key !== "Escape"/);
  assert.match(shell, /menuToggle\.current\?\.focus\(\)/);
  assert.match(shell, /<EditionDrawer/);
  assert.match(workspace, /@media \(max-width: 820px\)\s*\{/);
  assert.match(workspace, /\.primary-nav\.open\s*\{[\s\S]*?display:\s*grid/);
  assert.ok(main.indexOf('import "./styles.css"') < main.indexOf('import "./workspace.css"'));
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(styles, /scroll-behavior:\s*auto\s*!important/);
});

test("focusable Brief burden tables expose a named scroll region and table caption", () => {
  const brief = readSource("../src/pages/BriefPage.tsx");
  assert.match(brief, /className="brief-burden-table-wrap" role="region" tabIndex=\{0\} aria-label=/);
  assert.match(brief, /<caption className="sr-only">\{group\.label\} reviewed national burden findings<\/caption>/);
});

test("existing decision visual text/table alternatives remain present", () => {
  const sensitivity = readSource("../src/components/SensitivityExplorer.tsx");
  const pilot = readSource("../src/components/PilotDecisionVisuals.tsx");
  const hpsa = readSource("../src/components/HpsaRuralComposition.tsx");
  assert.match(sensitivity, /View sensitivity values as a table/);
  assert.match(sensitivity, /<table className="visual-data-table">/);
  assert.match(pilot, /aria-label=/);
  assert.match(hpsa, /aria-label=/);
  assert.match(hpsa, /hpsa-legend/);
});
