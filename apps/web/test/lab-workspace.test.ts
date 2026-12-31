import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { calculateScenario } from "@diagnostic-odyssey/scenario-engine";
import { LAB_CONCEPTS, LAB_HOME, isLabPath, labConceptForPath, labConceptsEnabled } from "../src/data/labConcepts.ts";
import { PILOT_STRATEGY_PRESETS, createPlanningScenarioDefaults } from "../src/data/planningScenarioDefaults.ts";
import { loadReviewedMepsArtifact } from "../src/data/reviewedArtifact.ts";
import { loadReviewedWvLocalContextArtifact } from "../src/data/reviewedLocalContext.ts";
import { activeStageView, pageTitleForPath, stageViewsForPath, workspaceStageForPath } from "../src/data/workspaceNavigation.ts";
import { answerChallenge, answerFirstQuestion, answerSentence, outOfHundred } from "../src/lab/answers.ts";
import { agreementFrom, conditionsFrom, newGame, playRound, rangesBefore, replyText, roundText } from "../src/lab/challengeGame.ts";
import { COMMITMENT_STATEMENT, buildCommitment, commitmentJson, commitmentMarkdown } from "../src/lab/commitmentDocument.ts";
import { knownFacts } from "../src/lab/evidence.ts";
import { initialLabState, inputSignature, labInputs, labStore, scenarioFromLab, type LabState } from "../src/lab/labStore.ts";
import { findAttack, repliesTo } from "../src/lab/model/challenge.ts";

const NOW = "2026-12-30T12:00:00Z";
const scenario = createPlanningScenarioDefaults();
const bundle = loadReviewedMepsArtifact();
const local = loadReviewedWvLocalContextArtifact();
const source = fileURLToPath(new URL("../src/", import.meta.url));
const read = (path: string) => readFileSync(source + path, "utf8");
const labFiles = readdirSync(`${source}lab`, { recursive: true, encoding: "utf8" }).filter(file => /\.tsx?$/.test(file)).map(file => `lab/${file}`);

const PRESETS = [scenario, ...PILOT_STRATEGY_PRESETS.map(preset => ({ ...scenario, ...preset.values, scenario_id: preset.id }))];

test("the lab follows the applied scenario until it is edited, and hands back only the fields it edits", () => {
  const state = initialLabState();
  for (const applied of PRESETS) {
    const inputs = labInputs(state, applied);
    assert.equal(inputs.differs, false);
    assert.equal(inputs.problem, null);
    assert.deepEqual(scenarioFromLab(applied, inputs), applied, "nothing edited, nothing changed");
    assert.deepEqual(calculateScenario(scenarioFromLab(applied, inputs)), calculateScenario(applied));
  }
  const edited = labInputs({ ...state, plan: { ...labInputs(state, scenario).plan, places: 3400 }, world: { eligible: 10_000, uptake: 0.2 } }, scenario);
  assert.equal(edited.differs, true);
  assert.deepEqual(scenarioFromLab(scenario, edited), { ...scenario, capacity: 3400, eligible_population: 10_000, reach: 0.2 });
});

test("a plan identical to an alternative is not listed twice, and a range always contains the best guess", () => {
  const state = initialLabState();
  assert.deepEqual(labInputs(state, scenario).options.map(option => option.id), ["yours", "focused-clinic-pilot", "two-focused-clinics"]);
  assert.deepEqual(labInputs(state, PRESETS[1]!).options.map(option => option.id), ["yours", "two-focused-clinics", "regional-navigation-program"]);
  const inputs = labInputs({ ...state, ranges: { uptake: { low: 0.3, high: 0.4 } } }, scenario);
  assert.deepEqual(inputs.ranges.uptake, { low: 0.25, high: 0.4 });
});

test("every question has a plain answer for every preset, and none claims an outcome", () => {
  for (const applied of PRESETS) for (const concept of LAB_CONCEPTS) {
    const state = initialLabState();
    const answer = answerSentence(concept.id, labInputs(state, applied), state);
    assert.match(answer, /^[A-Z].*[.]$/s, `${concept.id}: ${answer}`);
    assert.doesNotMatch(answer, /undefined|NaN|null|Infinity|fewer than \d+ .* or more than undefined/, answer);
    assert.doesNotMatch(answer, /\b(?:save[sd]?|savings|ROI|effective|improve[sd]?|likely|probab|chance of success|will (?:succeed|work))\b/i, answer);
  }
});

test("counts of combinations never round to certainty", () => {
  assert.deepEqual([outOfHundred(0, 500), outOfHundred(1, 6561), outOfHundred(6560, 6561), outOfHundred(500, 500), outOfHundred(0, 0)], ["0", "<1", ">99", "100", "0"]);
});

test("two questions that settle about as much are both named", () => {
  const state = initialLabState();
  for (const applied of PRESETS) {
    const { order, rivals, sentence } = answerFirstQuestion(labInputs(state, applied), state);
    for (const key of rivals) assert.ok(order.alone[key] - order.steps[0]!.wrong <= order.tested * 0.03);
    if (rivals.length > 0) assert.match(sentence, / or .*Each settles about as much/);
  }
});

function playToTheEnd(state: LabState) {
  const inputs = labInputs(state, scenario);
  let game = newGame(inputs, 1);
  for (let attack = findAttack(game.state); attack && attack.keys.length === 1; attack = findAttack(game.state)) {
    const replies = repliesTo(game.state, attack);
    game = playRound(game, attack, replies.find(reply => reply.kind === "confirm-first") ?? replies.at(-1)!);
    assert.ok(game.rounds.length < 12);
  }
  return { inputs, game };
}

test("keeping a challenge records conditions without pretending they are already known", () => {
  const state = initialLabState();
  const { inputs, game } = playToTheEnd(state);
  assert.ok(game.rounds.length > 0);
  assert.deepEqual(rangesBefore(game), inputs.ranges, "the analyst's own ranges come back");
  const { agreed, game: kept } = agreementFrom(game, findAttack(game.state));
  assert.equal(kept.signature, agreed.signature);
  assert.deepEqual(agreed.conditions, conditionsFrom(game.rounds));
  assert.equal(agreed.takes, 2);
  for (const round of game.rounds) {
    assert.match(roundText(round), /^(?:Too|Over)/);
    assert.match(replyText(round).detail, /^Go ahead only once you know/);
  }
  const after: LabState = { ...state, plan: game.state.plan, promise: game.state.promise, agreed, game: kept };
  const afterInputs = labInputs(after, scenario);
  assert.equal(inputSignature(afterInputs), agreed.signature);
  assert.deepEqual(answerChallenge(afterInputs).sentence, "One thing going wrong is enough.", "nothing has been found out yet");
  const paper = buildCommitment(afterInputs, after, []);
  assert.equal(paper.conditions.length, agreed.conditions.length);
  assert.match(paper.strength, /two things at once.*once the conditions are met/);

  // Change the plan and what was agreed for the old one disappears from the commitment.
  const moved = { ...after, plan: { ...game.state.plan, places: 100 } };
  const stale = buildCommitment(labInputs(moved, scenario), moved, []);
  assert.deepEqual([stale.conditions, stale.acceptedRisks, stale.strength], [[], [], "Not tested against this plan"]);
});

test("the commitment keeps known, assumed and unknown apart, and both downloads say so", () => {
  const state: LabState = { ...initialLabState(), decision: "go-if" };
  const inputs = labInputs(state, scenario);
  const indicator = local.indicators[0]!;
  const known = knownFacts(bundle, indicator);
  assert.equal(known.length, 2);
  assert.match(known[0]!.text, /U\.S\. adults.*95% CI/);
  assert.match(known[0]!.caution, /not the number eligible here/);
  assert.ok(known[1]!.text.includes(indicator.label) && known[1]!.caution === indicator.allowed_interpretation);
  assert.deepEqual(knownFacts(null, null), []);

  const paper = buildCommitment(inputs, state, known);
  const markdown = commitmentMarkdown(paper, NOW);
  assert.ok(markdown.includes(COMMITMENT_STATEMENT));
  assert.match(COMMITMENT_STATEMENT, /None of it is a forecast, an effect or a saving, and it is not part of the Planning Brief/);
  const order = ["What we know", "The plan", "We promise to", "We do not know", "We start only if", "Check-ins"].map(name => markdown.indexOf(`## ${name}`));
  assert.ok(order.every(index => index > 0));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.doesNotMatch(markdown, /undefined|NaN|null/);

  const json = JSON.parse(commitmentJson(inputs, state, known, NOW));
  assert.equal(json.kind, "planning_assumptions_not_evidence");
  assert.equal(json.statement, COMMITMENT_STATEMENT);
  assert.deepEqual(json.commitment, paper);
  assert.equal(json.reviewed_evidence_cited[0].id, "meps24-current-long-covid-population");
});

test("an unreleased estimate is never quoted as known", () => {
  const altered = structuredClone(bundle) as { burden_domains: { measures: { estimate_id: string; release_status: string }[] }[] };
  for (const domain of altered.burden_domains) for (const measure of domain.measures) {
    if (measure.estimate_id === "meps24-current-long-covid-population") measure.release_status = "preliminary";
  }
  assert.deepEqual(knownFacts(altered as unknown as typeof bundle, null), []);
});

test("the store holds state for the tab only and can be reset", () => {
  let calls = 0;
  const stop = labStore.subscribe(() => { calls += 1; });
  labStore.set({ rule: "most-people" });
  assert.equal(labStore.get().rule, "most-people");
  labStore.reset();
  assert.deepEqual(labStore.get(), initialLabState());
  stop();
  labStore.reset();
  assert.equal(calls, 2);
});

test("the concepts sit with Strategy Lab in the bar, each with a title, and leave its own sections alone", () => {
  const views = stageViewsForPath(LAB_HOME)!;
  assert.deepEqual(views.views.map(view => view.to), ["/pilot", LAB_HOME, ...LAB_CONCEPTS.map(concept => concept.to)]);
  assert.ok(views.views.every(view => view.kind === "place"));
  for (const path of [LAB_HOME, ...LAB_CONCEPTS.map(concept => concept.to)]) {
    assert.equal(workspaceStageForPath(path), "/pilot");
    assert.equal(stageViewsForPath(path), views);
    assert.equal(activeStageView(path, views), path);
    assert.match(pageTitleForPath(path), /Strategy Lab concept \| Diagnostic Odyssey$/);
  }
  assert.equal(labConceptForPath("/lab/unknown"), null);
  assert.equal(isLabPath("/laboratory"), false);
  assert.equal(stageViewsForPath("/pilot")!.label, "Strategy Lab sections");
});

test("the concepts are off unless the build turns them on, and never on by default in production", () => {
  assert.equal(labConceptsEnabled, false, "no build flag, no concepts");
  const config = readFileSync(fileURLToPath(new URL("../vite.config.ts", import.meta.url)), "utf8");
  assert.match(config, /__DO_STRATEGY_LAB_CONCEPTS__: JSON\.stringify\(\s*process\.env\.VITE_STRATEGY_LAB_CONCEPTS === "on" \|\|\s*\(process\.env\.VITE_STRATEGY_LAB_CONCEPTS !== "off" && process\.env\.VERCEL_ENV !== "production"\)/);
  assert.match(read("App.tsx"), /const LabRoute = __DO_STRATEGY_LAB_CONCEPTS__ \? lazy\(\(\) => import\("\.\/lab\/LabRoute"\)\) : null;/);
  assert.match(read("pages/PilotPage.tsx"), /\{labConceptsEnabled && <Link/);
});

test("guardrail: only the route imports the lab, and nothing in it stores, sends or infers", () => {
  const outside = readdirSync(source, { recursive: true, encoding: "utf8" })
    .filter(file => /\.tsx?$/.test(file) && !file.startsWith("lab/"))
    .filter(file => /(?:from|import\()\s*"[^"]*\/lab\//.test(read(file)));
  assert.deepEqual(outside, ["App.tsx"], "the Brief, its exports and the AI handoff cannot read the lab");
  for (const file of labFiles) {
    const text = read(file);
    assert.doesNotMatch(text, /localStorage|sessionStorage|indexedDB|fetch\(|sendBeacon|XMLHttpRequest|WebSocket|aiHandoff|planning-guidance|\/api\//, file);
    assert.doesNotMatch(text, /style=\{\{|dangerouslySetInnerHTML/, file);
    assert.doesNotMatch(text, /artifacts\/candidates|countyCandidate/, file);
  }
  // Models see plans and assumptions only. Reviewed evidence is quoted in one place and never calculated with.
  for (const file of labFiles.filter(name => name.startsWith("lab/model/"))) {
    assert.doesNotMatch(read(file), /reviewedArtifact|headlineFindings|burden_domains|LocalContextRecord/, file);
  }
  assert.deepEqual(labFiles.filter(file => /headlineFindings/.test(read(file))), ["lab/evidence.ts"]);
});
