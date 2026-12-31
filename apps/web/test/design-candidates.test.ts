import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DESIGN_CANDIDATES } from "../src/design/candidates.ts";
import { DESIGN_IDS, designCandidatesEnabled, evidenceStartsOpen, parseDesign } from "../src/design/designStore.ts";
import { pageTitleForPath } from "../src/data/workspaceNavigation.ts";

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
  check("dark header", light, 'html:is([data-design="channel"], [data-design="night"]) .site-header');
  assert.equal(checked.length, 12);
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
  // Without the build flag there is no comparison, and evidence lists start as released.
  assert.equal(designCandidatesEnabled, false);
  assert.equal(evidenceStartsOpen(), false);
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
  for (const name of ["MidnightHome", "ClarityHome", "ChannelHome", "SentenceHome", "shared"]) {
    const source = read(`../src/design/homes/${name}.tsx`);
    assert.doesNotMatch(source, /\$\s?\d{2,}[,.]\d|\d+(?:\.\d+)?\s?(?:million|billion)\b|>\s*\d[\d,.]*%/, `${name} has a typed figure`);
  }
  assert.match(read("../src/design/homes/shared.tsx"), /canExportEstimate/);
});
