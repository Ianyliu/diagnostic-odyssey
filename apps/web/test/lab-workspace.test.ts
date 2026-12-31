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
import { answerCalendar, answerChallenge, answerCommitment, answerFirstQuestion, answerLearning, answerLimits, answerSentence, outOfHundred, rangeProblem } from "../src/lab/answers.ts";
import { agreementFrom, newGame, playRound, rangesBefore, replyText, roundText } from "../src/lab/challengeGame.ts";
import { COMMITMENT_STATEMENT, buildCommitment, commitmentJson, commitmentMarkdown } from "../src/lab/commitmentDocument.ts";
import { knownFacts } from "../src/lab/evidence.ts";
import { initialLabState, inputSignature, labInputs, labStore, scenarioFromLab, scenarioKey, type LabState } from "../src/lab/labStore.ts";
import { findAttack, repliesTo, type ReplyKind } from "../src/lab/model/challenge.ts";

const NOW = "2026-12-30T12:00:00Z";
const scenario = createPlanningScenarioDefaults();
const bundle = loadReviewedMepsArtifact();
const local = loadReviewedWvLocalContextArtifact();
const source = fileURLToPath(new URL("../src/", import.meta.url));
const read = (path: string) => readFileSync(source + path, "utf8");
const labFiles = readdirSync(`${source}lab`, { recursive: true, encoding: "utf8" }).filter(file => /\.tsx?$/.test(file)).map(file => `lab/${file}`);
const PRESETS = [scenario, ...PILOT_STRATEGY_PRESETS.map(preset => ({ ...scenario, ...preset.values, scenario_id: preset.id }))];

const edited = (state: LabState, patch: { places?: number; uptake?: number; fixedCost?: number }): LabState => {
  const { plan, world } = labInputs(state, scenario);
  const { places, fixedCost, costPerPerson, months, grows } = plan;
  return {
    ...state,
    edit: {
      plan: { places: patch.places ?? places, fixedCost: patch.fixedCost ?? fixedCost, costPerPerson, months, grows },
      world: { ...world, uptake: patch.uptake ?? world.uptake }, base: scenarioKey(scenario)
    }
  };
};

test("the lab follows the applied scenario until it is edited, and hands back only the fields it edits", () => {
  const state = initialLabState();
  for (const applied of PRESETS) {
    const inputs = labInputs(state, applied);
    assert.deepEqual([inputs.differs, inputs.moved, inputs.problem], [false, false, null]);
    assert.deepEqual(scenarioFromLab(applied, inputs), applied, "nothing edited, nothing changed");
    assert.deepEqual(calculateScenario(scenarioFromLab(applied, inputs)), calculateScenario(applied));
  }
  const changed = labInputs(edited(state, { places: 3400, uptake: 0.2 }), scenario);
  assert.equal(changed.differs, true);
  assert.deepEqual(scenarioFromLab(scenario, changed), { ...scenario, capacity: 3400, reach: 0.2 });
  // Best guesses for staffing and cost fold into the two numbers Strategy Lab has for them.
  const world = { ...changed.world, delivery: 0.85, unitCost: 1.1 };
  assert.deepEqual(scenarioFromLab(scenario, { plan: changed.plan, world }), { ...scenario, capacity: 2890, reach: 0.2, per_participant_cost: 330 });
});

test("an edited plan stays whole when Strategy Lab changes underneath it, and says so", () => {
  const state = edited(initialLabState(), { uptake: 0.2 });
  const other = { ...scenario, ...PILOT_STRATEGY_PRESETS[0]!.values };
  const inputs = labInputs(state, other);
  assert.equal(inputs.moved, true);
  assert.deepEqual([inputs.plan.places, inputs.world.eligible, inputs.world.uptake], [3000, 12_000, 0.2], "no mixture of two scenarios");
});

test("examples are called examples until the analyst changes or confirms them", () => {
  const state = initialLabState();
  assert.deepEqual(labInputs(state, scenario).examples, { promise: true, ranges: ["uptake", "eligible", "delivery", "unitCost"] });
  const partly = labInputs({ ...state, ranges: { uptake: { low: 0.1, high: 0.4 } }, promise: { ...state.promise, minPeople: 600 } }, scenario);
  assert.deepEqual(partly.examples, { promise: false, ranges: ["eligible", "delivery", "unitCost"] });
  assert.deepEqual(labInputs({ ...state, confirmed: true }, scenario).examples, { promise: false, ranges: [] });
  const paper = buildCommitment(labInputs(state, scenario), state, []);
  assert.ok(paper.unknown.every(line => /example range, not yet ours/.test(line)));
  assert.match(commitmentMarkdown(paper, NOW), /We promise to \(example values, not yet ours\)/);
});

test("nothing is compared until the analyst says how to choose, and a range always contains the best guess", () => {
  const state = initialLabState();
  assert.deepEqual(labInputs(state, scenario).options.map(option => option.id), ["yours"]);
  const comparing = { ...state, rule: "cheapest" as const };
  assert.deepEqual(labInputs(comparing, scenario).options.map(option => option.id), ["yours", "focused-clinic-pilot", "two-focused-clinics"]);
  assert.deepEqual(labInputs(comparing, PRESETS[1]!).options.map(option => option.id), ["yours", "two-focused-clinics", "regional-navigation-program"]);
  const inputs = labInputs({ ...comparing, staffing: "build-up" }, scenario);
  assert.ok(inputs.options.every(option => option.timing === inputs.plan.timing && option.months === inputs.plan.months), "options differ in size and cost only");
  assert.deepEqual(labInputs({ ...state, ranges: { uptake: { low: 0.3, high: 0.4 } } }, scenario).ranges.uptake, { low: 0.25, high: 0.4 });
});

test("every question has a plain answer for every preset and timing, and none claims an outcome", () => {
  for (const applied of PRESETS) for (const staffing of ["even", "build-up", "late-opening"] as const) for (const rule of [null, "cheapest"] as const) {
    const state: LabState = { ...initialLabState(), staffing, rule };
    for (const concept of LAB_CONCEPTS) {
      const answer = answerSentence(concept.id, labInputs(state, applied), state);
      assert.match(answer, /^[A-Z].*[.]$/s, `${concept.id}: ${answer}`);
      assert.doesNotMatch(answer, /undefined|NaN|null|Infinity/, answer);
      assert.doesNotMatch(answer, /\b(?:save[sd]?|savings|ROI|effective|improve[sd]?|likely|probab|chance|will (?:succeed|work))\b/i, answer);
    }
  }
});

test("the calendar, the limits and the commitment tell one story", () => {
  const state: LabState = { ...initialLabState(), staffing: "build-up" };
  const inputs = labInputs(state, scenario);
  const waiting = Math.round(answerCalendar(inputs).result.stillWaiting);
  assert.equal(waiting, 375);
  const paper = buildCommitment(inputs, state, []);
  assert.match(paper.expected, /3,000 people come forward, 2,625 are served and 375 are left without a place/);
  const limit = answerLimits(inputs, "uptake").hold!.high;
  assert.ok(limit < 0.3125, "losing the early places lowers the most the plan can take");
  assert.equal(answerCommitment(inputs, state).lines!.months[11]!.high, Math.floor(scenario.eligible_population * limit + 1e-6));
});

test("a range that misses the working stretch is said never to work", () => {
  const hold = answerLimits(labInputs(initialLabState(), scenario), "uptake").hold;
  assert.equal(rangeProblem(hold, { low: 0.02, high: 0.08 }), "always-broken");
  assert.equal(rangeProblem(hold, { low: 0.5, high: 0.8 }), "always-broken");
  assert.equal(rangeProblem(hold, { low: 0.1, high: 0.35 }), "both");
  assert.equal(rangeProblem(hold, { low: 0.15, high: 0.3 }), "none");
});

test("counts of combinations never round to certainty, and near ties are all named", () => {
  assert.deepEqual([outOfHundred(0, 500), outOfHundred(1, 6561), outOfHundred(6560, 6561), outOfHundred(500, 500), outOfHundred(0, 0)], ["0", "<1", ">99", "100", "0"]);
  const state = initialLabState();
  for (const applied of PRESETS) {
    const { doubt, first, sentence } = answerFirstQuestion(labInputs(state, applied), state);
    if (doubt.wrongNow === 0) { assert.deepEqual(first, []); continue; }
    assert.ok(first.length > 0);
    assert.ok(first.every(key => !doubt.idle.includes(key)), sentence);
  }
});

test("the learning answer describes the plan, names the comparison sites and does not call a miss chance", () => {
  const state: LabState = { ...initialLabState(), learningPeople: 40_000 };
  const inputs = labInputs(state, scenario);
  assert.match(answerLearning(inputs, state).sentence, /^Only a rise of about 13 points or more, and only if 6 similar sites without the program are measured too\.$/);
  assert.equal(buildCommitment(inputs, state, []).teach, answerLearning(inputs, state).sentence, "a size tried on the page stays on the page");
  assert.equal(answerLearning(inputs, state, 40_000).people, 40_000);
});

function play(state: LabState, prefer: readonly ReplyKind[]) {
  const inputs = labInputs(state, scenario);
  let game = newGame(inputs, 1);
  for (let attack = findAttack(game.state); attack && attack.keys.length === 1; attack = findAttack(game.state)) {
    const replies = repliesTo(game.state, attack);
    game = playRound(game, attack, prefer.flatMap(kind => replies.filter(reply => reply.kind === kind))[0] ?? replies.at(-1)!);
    assert.ok(game.rounds.length < 12);
  }
  return { inputs, game, agreed: agreementFrom(game, findAttack(game.state)).agreed };
}

test("keeping a challenge records what is still open, and never claims more than was found out", () => {
  const state = initialLabState();
  const { inputs, game, agreed } = play(state, ["confirm-first", "watch"]);
  assert.ok(game.rounds.length > 1);
  assert.deepEqual(rangesBefore(game), inputs.ranges, "the analyst's own ranges come back");
  assert.ok(agreed.watch.length > 0 && agreed.watch.every(item => item.key === "uptake"), "turnout is watched");
  assert.ok(agreed.conditions.every(item => item.key !== "uptake"), "and never confirmed in advance");
  for (const round of game.rounds) {
    assert.match(roundText(round), /^(?:Too|Over)/);
    assert.match(replyText({ ...round, grows: true }).detail, /^(?:Start only once you know|You can’t confirm this before you start)/);
  }
  const after: LabState = { ...state, agreed, game };
  const paper = buildCommitment(labInputs(after, scenario), after, []);
  assert.equal(answerChallenge(labInputs(after, scenario)).sentence, "One thing going wrong is enough.", "nothing has been found out yet");
  assert.match(paper.strength, /^As things stand, one thing going wrong is enough\. If .*turnout stays inside the limits.*, (?:it takes|nothing else)/);
  assert.ok(paper.conditions.every(line => line.startsWith("Confirm that")), "a condition never reads as a fact");
});

test("accepted risks are never reported as sturdiness", () => {
  const state = initialLabState();
  const { agreed, game } = play(state, []);
  assert.ok(agreed.acceptedRisks.length > 0);
  const after: LabState = { ...state, agreed, game };
  const paper = buildCommitment(labInputs(after, scenario), after, []);
  assert.equal(paper.acceptedRisks.length, agreed.acceptedRisks.length);
  assert.match(paper.strength, /^As things stand, one thing going wrong is enough\. If the accepted risks do not happen, /);
});

test("a decision and a challenge belong to the plan they were made about", () => {
  const state = initialLabState();
  const { agreed, game } = play(state, ["confirm-first", "watch"]);
  const decided: LabState = { ...state, agreed, game, decision: { value: "go", signature: inputSignature(labInputs(state, scenario)) } };
  assert.equal(buildCommitment(labInputs(decided, scenario), decided, []).decision, "Go ahead");
  for (const moved of [edited(decided, { places: 0 }), { ...decided, staffing: "late-opening" as const }, { ...decided, promise: { ...decided.promise, maxBudget: 1 } }]) {
    const paper = buildCommitment(labInputs(moved, scenario), moved, []);
    assert.deepEqual([paper.decision, paper.conditions, paper.watch, paper.acceptedRisks], ["Not decided", [], [], []]);
    assert.match(paper.strength, /Not yet challenged$/);
  }
});

test("the commitment keeps known, assumed and unknown apart, and both downloads say so", () => {
  const state = initialLabState();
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
  const order = ["What we know", "The plan", "We promise to", "We do not know", "Before we start", "While it runs", "How sturdy it is"].map(name => markdown.indexOf(`## ${name}`));
  assert.ok(order.every(index => index > 0));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.match(markdown, /assume people come forward evenly and that staffing and cost go to plan/);
  assert.doesNotMatch(markdown, /undefined|NaN|null|We have confirmed|\.\./);

  const json = JSON.parse(commitmentJson(inputs, state, known, NOW));
  assert.equal(json.kind, "planning_assumptions_not_evidence");
  assert.equal(json.statement, COMMITMENT_STATEMENT);
  assert.deepEqual(json.commitment, paper);
  assert.equal(json.reviewed_evidence_cited[0].id, "meps24-current-long-covid-population");
  assert.deepEqual(json.inputs.still_examples.promise, true);
});

test("an answer keeps its source and stays an assumption", () => {
  const state: LabState = {
    ...initialLabState(), ranges: { eligible: { low: 11_000, high: 13_000 } },
    answers: [{ key: "eligible", basis: "records", on: "2026-12-30", before: { low: 7200, high: 16_800 }, after: { low: 11_000, high: 13_000 }, choiceBefore: "not go ahead", choiceAfter: "go ahead", wrongBefore: 0.5, wrongAfter: 0.3 }]
  };
  const inputs = labInputs(state, scenario);
  const paper = buildCommitment(inputs, state, []);
  assert.match(paper.unknown[1]!, /could be 11,000 to 13,000 \(from a count from our own records, 2026-12-30, not reviewed\)/);
  assert.equal(JSON.parse(commitmentJson(inputs, state, [], NOW)).inputs.answers[0].reviewed, false);
  // Narrowing a range can raise the doubt, by ruling out combinations where the choice was easy. The page says so.
  assert.match(read("lab/pages/FirstQuestionPage.tsx"), /answer\.wrongAfter > answer\.wrongBefore && " The doubt went up because/);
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
  // Tested on the constant itself: through an import, the bundler ships the unreachable chunk.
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
