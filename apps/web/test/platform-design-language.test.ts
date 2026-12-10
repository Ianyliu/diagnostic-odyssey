import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { COVERAGE_CATALOG } from "../src/data/coverageCatalog.ts";

const readSource = (path: string) =>
  readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

const tokens = readSource("../../../packages/ui/src/styles.css");
const lightBlock = tokens.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
const darkBlock = tokens.match(/:root\[data-theme="dark"\]\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";

function hexToken(block: string, name: string): string {
  const match = block.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\b`));
  assert.ok(match, `Missing hex token ${name}`);
  return match[1]!.toLowerCase();
}

function luminance(hex: string): number {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [bright, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (bright + 0.05) / (dark + 0.05);
}

function cssFiles(directory: string): string[] {
  const root = fileURLToPath(new URL(directory, import.meta.url));
  return readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter(name => name.endsWith(".css"))
    .map(name => readFileSync(`${root}/${name}`, "utf8"));
}

test("one token file owns shape, spacing, type, elevation and motion scales", () => {
  for (const token of [
    "--do-radius-xs", "--do-radius-control", "--do-radius-card", "--do-radius-panel", "--do-radius-stage", "--do-radius-pill",
    "--do-space-1", "--do-space-4", "--do-space-8",
    "--do-text-micro", "--do-text-caption", "--do-text-small", "--do-display-m", "--do-display-xl",
    "--do-elevation-1", "--do-elevation-2", "--do-elevation-3",
    "--do-motion-fast", "--do-motion-standard", "--do-motion-enter", "--do-ease-out",
    "--do-content-width", "--do-gutter"
  ]) {
    assert.match(lightBlock, new RegExp(`${token}:`), `${token} must be defined in :root`);
  }
  // The former duplicate scale (short/medium beside fast/standard) must not come back anywhere.
  const appCss = cssFiles("../src").join("\n");
  assert.doesNotMatch(tokens + appCss, /--do-motion-(short|medium)\b/);
  // App stylesheets consume the motion scale; they do not redefine it.
  assert.doesNotMatch(appCss, /^\s*--do-motion-[a-z]+\s*:/m);
});

test("elevation never derives from text ink, which would invert to a glow in dark mode", () => {
  assert.doesNotMatch(tokens, /--do-(shadow|elevation)[a-z0-9-]*:[^;]*var\(--do-text\)/);
  assert.equal(hexToken(lightBlock, "--do-shadow-color"), "#101b32");
  assert.equal(hexToken(darkBlock, "--do-shadow-color"), "#000000");
  assert.match(lightBlock, /--do-shadow-soft:\s*var\(--do-elevation-2\)/);
});

test("anchored sections clear the sticky header in every shell layout", () => {
  assert.match(lightBlock, /--do-sticky-offset:\s*calc\(var\(--do-shell-height\) \+ 20px\)/);
  const workspace = readSource("../src/workspace.css");
  assert.match(workspace, /@media \(max-width: 1180px\)\s*\{\s*:root\s*\{[^}]*--do-sticky-offset:\s*84px/);
  // Short viewports unstick the header, so the offset returns to plain breathing room.
  assert.match(workspace, /@media \(max-height: 560px\)\s*\{\s*:root\s*\{[^}]*--do-sticky-offset:\s*16px/);
  assert.match(readSource("../src/styles.css"), /scroll-padding-block-start:\s*var\(--do-sticky-offset\)/);
});

test("on-dark ink-band tokens meet AA against both the light-theme and dark-theme stage", () => {
  const stages = [hexToken(lightBlock, "--do-ink-band"), hexToken(darkBlock, "--do-ink-band")];
  for (const name of ["--do-ink-band-accent", "--do-ink-band-emphasis", "--do-ink-band-soft"]) {
    const ink = hexToken(lightBlock, name);
    for (const stage of stages) {
      assert.ok(contrast(ink, stage) >= 4.5, `${name} ${ink} on ${stage} = ${contrast(ink, stage).toFixed(2)}:1`);
    }
  }
  const overview = readSource("../src/pages/OverviewPage.css");
  assert.match(overview, /color:\s*var\(--do-ink-band-accent\)/);
  assert.match(overview, /border:\s*1px solid var\(--do-ink-band-border\)/);
});

test("status pills pair every colour role with a non-colour glyph", () => {
  const styles = readSource("../src/styles.css");
  assert.match(styles, /\.status::before\s*\{[^}]*background:\s*currentColor/);
  assert.match(styles, /\.status-assumption::before\s*\{[^}]*repeating-linear-gradient\(45deg/);
  assert.match(styles, /\.status-gap::before, \.status-unavailable::before\s*\{[^}]*dashed/);
  assert.match(styles, /\.status-selection::before\s*\{[^}]*inset 0 0 0 2px currentColor/);
  assert.match(styles, /\.status-ai::before\s*\{[^}]*dotted/);
});

test("buttons have hover and pressed states that never override a component's own skin", () => {
  const styles = readSource("../src/styles.css");
  assert.match(styles, /\.button:where\(:hover:not\(:disabled, \[aria-disabled="true"\]\)\)/);
  assert.match(styles, /\.button:where\(:active:not\(:disabled, \[aria-disabled="true"\]\)\)/);
  assert.match(styles, /\.button:disabled,\s*\.button\[aria-disabled="true"\]/);
});

test("shared stylesheets stay human-readable: no minified rule runs (#39)", () => {
  for (const path of ["../src/styles.css", "../src/workspace.css", "../../../packages/ui/src/styles.css"]) {
    for (const [index, line] of readSource(path).split("\n").entries()) {
      // A rule after a closing brace on the same line is the signature of minified CSS.
      assert.doesNotMatch(line, /\}\s*[.#@a-z][^{}]*\{/i, `${path}:${index + 1} holds more than one rule`);
      assert.doesNotMatch(line, /[a-z-]+:[^\s;{}][^;{}]*;[a-z-]+:[^\s]/i, `${path}:${index + 1} is minified`);
    }
  }
});

test("landing leads with the platform and names Long COVID as the live edition", () => {
  const overview = readSource("../src/pages/OverviewPage.tsx");
  assert.match(overview, /Decision intelligence for health-care burden &amp; cost/);
  assert.match(overview, /<span className="atlas-edition-chip-tag">Edition 01 · Live<\/span>/);
  assert.match(overview, /Long COVID · U\.S\. national &amp; West Virginia/);
  // The platform sentence promises a method, never evidence beyond the live edition.
  const heroSub = overview.match(/<p className="atlas-hero-sub">([\s\S]*?)<\/p>/)?.[1] ?? "";
  assert.match(heroSub, /reviewed evidence/);
  assert.doesNotMatch(heroSub, /\d/);
  assert.doesNotMatch(heroSub, /savings|ROI|predict|reduce costs|cure/i);
  assert.ok(overview.indexOf("<LandingAiDemo") < overview.indexOf("<LandingPlatformRoadmap />"));
  assert.ok(overview.indexOf("<LandingPlatformRoadmap />") < overview.indexOf("atlas-closing-band"));
});

test("platform roadmap shows one live edition and labels every planned one as carrying no data", () => {
  const roadmap = readSource("../src/components/LandingPlatformRoadmap.tsx");
  assert.match(roadmap, /COVERAGE_CATALOG\.map/);
  assert.match(roadmap, /onClick=\{\(\) => openEdition\(entry\.id\)\}/);
  assert.match(roadmap, /No data loaded · view planned scope/);
  assert.match(roadmap, /A planned edition shows no figures until an independent review\s+releases them/);
  assert.doesNotMatch(roadmap, /style=\{\{/);

  assert.equal(COVERAGE_CATALOG.filter(entry => entry.status === "live").length, 1);
  assert.equal(COVERAGE_CATALOG[0]!.status, "live");
  for (const planned of COVERAGE_CATALOG.filter(entry => entry.status !== "live")) {
    assert.deepEqual(planned.sourceHighlights, [], `${planned.id} must not list datasets`);
    assert.match(planned.whyNotBorrowed, /never borrowed/i);
    assert.doesNotMatch(`${planned.title} ${planned.summary}`, /\d/, `${planned.id} must not state a figure`);
  }
  const payer = COVERAGE_CATALOG.find(entry => entry.id === "payer-source-of-payment");
  assert.ok(payer);
  assert.match(payer.limitations.join(" "), /no payer split, attributable cost, or savings figure is loaded/);
});

test("footer states the product boundary and keeps the verified source revision", () => {
  const shell = readSource("../src/components/AppShell.tsx");
  assert.match(shell, /Decision intelligence for health-care burden and cost/);
  assert.match(shell, /Not medical advice, a forecast, or a savings estimate\./);
  assert.match(shell, /<small className="source-revision" aria-label="Application source revision">/);
  assert.match(shell, /displayBuildProvenance\(__DO_BUILD_PROVENANCE__\)/);
  assert.doesNotMatch(shell, /style=\{\{/);
});
