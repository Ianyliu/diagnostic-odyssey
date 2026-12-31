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
import { answerCalendar, answerChallenge, answerCommitment, answerFirstQuestion, answerLearning, answerLimits, answerSentence, outOfHundred, rangeProblem, spreadSentence } from "../src/lab/answers.ts";
import { agreementFrom, limitsMoved, newGame, playRound, rangesBefore, replyText, roundText, roundsKey } from "../src/lab/challengeGame.ts";
import { COMMITMENT_STATEMENT, buildCommitment, commitmentJson, commitmentMarkdown } from "../src/lab/commitmentDocument.ts";
import { knownFacts } from "../src/lab/evidence.ts";
import { adoptPlan, chooseArrivals, chooseOpening, choosePlaces, editPlan, followScenario, placesFor, recordAnswer, setCoreShare, setMonthlyPlaces, setRange, type Editable } from "../src/lab/labEdits.ts";
import { initialLabState, inputSignature, labInputs, labStore, scenarioFromLab, scenarioKey, type LabState } from "../src/lab/labStore.ts";
import { clearTheLine } from "../src/lab/model/calendar.ts";
import { withPlaces } from "../src/lab/model/plan.ts";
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
  const { places, fixedCost, costPerPerson, months, core, rate } = plan;
  return {
    ...state,
    edit: {
      plan: { places: patch.places ?? places, fixedCost: patch.fixedCost ?? fixedCost, costPerPerson, months, core, rate },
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
  assert.deepEqual(labInputs(state, scenario).examples, { promise: ["minPeople", "maxLeft", "maxCostPerPerson", "maxBudget"], ranges: ["uptake", "eligible", "delivery", "unitCost"], running: true, timing: ["opening", "arrivals"], learning: ["baseline", "sitesPerGroup", "followUp", "similarity"] });
  const partly = labInputs({ ...state, ranges: { uptake: { low: 0.1, high: 0.4 } }, promise: { ...state.promise, minPeople: 600 } }, scenario);
  assert.deepEqual(partly.examples, { promise: ["maxLeft", "maxCostPerPerson", "maxBudget"], ranges: ["eligible", "delivery", "unitCost"], running: true, timing: ["opening", "arrivals"], learning: ["baseline", "sitesPerGroup", "followUp", "similarity"] }, "changing one limit leaves the other three examples");
  // Each example is kept on its own; there is no way to adopt them all at once.
  assert.deepEqual(labInputs({ ...state, kept: ["promise", "eligible"] }, scenario).examples, { promise: [], ranges: ["uptake", "delivery", "unitCost"], running: true, timing: ["opening", "arrivals"], learning: ["baseline", "sitesPerGroup", "followUp", "similarity"] });
  assert.deepEqual(labInputs({ ...state, learning: { ...state.learning, sitesPerGroup: 9 } }, scenario).examples.learning, ["baseline", "followUp", "similarity"]);
  const paper = buildCommitment(labInputs(state, scenario), state, []);
  assert.ok(paper.unknown.every(line => /example range, not yet ours/.test(line)));
  assert.match(commitmentMarkdown(paper, NOW), /all open from day one \(example\)\. Of the running cost, 50% is the same at any size \(example\)[\s\S]*Serve at least 500 people \(example\)[\s\S]*come forward evenly \(example\)[\s\S]*What the pilot could show \(rests on example numbers\)/);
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

test("turnout is only ever narrowed down, and the spread is a count beside the best guess", () => {
  const state = initialLabState();
  for (const applied of PRESETS) {
    const inputs = labInputs(state, applied);
    const { sentence, doubt } = answerFirstQuestion(inputs, state);
    assert.doesNotMatch(sentence, /find out how many will come forward/i);
    assert.match(spreadSentence(inputs, doubt), /^Your best guess (?:keeps|breaks) the promise, (?:and|but) it is broken in \S+ of every 100 combinations inside your ranges\. That is a count, not a chance\.$/);
  }
});

test("the learning answer describes the plan, names the comparison sites and does not call a miss chance", () => {
  const state: LabState = { ...initialLabState(), learningPeople: 40_000 };
  const inputs = labInputs(state, scenario);
  assert.match(answerLearning(inputs, state).sentence, /^A true rise of about 13 points would be found four times in five, if 6 similar sites without the program are measured too\. Smaller ones would be missed more often\.$/);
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
  return { inputs, game, agreed: agreementFrom(game).agreed };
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
    assert.match(replyText(round).detail, /^(?:Start only once you know|You can’t confirm this before you start)/);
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
  assert.match(markdown, /assume people come forward evenly \(example\), and that eligibility, staffing and cost turn out at our best guesses\. .*Early counts also vary by chance/);
  assert.match(paper.plan, /all open from day one/);
  assert.doesNotMatch(markdown, /undefined|NaN|null|We have confirmed|\.\./);

  const json = JSON.parse(commitmentJson(inputs, state, known, NOW));
  assert.equal(json.kind, "planning_assumptions_not_evidence");
  assert.equal(json.statement, COMMITMENT_STATEMENT);
  assert.deepEqual(json.commitment, paper);
  assert.equal(json.reviewed_evidence_cited[0].id, "meps24-current-long-covid-population");
  assert.equal(json.inputs.still_examples.promise.length, 4);
});

test("an answer keeps its source and stays an assumption", () => {
  const state: LabState = {
    ...initialLabState(), ranges: { eligible: { low: 11_000, high: 13_000 } },
    answers: [{ key: "eligible", basis: "records", on: "2026-12-30", before: { low: 7200, high: 16_800 }, after: { low: 11_000, high: 13_000 }, unit: 300, breaksBefore: true, breaksAfter: false, wrongBefore: 0.5, wrongAfter: 0.3 }]
  };
  const inputs = labInputs(state, scenario);
  const paper = buildCommitment(inputs, state, []);
  assert.match(paper.unknown[1]!, /could be 11,000 to 13,000 \(from a count from our own records, 2026-12-30, not reviewed\)/);
  assert.equal(JSON.parse(commitmentJson(inputs, state, [], NOW)).inputs.answers[0].reviewed, false);
});

/** The lab as a page sees it, with the live store. */
const live = (applied = scenario): Editable => ({ ...labInputs(labStore.get(), applied), state: labStore.get(), scenario: applied });

test("typing a number of places, zero included, never corrupts the running cost", () => {
  labStore.reset();
  for (const places of [0, 3, 30, 300, 3000]) choosePlaces(live(), places);
  assert.deepEqual([live().plan.places, live().plan.fixedCost, live().differs], [3000, 300_000, false]);
  editPlan(live(), { plan: { fixedCost: 240_000 } });
  choosePlaces(live(), 6000);
  assert.equal(live().plan.fixedCost, 360_000, "a running cost typed by hand keeps its split");
  setCoreShare(live(), 1);
  choosePlaces(live(), 100);
  assert.equal(live().plan.fixedCost, 360_000);
  assert.equal(live().examples.running, false, "saying how it splits makes it the analyst's own");
  labStore.reset();
});

test("opening more places in any month makes a bigger program, at its cost", () => {
  labStore.reset();
  labStore.set({ staffing: "build-up" });
  const { arrivals, places } = answerCalendar(live());
  const cleared = clearTheLine(arrivals, places, 2)!;
  const size = placesFor(live(), cleared);
  assert.equal(size, 3420);
  setMonthlyPlaces(live(), cleared);
  const after = live();
  assert.deepEqual([after.plan.places, after.plan.fixedCost, after.byHand], [3420, 321_000, true]);
  assert.equal(answerCalendar(after).result.stillWaiting, 0);
  answerCalendar(after).places.forEach((value, index) => assert.ok(Math.abs(value - cleared[index]!) < 1e-6));
  // Opening fewer than planned in a month loses those places and saves nothing.
  setMonthlyPlaces(after, cleared.map((value, index) => (index === 5 ? 0 : value)));
  assert.equal(live().plan.places, 3420);
  // A drawing made for another length is not used, and nothing says that it is.
  editPlan(live(), { plan: { months: 18 } });
  assert.equal(live().byHand, false);
  assert.doesNotMatch(buildCommitment(live(), live().state, []).plan, /by hand/);
  labStore.reset();
});

test("drawing a month up and back down leaves the plan as it was", () => {
  labStore.reset();
  const months = () => answerCalendar(live()).places.map(value => value);
  const draw = (month: number, value: number) => setMonthlyPlaces(live(), months().map((current, index) => (index === month ? value : current)));
  draw(5, 260);
  assert.deepEqual([live().plan.places, live().plan.fixedCost], [3120, 306_000]);
  draw(5, 250);
  assert.deepEqual([live().plan.places, Math.round(live().plan.fixedCost)], [3000, 300_000]);
  for (const value of [300, 400, 500, 300]) draw(5, value);
  assert.deepEqual([live().plan.places, Math.round(live().plan.fixedCost)], [3600, 330_000], "overshooting costs nothing once it is undone");
  assert.ok(Math.abs(months()[0]! - 250) < 0.1, "the other months stay where they were");
  chooseOpening(live(), "build-up");
  assert.equal(live().plan.places, 3000, "choosing a pattern undoes the drawing");
  // A size chosen on purpose is kept, and drawing starts from it.
  choosePlaces(live(), 4000);
  draw(11, 400);
  draw(11, 300);
  assert.equal(live().plan.places, 4000);
  labStore.reset();
  // Staffing below plan must not add places just by touching a bar.
  editPlan(live(), { plan: { places: 3001 }, world: { delivery: 0.7 } });
  setMonthlyPlaces(live(), months());
  assert.equal(live().plan.places, 3001);
  labStore.reset();
});

test("the split of running cost survives a zero, and leaving the plan makes it an example again", () => {
  labStore.reset();
  setCoreShare(live(), 1);
  editPlan(live(), { plan: { fixedCost: 0 } });
  editPlan(live(), { plan: { fixedCost: 200_000 } });
  choosePlaces(live(), 6000);
  assert.equal(live().plan.fixedCost, 200_000);
  followScenario(live());
  assert.equal(live().examples.running, true);
  labStore.reset();
});

test("limits kept from a challenge are those of the plan it ended with", () => {
  const inputs = labInputs(initialLabState(), scenario);
  let game = newGame(inputs, 1);
  for (let attack = findAttack(game.state); attack && attack.keys.length === 1; attack = findAttack(game.state)) {
    const replies = repliesTo(game.state, attack);
    const prefer: ReplyKind = attack.keys[0] === "delivery" ? "add-places" : attack.keys[0] === "uptake" ? "watch" : "confirm-first";
    game = playRound(game, attack, replies.find(reply => reply.kind === prefer) ?? replies.at(-1)!);
  }
  const { agreed } = agreementFrom(game);
  const hold = answerLimits({ ...inputs, plan: game.state.plan }, "uptake").hold!;
  for (const item of agreed.watch) assert.ok(Math.abs(item.value - hold[item.end]) < 0.002, `${item.end} ${item.value}`);
  assert.equal(limitsMoved(game), true, "adding places moved the turnout limit, and the page says so");
  assert.ok(agreed.takes === null || agreed.takes >= 2);
});

test("a size kept from a challenge is not undone by choosing how places open", () => {
  labStore.reset();
  setMonthlyPlaces(live(), Array.from({ length: 12 }, (_, index) => (index === 3 ? 285 : 250)));
  assert.equal(live().plan.places, 3420);
  adoptPlan(live(), { ...live().plan, ...withPlaces(live().plan, 4000) });
  chooseOpening(live(), "build-up");
  assert.equal(live().plan.places, 4000);
  labStore.reset();
  adoptPlan(live(), live().plan);
  assert.equal(live().state.edit, null, "an unchanged plan keeps following Strategy Lab");
  labStore.reset();
});

test("a limit is never taken from a risk that was accepted", () => {
  const inputs = labInputs(initialLabState(), scenario);
  let game = newGame(inputs, 1);
  // Accept being too expensive at low turnout; watch for everything else.
  for (let attack = findAttack(game.state); attack && attack.keys.length === 1; attack = findAttack(game.state)) {
    const replies = repliesTo(game.state, attack);
    const wanted: readonly ReplyKind[] = attack.part === "maxCostPerPerson" ? ["accept"] : ["watch", "confirm-first"];
    game = playRound(game, attack, replies.find(reply => wanted.includes(reply.kind)) ?? replies.at(-1)!);
  }
  const { agreed } = agreementFrom(game);
  assert.ok(agreed.acceptedRisks.some(risk => risk.part === "maxCostPerPerson"));
  assert.deepEqual(agreed.watch.map(item => item.end), ["high"], "no lower turnout limit, because that risk was accepted");
  assert.equal(limitsMoved(game), false);
});

test("an answer keeps its source and its dollars, and loses both when the number is edited", () => {
  labStore.reset();
  recordAnswer(live(), "unitCost", { low: 0.9, best: 1, high: 1.1 }, "records", "2026-12-30");
  recordAnswer(live(), "eligible", { low: 11_000, best: 12_000, high: 13_000 }, "similar", "2026-12-30");
  assert.deepEqual(live().state.answers.map(answer => [answer.key, answer.basis, answer.unit]), [["unitCost", "records", 300], ["eligible", "similar", 300]]);
  assert.deepEqual(live().examples.ranges, ["uptake", "delivery"]);
  assert.deepEqual(live().state.answers.map(answer => [answer.breaksBefore, answer.breaksAfter]), [[false, false], [true, false]], "eligibility could break the plan by itself, and now cannot");
  choosePlaces(live(), 3100);
  assert.equal(live().state.answers.length, 2, "choosing places leaves answers alone");
  editPlan(live(), { plan: { costPerPerson: 320 } });
  assert.deepEqual(live().state.answers.map(answer => answer.key), ["eligible"], "the reported dollars no longer describe the plan");
  editPlan(live(), { world: { eligible: 14_000 } });
  assert.deepEqual(live().state.answers, []);
  recordAnswer(live(), "uptake", { low: 0.2, best: 0.25, high: 0.3 }, "estimate", "2026-12-30");
  setRange(live(), "uptake", { low: 0.1, high: 0.3 });
  assert.deepEqual(live().state.answers, []);
  labStore.reset();
});

test("going back to Strategy Lab does not count staffing and cost twice", () => {
  labStore.reset();
  editPlan(live(), { world: { delivery: 0.8 } });
  setRange(live(), "delivery", { low: 0.7, high: 0.9 });
  setRange(live(), "uptake", { low: 0.15, high: 0.3 });
  const applied = scenarioFromLab(scenario, live());
  assert.equal(applied.capacity, 2400);
  followScenario(live(applied));
  const after = live(applied);
  assert.deepEqual([after.plan.places, after.world.delivery, after.state.ranges], [2400, 1, { uptake: { low: 0.15, high: 0.3 } }]);
  labStore.reset();
});

test("timing is an example until it is chosen, even when the choice is the one already shown", () => {
  labStore.reset();
  assert.deepEqual(live().examples.timing, ["opening", "arrivals"]);
  chooseOpening(live(), "even");
  assert.deepEqual(live().examples.timing, ["arrivals"]);
  chooseArrivals("slow-start");
  assert.deepEqual(live().examples.timing, []);
  labStore.reset();
});

test("a different game of the same length is not taken for the one that was kept", () => {
  const state = initialLabState();
  const first = play(state, ["confirm-first", "watch"]), second = play(state, ["accept"]);
  assert.notEqual(roundsKey(first.game.rounds), roundsKey(second.game.rounds));
  assert.equal(first.agreed.rounds, roundsKey(first.game.rounds));
});

test("no answer is recommended for a trivial gain", () => {
  for (const applied of PRESETS) {
    const state = initialLabState();
    const { doubt, first } = answerFirstQuestion(labInputs(state, applied), state);
    if (doubt.wrongNow === 0) continue;
    const tested = first.length === 1 ? doubt.alone[first[0]!] : Math.min(...doubt.best.filter(set => set.keys.length <= first.length).map(set => set.wrong));
    assert.ok(tested <= doubt.wrongNow * 0.9, `${applied.capacity}: ${first.join("+")}`);
  }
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

test("guardrail: the lab stays apart from the Brief, sends and infers nothing, and stores only what it is asked to keep", () => {
  const outside = readdirSync(source, { recursive: true, encoding: "utf8" })
    .filter(file => /\.tsx?$/.test(file) && !file.startsWith("lab/"))
    .filter(file => /(?:from|import\()\s*"[^"]*\/lab\//.test(read(file)));
  // Two design candidates show the plan on their homepage. Neither exists in a production build.
  assert.deepEqual(outside.sort(), ["App.tsx", "design/homes/ChannelHome.tsx", "design/homes/SentenceHome.tsx"], "the Brief, its exports and the AI handoff cannot read the lab");
  // One file may use storage, one page may use that file, and only from a button.
  assert.deepEqual(labFiles.filter(file => /localStorage|sessionStorage|indexedDB/.test(read(file))), ["lab/labKeep.ts"]);
  assert.deepEqual(labFiles.filter(file => /from "[^"]*labKeep/.test(read(file))), ["lab/pages/RoutePage.tsx"]);
  assert.match(read("lab/pages/RoutePage.tsx"), /onClick=\{keep\}/);
  assert.equal(read("lab/pages/RoutePage.tsx").match(/keptPlans\.keep\(/g)?.length, 1);
  assert.doesNotMatch(read("lab/labKeep.ts"), /sessionStorage|indexedDB/);
  for (const file of labFiles) {
    const text = read(file);
    assert.doesNotMatch(text, /fetch\(|sendBeacon|XMLHttpRequest|WebSocket|aiHandoff|planning-guidance|\/api\//, file);
    assert.doesNotMatch(text, /style=\{\{|dangerouslySetInnerHTML/, file);
    assert.doesNotMatch(text, /artifacts\/candidates|countyCandidate/, file);
  }
  // Models see plans and assumptions only. Reviewed evidence is quoted in one place and never calculated with.
  for (const file of labFiles.filter(name => name.startsWith("lab/model/"))) {
    assert.doesNotMatch(read(file), /reviewedArtifact|headlineFindings|burden_domains|LocalContextRecord/, file);
  }
  assert.deepEqual(labFiles.filter(file => /headlineFindings/.test(read(file))), ["lab/evidence.ts"]);
});
