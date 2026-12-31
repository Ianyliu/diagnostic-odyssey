import { answerChallenge, answerCommitment, answerFirstQuestion, answerLearning, rangeText, spreadSentence } from "./answers.ts";
import { AT_ONCE, conditionPhrase, reliesOn, watchPhrase } from "./challengeGame.ts";
import type { KnownFact } from "./evidence.ts";
import { ARRIVAL_LABELS, BASIS_LABELS, BREAK_REASONS, OPENING_LABELS, UNKNOWN_LABELS, UNKNOWN_OWNERS, askFor, count, joinWords, lowerFirst, money, percent, promisePartText, unknownValue, upperFirst } from "./format.ts";
import { inputSignature, type DecisionValue, type LabInputs, type LabState } from "./labStore.ts";
import type { CorridorMonth } from "./model/commitment.ts";
import { PROMISE_PARTS, UNKNOWN_KEYS, coreShare, evaluate } from "./model/plan.ts";

/** The commitment as data, so the page and both downloads say exactly the same thing. */

export const COMMITMENT_STATEMENT =
  "Only the lines under “What we know” are reviewed evidence. Every other number is a planning assumption or follows from one by arithmetic. None of it is a forecast, an effect or a saving, and it is not part of the Planning Brief.";

export const DECISIONS: Readonly<Record<DecisionValue, string>> = {
  go: "Go ahead",
  "go-if": "Go ahead only if the conditions are met",
  "not-yet": "Do not start yet"
};

export interface CommitmentDocument {
  readonly decision: string;
  readonly known: readonly string[];
  readonly plan: string;
  readonly expected: string;
  readonly promise: readonly string[];
  readonly unknown: readonly string[];
  readonly conditions: readonly string[];
  readonly watch: readonly string[];
  readonly acceptedRisks: readonly string[];
  readonly strength: string;
  readonly spread: string;
  readonly findOutFirst: string;
  readonly checkIns: readonly string[];
  readonly checkInsAssume: string;
  readonly teach: string;
  readonly teachIsExample: boolean;
}

/** Three check-ins: a quarter, half and three quarters of the way through. */
export function checkInMonths(months: readonly CorridorMonth[]): CorridorMonth[] {
  const picks = [0.25, 0.5, 0.75].map(share => Math.max(1, Math.round(months.length * share)));
  return [...new Set(picks)].map(month => months[month - 1]!);
}

export function checkInText(month: CorridorMonth): string {
  const expected = `the plan expects ${count(month.plan)}`;
  if (month.low !== null && month.high !== null) return `Month ${month.month}: review if fewer than ${count(month.low)} or more than ${count(month.high)} people have come forward (${expected})`;
  if (month.low !== null) return `Month ${month.month}: review if fewer than ${count(month.low)} people have come forward (${expected})`;
  if (month.high !== null) return `Month ${month.month}: review if more than ${count(month.high)} people have come forward (${expected})`;
  return `Month ${month.month}: ${count(month.plan)} people expected; turnout alone cannot break the promise`;
}


export function buildCommitment(inputs: LabInputs, state: LabState, known: readonly KnownFact[]): CommitmentDocument {
  const { plan, world, ranges, promise, examples } = inputs;
  const signature = inputSignature(inputs);
  const outcome = evaluate(plan, world);
  const { lines } = answerCommitment(inputs, state);
  const { first, doubt } = answerFirstQuestion(inputs, state);
  // A challenge or a decision made about other numbers says nothing about this plan.
  const agreed = state.agreed?.signature === signature ? state.agreed : null;
  const decision = state.decision?.signature === signature ? state.decision.value : null;
  const today = lowerFirst(answerChallenge(inputs).sentence);
  const relies = agreed ? reliesOn(agreed) : [];
  const after = !agreed ? "" : agreed.takes === null ? "nothing else inside our ranges breaks the promise" : `it takes ${AT_ONCE[agreed.takes]} to break the promise`;
  return {
    decision: decision === null ? "Not decided" : DECISIONS[decision],
    known: known.map(fact => `${fact.text}. ${fact.caution} Source: ${fact.source}`),
    plan: `${count(plan.places)} places over ${count(plan.months)} months, ${money(plan.fixedCost)} to run plus ${money(plan.costPerPerson)} per person, ${inputs.byHand ? "opened month by month as set by hand" : lowerFirst(OPENING_LABELS[state.staffing])}${examples.timing.includes("opening") ? " (example)" : ""}. Of the running cost, ${percent(coreShare(plan))} is the same at any size${examples.running ? " (example)" : ""}`,
    expected: `${count(outcome.demand)} people come forward, ${count(outcome.served)} are served${outcome.left >= 0.5 ? ` and ${count(outcome.left)} are left without a place` : ""}, for ${money(outcome.cost)}`,
    promise: PROMISE_PARTS.flatMap(part => (promise[part] === null ? [] : [`${upperFirst(promisePartText(part, promise[part]))}${examples.promise.includes(part) ? " (example)" : ""}`])),
    unknown: UNKNOWN_KEYS.map(key => {
      const answer = [...state.answers].reverse().find(item => item.key === key);
      const basis = examples.ranges.includes(key) ? "example range, not yet ours" : answer ? `from ${BASIS_LABELS[answer.basis]}, ${answer.on}, not reviewed` : "our guess";
      return `${UNKNOWN_LABELS[key]}: best guess ${unknownValue(key, world[key], plan.costPerPerson)}, could be ${rangeText(key, ranges[key], plan.costPerPerson)} (${basis})`;
    }),
    conditions: (agreed?.conditions ?? []).map(condition => `Confirm that ${conditionPhrase(condition, plan.costPerPerson)}`),
    watch: (agreed?.watch ?? []).map(condition => `Review the plan if ${watchPhrase(condition)}`),
    acceptedRisks: (agreed?.acceptedRisks ?? []).map(risk => `${BREAK_REASONS[risk.part]}, if we are wrong about ${joinWords(risk.keys.map(key => lowerFirst(UNKNOWN_LABELS[key])))}`),
    strength: !agreed ? `As things stand, ${today} Not yet challenged`
      : relies.length === 0 ? upperFirst(after) : `As things stand, ${today} If ${joinWords(relies)}, ${after}`,
    spread: spreadSentence(inputs, doubt, "our"),
    findOutFirst: first.length > 0
      ? `${upperFirst(askFor(first, "and"))}. Ask: ${joinWords(first.map(key => lowerFirst(UNKNOWN_OWNERS[key])))}`
      : "Nothing outstanding changes the choice",
    checkIns: lines ? checkInMonths(lines.months).map(checkInText) : [],
    checkInsAssume: !lines ? "" : `These limits assume people come forward ${lowerFirst(ARRIVAL_LABELS[state.arrivals])}${examples.timing.includes("arrivals") ? " (example)" : ""}, and that eligibility, staffing and cost turn out at our best guesses. ${
      lines.safe ? "" : "If staffing and cost both turn out at the worst end of our ranges, no turnout keeps the promise. "
    }Early counts also vary by chance, so a near miss is a reason to look, not a verdict.`,
    teach: answerLearning(inputs, state).sentence,
    teachIsExample: examples.learning.length > 0
  };
}

export function commitmentMarkdown(document: CommitmentDocument, exportedAt: string): string {
  const list = (items: readonly string[], empty: string) => (items.length > 0 ? items.map(item => `- ${item}`).join("\n") : `- ${empty}`);
  return [
    "# Pilot commitment (draft)",
    `> ${COMMITMENT_STATEMENT}`,
    `**Decision:** ${document.decision}`,
    "## What we know", list(document.known, "No reviewed evidence is cited"),
    "## The plan", `- ${document.plan}\n- If the best guesses are right: ${document.expected}`,
    "## We promise to", list(document.promise, "No promise set"),
    "## We do not know", list(document.unknown, "Nothing listed"),
    "## Before we start", list(document.conditions, "No conditions set"),
    "## While it runs", list([...document.watch, ...document.checkIns], "No level of turnout keeps the promise"),
    ...(document.checkInsAssume ? [document.checkInsAssume] : []),
    "## We accept that this could happen", list(document.acceptedRisks, "No risks accepted yet"),
    "## How sturdy it is", `- ${document.strength}\n- ${document.spread}`,
    "## Find out first", `- ${document.findOutFirst}`,
    `## What the pilot could show${document.teachIsExample ? " (rests on example numbers)" : ""}`, document.teach,
    `_Made in the Diagnostic Odyssey Strategy Lab concepts, ${exportedAt.slice(0, 10)}. Kept only in this file._`
  ].join("\n\n") + "\n";
}

export function commitmentJson(inputs: LabInputs, state: LabState, known: readonly KnownFact[], exportedAt: string): string {
  const { plan } = inputs;
  return JSON.stringify({
    schema: "diagnostic-odyssey.strategy-lab-concept.commitment.v1",
    kind: "planning_assumptions_not_evidence",
    statement: COMMITMENT_STATEMENT,
    exported_at: exportedAt,
    commitment: buildCommitment(inputs, state, known),
    reviewed_evidence_cited: known.map(({ id, text, source, caution }) => ({ id, text, source, reading_rule: caution })),
    inputs: {
      plan: { places: plan.places, running_cost: plan.fixedCost, cost_per_person: plan.costPerPerson, months: plan.months, running_cost_fixed_part: plan.core, running_cost_per_place: plan.rate },
      timing: { arrivals: state.arrivals, places: inputs.byHand ? "set by hand" : state.staffing, monthly_shares: plan.timing },
      best_guess: inputs.world, ranges: inputs.ranges, still_examples: inputs.examples,
      answers: state.answers.map(({ key, basis, on, before, after }) => ({ unknown: key, basis, on, before, after, reviewed: false })),
      promise: inputs.promise, measurement: state.learning
    }
  }, null, 2);
}
