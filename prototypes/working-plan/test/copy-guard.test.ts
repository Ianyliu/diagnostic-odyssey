import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

/**
 * Copy guard, modelled on apps/web/test/headline-findings.test.ts and platform-design-language.test.ts:
 * claim words may appear only inside an explicit negation ("not savings", "no … ROI claim"), and some
 * phrasings are banned outright (capacity language that implies people are waiting for care).
 */
const src = fileURLToPath(new URL("../src", import.meta.url));
const files = (dir: string): string[] => readdirSync(dir).flatMap(name => {
  const full = path.join(dir, name);
  return statSync(full).isDirectory() ? files(full) : /\.(ts|tsx)$/.test(name) ? [full] : [];
});

/** User-visible text: string/template literals and JSX text runs. */
function segments(source: string): string[] {
  const out: string[] = [];
  for (const match of source.matchAll(/"((?:[^"\\\n]|\\.){8,})"|`((?:[^`\\]|\\.){8,})`/g)) out.push(match[1] ?? match[2] ?? "");
  for (const match of source.matchAll(/>([^<>{}]{8,})</g)) out.push(match[1] ?? "");
  return out.map(text => text.replace(/\s+/g, " ").trim()).filter(Boolean);
}

const CLAIM = /\b(savings|ROI|return on investment|attributable|caused by|predicts?|predicted|reduces? costs|cures?|cost-effective)\b/i;
const NEGATED = /\b(not|no|never|cannot|without|nor|isn't|doesn't|don't|nothing)\b(?:\W+[\w'-]+){0,7}?\W+(savings|ROI|return on investment|return|attributable|caused by|predicts?|predicted|reduces? costs|cures?|cost-effective)\b/i;
/** Questions posed as blanks are not claims: they are the unknowns the product refuses to answer. */
const QUESTIONS = new Set(["How much of this spending is caused by Long COVID?"]);
/** Names of methods the product says it lacks, not claims. */
const METHOD_NAMES = /\battributable-cost design\b/i;
const BANNED = /\b(left waiting|waiting list|waitlist|no one waits|people waiting|waiting for (?:care|diagnosis))\b/i;

test("claim words appear only in negation or as an explicit unknown", () => {
  const offenders: string[] = [];
  for (const file of files(src)) {
    for (const text of segments(readFileSync(file, "utf8"))) {
      if (!/\s/.test(text) || !CLAIM.test(text) || QUESTIONS.has(text)) continue;
      // Every occurrence must be negated.
      const sentences = text.split(/(?<=[.;:!?])\s+/);
      for (const sentence of sentences) {
        if (CLAIM.test(sentence.replace(METHOD_NAMES, "")) && !NEGATED.test(sentence) && !QUESTIONS.has(sentence)) offenders.push(`${path.relative(src, file)}: ${sentence}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});

test("capacity language never implies that people are waiting for care", () => {
  const offenders = files(src).flatMap(file => segments(readFileSync(file, "utf8")).filter(text => BANNED.test(text)).map(text => `${path.relative(src, file)}: ${text}`));
  assert.deepEqual(offenders, []);
});

test("screening measures are always called screens, not diagnoses", () => {
  const evidence = readFileSync(path.join(src, "model/evidence.ts"), "utf8");
  assert.match(evidence, /A screen, not a diagnosis\./);
  assert.doesNotMatch(evidence, /diagnosed with depression|depression prevalence|mental illness prevalence/i);
});

test("no planning arithmetic is re-implemented in the presentation layer", () => {
  const REIMPLEMENTATION = [
    /eligible_population\s*\*/,
    /\*\s*[\w.]*\breach\b(?!\w)/,
    /\breach\s*\*\s*[\w.]*eligible/,
    /Math\.min\([^)]*capacity/,
    /fixed_cost\s*\+/,
    /\+\s*[\w.]*fixed_cost/,
    /per_participant_cost\s*\*/,
    /baseline_(?:window_months|person_months)\s*-/
  ];
  const offenders = files(src).flatMap(file => {
    const source = readFileSync(file, "utf8");
    return REIMPLEMENTATION.filter(pattern => pattern.test(source)).map(pattern => `${path.relative(src, file)} ${pattern}`);
  });
  assert.deepEqual(offenders, []);
});

test("the prototype reaches production code only through the documented barrel", () => {
  const offenders = files(src).filter(file => !file.endsWith(path.join("model", "app.ts")))
    .filter(file => /from\s+["'][^"']*apps\/web\/src/.test(readFileSync(file, "utf8")))
    .map(file => path.relative(src, file));
  assert.deepEqual(offenders, []);
  for (const file of files(src)) assert.doesNotMatch(readFileSync(file, "utf8"), /artifacts\/reviewed\//, `${file} must not import reviewed artifacts directly`);
});
