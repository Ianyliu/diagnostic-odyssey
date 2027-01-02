import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DESIGN_CANDIDATES } from "../src/design/candidates.ts";
import { DESIGN_IDS, designCandidatesEnabled, parseDesign, strategyLabHome } from "../src/design/designStore.ts";
import { RECORD_KINDS, gaps, looseRecords, openingRecord } from "../src/design/records.ts";
import { confluence, nearestStrand, strandPath, voyage, voyageLanes } from "../src/design/strands.ts";
import { PRIMARY_TIME_ID } from "../src/data/headlineFindings.ts";
import { createPlanningScenarioDefaults } from "../src/data/planningScenarioDefaults.ts";
import { loadReviewedMepsArtifact } from "../src/data/reviewedArtifact.ts";
import { pageTitleForPath, routeFirstViews, stageViewsForPath } from "../src/data/workspaceNavigation.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const skins = read("../src/design/skins.css");
const base = read("../../../packages/ui/src/styles.css");

const tokens = (block: string) => new Map([...block.matchAll(/(--do-[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\b/g)].map(match => [match[1]!, match[2]!.toLowerCase()]));
const blockAfter = (css: string, selector: string) => {
  const at = css.indexOf(`${selector} {`);
  return at < 0 ? "" : css.slice(at, css.indexOf("\n}", at));
};
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255).map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high! + 0.05) / (low! + 0.05); };

const PAIRS: readonly (readonly [string, string, number])[] = [
  ["--do-text", "--do-canvas", 4.5], ["--do-text", "--do-surface", 4.5], ["--do-text", "--do-surface-elevated", 4.5],
  ["--do-text-muted", "--do-canvas", 4.5], ["--do-text-muted", "--do-surface", 4.5], ["--do-text-muted", "--do-surface-elevated", 4.5],
  ["--do-accent", "--do-canvas", 4.5], ["--do-accent", "--do-surface", 4.5], ["--do-accent-contrast", "--do-accent", 4.5],
  ["--do-reviewed-text", "--do-canvas", 4.5], ["--do-assumption-text", "--do-canvas", 4.5], ["--do-error-text", "--do-canvas", 4.5],
  ["--do-control-border", "--do-canvas", 3], ["--do-focus", "--do-canvas", 3]
];

const light = tokens(blockAfter(base, ":root")), dark = tokens(blockAfter(base, ':root[data-theme="dark"]'));

test("every skin keeps text, controls and focus readable in light and dark", () => {
  const checked: string[] = [];
  const check = (name: string, start: Map<string, string>, selector: string) => {
    const all = new Map([...start, ...tokens(blockAfter(skins, selector))]);
    for (const [front, back, least] of PAIRS) {
      const ratio = contrast(all.get(front)!, all.get(back)!);
      assert.ok(ratio >= least, `${name}: ${front} on ${back} is ${ratio.toFixed(2)}, needs ${least}`);
    }
    checked.push(name);
  };
  for (const id of DESIGN_IDS.filter(item => item !== "current")) {
    check(`${id} light`, light, `html[data-design="${id}"]`);
    check(`${id} dark`, dark, `html[data-design="${id}"][data-theme="dark"]`);
  }
  check("dark stage", light, ".ink");
  check("dark header", light, 'html:is([data-design="channel"], [data-design="night"], [data-design="voyage"]) .site-header');
  assert.equal(checked.length, 2 * (DESIGN_IDS.length - 1) + 2);
});

test("no skin changes what the colours for known, assumed, missing and error mean", () => {
  for (const id of DESIGN_IDS.filter(item => item !== "current")) {
    for (const selector of [`html[data-design="${id}"]`, `html[data-design="${id}"][data-theme="dark"]`]) {
      for (const token of tokens(blockAfter(skins, selector)).keys()) {
        assert.doesNotMatch(token, /reviewed|selection|assumption|gap|warning|error|success|chart/, `${id} redefines ${token}`);
      }
    }
  }
});

test("the owner's palette rule holds: no warm earth tones, teal or dark green", () => {
  for (const [, hex] of [...skins.matchAll(/(#[0-9a-fA-F]{6})\b/g)].map(match => ["", match[1]!] as const)) {
    const [r, g, b] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
    const strong = Math.max(r, g, b) - Math.min(r, g, b) > 40;
    if (strong) assert.ok(b >= g || (r > g && b > g * 0.6), `${hex} is warm, teal or green`);
  }
});

test("a design is only ever one of the listed ones, and nothing is on by default", () => {
  assert.deepEqual(DESIGN_CANDIDATES.map(item => item.id), [...DESIGN_IDS]);
  assert.equal(parseDesign("channel"), "channel");
  for (const value of [null, undefined, "", "Channel", "../x"]) assert.equal(parseDesign(value), null);
  // Without the build flag there is no comparison.
  assert.equal(designCandidatesEnabled, false);
  assert.match(pageTitleForPath("/designs"), /^Design comparison/);
});

test("the build leaves the candidates out of production, and tests the flag where the chunks are named", () => {
  const app = read("../src/App.tsx"), config = read("../vite.config.ts");
  for (const chunk of ["DesignLayer", "DesignHome", "DesignsPage"]) {
    assert.match(app, new RegExp(`const ${chunk} = __DO_DESIGN_CANDIDATES__ \\? lazy\\(\\(\\) => import\\("\\./design/${chunk}"\\)\\) : null;`));
  }
  assert.match(config, /VITE_DESIGN_CANDIDATES !== "off" && process\.env\.VERCEL_ENV !== "production"/);
});

test("homepages quote figures through the release gate, never as typed numbers", () => {
  for (const name of ["AtlasHome", "ConfluenceHome", "MarkedPage", "PageHome", "PlatformStory", "StrandsFigure", "MidnightHome", "ClarityHome", "ChannelHome", "SentenceHome", "shared"]) {
    const source = read(`../src/design/homes/${name}.tsx`);
    assert.doesNotMatch(source, /\$\s?\d{2,}[,.]\d|\d+(?:\.\d+)?\s?(?:million|billion)\b|>\s*\d[\d,.]*%/, `${name} has a typed figure`);
  }
  assert.match(read("../src/design/homes/shared.tsx"), /canExportEstimate/);
});

const bundle = loadReviewedMepsArtifact();
const localContext = JSON.parse(read("../../../artifacts/reviewed/local-context-wv-hrsa-acs-candidate-20260924T052332Z/local-context.json"));
const everything = looseRecords({ bundle, localContext, scenario: createPlanningScenarioDefaults(), routeTo: "/pilot" });

test("the homepages draw one line for each record, and none that is not there", () => {
  const count = (kind: string) => everything.filter(record => record.kind === kind).length;
  assert.deepEqual(RECORD_KINDS.map(count), [21, 34, 8, 4]);
  assert.equal(new Set(everything.map(record => record.id)).size, everything.length);
  const withheld = structuredClone(bundle);
  (withheld.burden_domains[0]!.measures[0] as { release_status: string }).release_status = "suppressed";
  assert.equal(looseRecords({ bundle: withheld, localContext: null, scenario: null, routeTo: "/pilot" }).length, 20 + 4, "a withheld estimate loses its line");
  for (const draw of [confluence, voyage]) for (const narrow of [false, true]) {
    const { strands, width, height } = draw(everything, narrow);
    assert.deepEqual(strands.map(strand => strand.record.id).sort(), everything.map(record => record.id).sort());
    for (const { points } of strands) for (const point of points.slice(1)) assert.ok(point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height);
  }
});

test("lines may cross on the way, but kinds stay apart where they arrive", () => {
  for (const narrow of [false, true]) {
    for (const { strands, down } of [confluence(everything, narrow), voyage(everything, narrow)]) {
      const ends = RECORD_KINDS.map(kind => strands.filter(strand => strand.record.kind === kind).map(strand => { const end = strand.points.at(-1)!; return down ? end.x : end.y; }));
      const sorted = ends.map(all => ({ from: Math.min(...all), to: Math.max(...all) })).sort((a, b) => a.from - b.from);
      for (let at = 1; at < sorted.length; at++) assert.ok(sorted[at]!.from - sorted[at - 1]!.to >= 3, "two kinds meet where they arrive");
      assert.equal(new Set(strands.map(strand => strandPath(strand.points, down))).size, strands.length, "no two records share a line");
    }
  }
  // On the night route each kind joins at its own stage, so the route only ever grows.
  const wide = voyage(everything, false), joins = [...voyageLanes(wide, "join").values()].map(point => point.x);
  assert.deepEqual(joins, [...joins].sort((a, b) => a - b));
});

test("pointing at a line finds its record", () => {
  const composition = confluence(everything, false);
  for (const { record, points } of composition.strands) assert.equal(nearestStrand(composition, points[0]!, 12)?.id, record.id);
  assert.equal(nearestStrand(composition, { x: 620, y: -200 }, 12), null);
});

test("the picture opens on paperwork time, as a mean, with its median and interval beside it", () => {
  const record = openingRecord(everything)!;
  assert.equal(record.id, PRIMARY_TIME_ID);
  assert.match(record.text, /mean per person a year/);
  assert.match(record.note, /^95% CI 12\.8–36\.2/);
  assert.match(record.text, /Half reported 3 hours or less\.$/, "the median is said with the figure, not under it");
  assert.equal(everything[0], record, "and reading on from it starts at the beginning");
  for (const item of everything.filter(entry => entry.kind === "national")) assert.match(item.note, /^95% CI /, item.id);
  for (const item of everything.filter(entry => entry.kind === "assumed")) assert.match(item.note, /assumption.*Nothing in the evidence sets it/);
});

test("a gap is a record we have not reviewed, never a claim that nobody knows", () => {
  const sources = ["AtlasHome", "ConfluenceHome", "MarkedPage", "PageHome", "PlatformStory", "StrandsFigure", "shared"].map(name => read(`../src/design/homes/${name}.tsx`)).join("\n") + read("../src/design/records.ts") + read("../src/design/candidates.ts");
  assert.doesNotMatch(sources, /nobody (?:knows|has measured|can)|no one knows|never been measured/i);
  assert.ok(gaps("/pilot").every(gap => /reviewed|released|running a pilot/.test(gap.text)));
});

test("the new homepages promise no cost, no proof and no strength they cannot show", () => {
  const ours = ["ConfluenceHome", "MarkedPage", "PageHome", "PlatformStory"].map(name => read(`../src/design/homes/${name}.tsx`)).join("\n");
  // The November headline stays in the restorations, which keep their own words. The new pages do not repeat it.
  assert.doesNotMatch(ours, /really cost us|you can defend|can rest on|proves|guarantee/i);
  assert.match(read("../src/design/homes/StrandsFigure.tsx"), /A thicker band means more records, not stronger evidence\./);
  assert.match(read("../src/design/homes/MarkedPage.tsx"), /An estimated <Mark/);
  assert.match(read("../src/design/homes/ChannelHome.tsx"), /that says nothing about whether it helps people/);
});

test("only a candidate opens Strategy Lab on the route, and the released controls stay beside it", () => {
  // Without the build flags, and for the released design, nothing moves.
  for (const design of [null, "current", "confluence"] as const) assert.equal(strategyLabHome(design), "/pilot");
  assert.match(read("../src/design/designStore.ts"), /design !== null && design !== "current" && labConceptsEnabled \? LAB_ROUTE\.to : "\/pilot"/);
  const released = stageViewsForPath("/pilot")!.views, route = routeFirstViews("/pilot", stageViewsForPath("/pilot"))!.views;
  assert.equal(routeFirstViews("/burden", stageViewsForPath("/burden")), stageViewsForPath("/burden"), "no other stage changes");
  assert.ok(released.every(view => view.kind === "section"));
  assert.deepEqual(route.slice(0, 2).map(view => view.label), ["Route to a decision", "Scenario controls"]);
  assert.deepEqual(route.slice(2), released, "every released section is still listed");
});

test("the restored first screens keep the released page below them", () => {
  const overview = read("../src/pages/OverviewPage.tsx"), atlas = read("../src/design/homes/AtlasHome.tsx");
  assert.match(overview, /\{firstScreen \?\? <section className="atlas-hero-band"/);
  assert.match(atlas, /<OverviewPage advisorAvailable=\{advisorAvailable\} firstScreen=/);
  // The November curves, point for point, with the assumption drawn as one.
  for (const curve of ["M 28 54 C 210 20, 390 132, 570 84 S 756 58, 842 74", "M 28 100 C 228 134, 384 54, 574 96 S 756 102, 842 95", "M 28 142 C 204 166, 400 76, 580 124 S 760 132, 842 116"]) assert.ok(atlas.includes(curve));
  assert.match(atlas, /842 116" className="nov-ribbon is-assumption" strokeWidth="3\.3" strokeDasharray/);
});
