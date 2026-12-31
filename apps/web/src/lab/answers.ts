import type { LabConceptId } from "../data/labConcepts.ts";
import { BREAK_REASONS, count, joinWords, plural, points, unknownValue } from "./format.ts";
import type { LabInputs, LabState } from "./labStore.ts";
import { planSignature } from "./labStore.ts";
import { arrivalsByMonth, placesByMonth, runCalendar, type CalendarResult } from "./model/calendar.ts";
import { brokenAsPlanned, findAttack, type Attack } from "./model/challenge.ts";
import { corridor, type CorridorMonth } from "./model/commitment.ts";
import { orderQuestions, type QuestionOrder } from "./model/firstQuestion.ts";
import { detectable, type Detectable } from "./model/learning.ts";
import { axisFor, holdInterval, verdictWithin, type HoldInterval, type Verdict } from "./model/limits.ts";
import { UNKNOWN_KEYS, evaluate, type PromisePart, type Range, type UnknownKey } from "./model/plan.ts";

/**
 * One plain sentence per question, written from the same numbers the figures draw. Shared by the
 * overview and the concept pages, so the two can never disagree.
 */

export interface LimitsAnswer { readonly sentence: string; readonly axis: Range; readonly hold: HoldInterval | null; readonly verdict: Verdict }

/** "fewer than 12.5% or more than 31.3% of eligible people come forward". Either side may be absent. */
function beyond(key: UnknownKey, low: string | null, high: string | null): string {
  const less = key === "unitCost" ? "less than" : "fewer than";
  const amounts = [...(low ? [`${less} ${low}`] : []), ...(high ? [`more than ${high}`] : [])].join(" or ");
  if (key === "unitCost") return `each person costs ${amounts}`;
  if (key === "uptake") return `${amounts} of eligible people come forward`;
  if (key === "eligible") return `${amounts} people are eligible`;
  return `${amounts} of the places are staffed`;
}

export function answerLimits(inputs: LabInputs, key: UnknownKey): LimitsAnswer {
  const { plan, world, ranges, promise } = inputs;
  const axis = axisFor(key, world, ranges[key]);
  const hold = holdInterval(plan, world, promise, key, axis);
  const verdict = verdictWithin(plan, world, ranges, promise);
  const show = (value: number) => unknownValue(key, value, plan.costPerPerson);
  let sentence: string;
  if (!hold) sentence = "The promise does not hold at any value of this unknown. Change the plan or the promise.";
  else if (!hold.lowBreaks && !hold.highBreaks) sentence = "Nothing on this scale breaks it.";
  else {
    sentence = `It stops working if ${beyond(key, hold.lowBreaks && show(hold.low), hold.highBreaks && show(hold.high))}.`;
  }
  return { sentence, axis, hold, verdict };
}

export function rangeProblem(hold: HoldInterval | null, range: Range): "low" | "high" | "both" | "none" | "always-broken" {
  if (!hold) return "always-broken";
  const low = hold.lowBreaks !== null && range.low < hold.low;
  const high = hold.highBreaks !== null && range.high > hold.high;
  return low && high ? "both" : low ? "low" : high ? "high" : "none";
}

export interface QuestionAnswer { readonly sentence: string; readonly order: QuestionOrder; readonly rivals: readonly UnknownKey[] }

/** Tested combinations as "n in 100", never rounded to 0 or 100 unless exact. */
export function outOfHundred(part: number, whole: number): string {
  if (whole === 0 || part === 0) return "0";
  if (part === whole) return "100";
  const value = (part / whole) * 100;
  return value < 1 ? "<1" : value > 99 ? ">99" : String(Math.round(value));
}

const ASK: Readonly<Record<UnknownKey, string>> = {
  uptake: "how many will come forward",
  eligible: "how many people are eligible",
  delivery: "how many places can be staffed",
  unitCost: "what each person will cost"
};

export function answerFirstQuestion(inputs: LabInputs, state: LabState): QuestionAnswer {
  const order = orderQuestions(inputs.options, inputs.world, inputs.ranges, inputs.promise, state.rule);
  const first = order.steps[0]!;
  // Two questions within three in every hundred are a tie: the order would turn on the spacing of the grid.
  const rivals = UNKNOWN_KEYS.filter(key => key !== first.key && order.alone[key] < order.wrongNow && order.alone[key] - first.wrong <= order.tested * 0.03);
  const sentence = order.wrongNow === 0
    ? "Nothing. The same choice comes out in every combination tested."
    : first.wrong === order.wrongNow
      ? "No single answer changes the choice. It takes at least two."
      : rivals.length > 0
        ? `Find out ${joinWords([first.key, ...rivals].map(key => ASK[key])).replace(/ and (?=[^,]*$)/, " or ")}. Each settles about as much.`
        : `Find out ${ASK[first.key]}. No other single answer does more to settle the choice.`;
  return { sentence, order, rivals };
}

export interface CalendarAnswer {
  readonly sentence: string;
  readonly result: CalendarResult;
  readonly arrivals: readonly number[];
  readonly places: readonly number[];
  /** What the yearly total says, for comparison. */
  readonly yearlyTurnedAway: number;
}

export function answerCalendar(inputs: LabInputs, state: LabState): CalendarAnswer {
  const { plan, world } = inputs;
  const months = Math.max(1, Math.round(plan.months));
  const outcome = evaluate(plan, world);
  const arrivals = arrivalsByMonth(state.arrivals, outcome.demand, months);
  const drawn = state.drawnPlaces;
  const places = drawn && drawn.for === planSignature(plan) ? drawn.places : placesByMonth(state.staffing, plan.places, months);
  const result = runCalendar(arrivals, places);
  const { longestLine, stillWaiting } = result;
  const sentence = longestLine.people === 0
    ? "No. Every month has room for everyone who comes forward."
    : longestLine.month === months && months > 1
      ? `Yes. The line is longest at the end, with ${count(stillWaiting)} people still waiting.`
    : stillWaiting === longestLine.people
      ? `Yes. The line reaches ${count(longestLine.people)} people by month ${longestLine.month} and never gets shorter.`
      : `Yes. The line peaks at ${count(longestLine.people)} people in month ${longestLine.month}, and ${stillWaiting === 0 ? "clears by the end" : `${count(stillWaiting)} are still waiting at the end`}.`;
  return { sentence, result, arrivals, places, yearlyTurnedAway: outcome.turnedAway };
}

export interface ChallengeAnswer { readonly sentence: string; readonly attack: Attack | null; readonly broken: readonly PromisePart[] }

const NUMBER_WORDS = ["no", "one", "two", "three", "four"];

export function answerChallenge(inputs: LabInputs): ChallengeAnswer {
  const state = { plan: inputs.plan, world: inputs.world, ranges: inputs.ranges, promise: inputs.promise, accepted: [] };
  const broken = brokenAsPlanned(state);
  const attack = broken.length > 0 ? null : findAttack(state);
  const sentence = broken.length > 0
    ? `Nothing has to go wrong. ${joinWords(broken.map(part => BREAK_REASONS[part]).map((text, index) => (index === 0 ? text : text.toLowerCase())))} even if all goes to plan.`
    : attack
      ? attack.keys.length === 1
        ? "One thing going wrong is enough."
        : `It takes ${NUMBER_WORDS[attack.keys.length]} things going wrong at once.`
      : "Nothing within your ranges breaks it, even all at once.";
  return { sentence, attack, broken };
}

export interface LearningAnswer { readonly sentence: string; readonly people: number; readonly seen: Detectable | null }

export function answerLearning(inputs: LabInputs, state: LabState): LearningAnswer {
  const people = state.learningPeople ?? evaluate(inputs.plan, inputs.world).served;
  const seen = detectable(people, state.learning);
  const sites = plural(state.learning.sitesPerGroup, "site");
  const sentence = !seen
    ? state.learning.sitesPerGroup < 2
      ? "Very little. With one site per group, any difference could be the site itself."
      : "Very little. Too few people would be measured."
    : seen.rise === null
      ? `Very little. With ${count(people)} people at ${sites}, no possible rise would stand out.`
      : `Only a rise of ${points(seen.rise)} or more. With ${count(people)} people at ${sites}, anything smaller would look like chance.`;
  return { sentence, people, seen };
}

export interface CommitmentAnswer { readonly sentence: string; readonly months: readonly CorridorMonth[] | null }

export function answerCommitment(inputs: LabInputs, state: LabState): CommitmentAnswer {
  const months = corridor(inputs.plan, inputs.world, inputs.ranges, inputs.promise, state.arrivals);
  const check = months?.[Math.min(2, months.length - 1)];
  let sentence: string;
  if (!months || !check) sentence = "Nothing yet. No level of turnout keeps this promise, so there is nothing to agree to.";
  else if (check.low === null && check.high === null) sentence = "Turnout alone cannot break this promise.";
  else {
    const range = check.low !== null && check.high !== null
      ? `between ${count(check.low)} and ${count(check.high)} people`
      : check.low !== null ? `at least ${count(check.low)} people` : `no more than ${count(check.high!)} people`;
    sentence = `To stop and rethink unless ${range} have come forward by month ${check.month}.`;
  }
  return { sentence, months };
}

export function answerSentence(id: LabConceptId, inputs: LabInputs, state: LabState): string {
  switch (id) {
    case "limits": return answerLimits(inputs, "uptake").sentence;
    case "first-question": return answerFirstQuestion(inputs, state).sentence;
    case "calendar": return answerCalendar(inputs, state).sentence;
    case "challenge": return answerChallenge(inputs).sentence;
    case "learning": return answerLearning(inputs, state).sentence;
    case "commitment": return answerCommitment(inputs, state).sentence;
  }
}

/** For the summary of ranges: "10% to 35%". */
export function rangeText(key: UnknownKey, range: Range, costPerPerson: number | null): string {
  return `${unknownValue(key, range.low, costPerPerson)} to ${unknownValue(key, range.high, costPerPerson)}`;
}
