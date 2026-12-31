import { answerCommitment, answerFirstQuestion, answerLearning, rangeText } from "./answers.ts";
import { BREAK_REASONS, UNKNOWN_LABELS, UNKNOWN_OWNERS, UNKNOWN_QUESTIONS, count, joinWords, money, promisePartText, unknownValue } from "./format.ts";
import { AT_ONCE, conditionPhrase } from "./challengeGame.ts";
import type { KnownFact } from "./evidence.ts";
import { inputSignature, type Decision, type LabInputs, type LabState } from "./labStore.ts";
import type { CorridorMonth } from "./model/commitment.ts";
import { PROMISE_PARTS, UNKNOWN_KEYS, evaluate } from "./model/plan.ts";

/** The commitment as data, so the page and both downloads say exactly the same thing. */

export const COMMITMENT_STATEMENT =
  "Only the lines under “What we know” are reviewed evidence. Every other number is a planning assumption or follows from one by arithmetic. None of it is a forecast, an effect or a saving, and it is not part of the Planning Brief.";

export const DECISIONS: Readonly<Record<Decision, string>> = {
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
  readonly acceptedRisks: readonly string[];
  readonly strength: string;
  readonly findOutFirst: string;
  readonly checkIns: readonly string[];
  readonly teach: string;
}

/** Three check-ins: a quarter, half and three quarters of the way through. */
export function checkInMonths(months: readonly CorridorMonth[]): CorridorMonth[] {
  const picks = [0.25, 0.5, 0.75].map(share => Math.max(1, Math.round(months.length * share)));
  return [...new Set(picks)].map(month => months[month - 1]!);
}

export function checkInText(month: CorridorMonth): string {
  const expected = `plan is ${count(month.plan)}`;
  if (month.low !== null && month.high !== null) return `Month ${month.month}: stop and rethink if fewer than ${count(month.low)} or more than ${count(month.high)} people have come forward (${expected})`;
  if (month.low !== null) return `Month ${month.month}: stop and rethink if fewer than ${count(month.low)} people have come forward (${expected})`;
  if (month.high !== null) return `Month ${month.month}: stop and rethink if more than ${count(month.high)} people have come forward (${expected})`;
  return `Month ${month.month}: ${count(month.plan)} people expected; turnout alone cannot break the promise`;
}

export function buildCommitment(inputs: LabInputs, state: LabState, known: readonly KnownFact[]): CommitmentDocument {
  const { plan, world, ranges, promise } = inputs;
  const outcome = evaluate(plan, world);
  const { months } = answerCommitment(inputs, state);
  const { order } = answerFirstQuestion(inputs, state);
  // A challenge answered for other numbers says nothing about this plan.
  const agreed = state.agreed?.signature === inputSignature(inputs) ? state.agreed : null;
  const first = order.wrongNow > 0 ? order.steps[0]! : null;
  return {
    decision: state.decision === null ? "Not decided" : DECISIONS[state.decision],
    known: known.map(fact => `${fact.text}. ${fact.caution} Source: ${fact.source}`),
    plan: `${count(plan.places)} places over ${count(plan.months)} months, ${money(plan.fixedCost)} to run plus ${money(plan.costPerPerson)} per person`,
    expected: `${count(outcome.demand)} people come forward, ${count(outcome.served)} are served, for ${money(outcome.cost)}`,
    promise: PROMISE_PARTS.flatMap(part => (promise[part] === null ? [] : [capitalize(promisePartText(part, promise[part]))])),
    unknown: UNKNOWN_KEYS.map(key =>
      `${UNKNOWN_LABELS[key]}: best guess ${unknownValue(key, world[key], plan.costPerPerson)}, could be ${rangeText(key, ranges[key], plan.costPerPerson)}`),
    conditions: (agreed?.conditions ?? []).map(condition => `We have confirmed that ${conditionPhrase(condition, plan.costPerPerson)}`),
    acceptedRisks: (agreed?.acceptedRisks ?? []).map(risk => `${BREAK_REASONS[risk.part]}, if we are wrong about ${joinWords(risk.keys.map(key => UNKNOWN_LABELS[key].toLowerCase()))}`),
    strength: !agreed ? "Not tested against this plan"
      : agreed.takes === null ? `Nothing inside our ranges breaks the promise${agreed.conditions.length > 0 ? ", once the conditions are met" : ""}`
        : `It takes ${AT_ONCE[agreed.takes]} to break the promise${agreed.conditions.length > 0 ? ", once the conditions are met" : ""}`,
    findOutFirst: first ? `${UNKNOWN_QUESTIONS[first.key]} Ask: ${UNKNOWN_OWNERS[first.key].replace(/^./, letter => letter.toLowerCase())}` : "Nothing outstanding changes the choice between the options",
    checkIns: months ? checkInMonths(months).map(checkInText) : [],
    teach: answerLearning(inputs, state).sentence
  };
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function commitmentMarkdown(document: CommitmentDocument, exportedAt: string): string {
  const list = (items: readonly string[], empty: string) => (items.length > 0 ? items.map(item => `- ${item}`).join("\n") : `- ${empty}`);
  return [
    "# Pilot commitment (draft)",
    `> ${COMMITMENT_STATEMENT}`,
    `**Decision:** ${document.decision}`,
    "## What we know", list(document.known, "No reviewed evidence is cited"),
    "## The plan", `- ${document.plan}`,
    `- If the best guesses are right: ${document.expected}`,
    "## We promise to", list(document.promise, "No promise set"),
    "## We do not know", list(document.unknown, "Nothing listed"),
    "## We start only if", list(document.conditions, "No conditions set"),
    "## We accept that this could happen", list(document.acceptedRisks, "No risks accepted yet"),
    "## How sturdy it is", `- ${document.strength}`,
    "## Find out first", `- ${document.findOutFirst}`,
    "## Check-ins", list(document.checkIns, "None: no level of turnout keeps the promise"),
    "## What the pilot could show", document.teach,
    `_Made in the Diagnostic Odyssey Strategy Lab concepts, ${exportedAt.slice(0, 10)}. Kept only in this file._`
  ].join("\n\n") + "\n";
}

export function commitmentJson(inputs: LabInputs, state: LabState, known: readonly KnownFact[], exportedAt: string): string {
  return JSON.stringify({
    schema: "diagnostic-odyssey.strategy-lab-concept.commitment.v1",
    kind: "planning_assumptions_not_evidence",
    statement: COMMITMENT_STATEMENT,
    exported_at: exportedAt,
    commitment: buildCommitment(inputs, state, known),
    reviewed_evidence_cited: known.map(({ id, text, source, caution }) => ({ id, text, source, reading_rule: caution })),
    inputs: { plan: inputs.plan, best_guess: inputs.world, ranges: inputs.ranges, promise: inputs.promise, arrivals: state.arrivals, measurement: state.learning, rule: state.rule }
  }, null, 2);
}
