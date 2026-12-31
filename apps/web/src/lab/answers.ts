import type { LabConceptId } from "../data/labConcepts.ts";
import { BREAK_REASONS, askFor, count, joinWords, lowerFirst, plural, points, unknownValue, upperFirst } from "./format.ts";
import type { LabInputs, LabState } from "./labStore.ts";
import { arrivalShares, openingShares, runCalendar, type CalendarResult } from "./model/calendar.ts";
import { brokenAsPlanned, findAttack, type Attack } from "./model/challenge.ts";
import { corridor, type Corridor } from "./model/commitment.ts";
import { measureDoubt, type Doubt } from "./model/firstQuestion.ts";
import { detectable, type Detectable } from "./model/learning.ts";
import { axisFor, holdInterval, verdictWithin, type HoldInterval, type Verdict } from "./model/limits.ts";
import { UNKNOWN_KEYS, evaluate, keepsPromise, type PromisePart, type Range, type UnknownKey } from "./model/plan.ts";

/**
 * One plain sentence per question, written from the same numbers the figures draw. Shared by the
 * overview, the concept pages and the commitment, so they can never disagree.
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
  const hold = holdInterval(plan, world, promise, key);
  const show = (value: number) => unknownValue(key, value, plan.costPerPerson);
  const sentence = !hold
    ? "It never works. No value of this unknown keeps the promise, so the plan or the promise has to change."
    : !hold.lowBreaks && !hold.highBreaks
      ? "No value of this unknown breaks it while the others stay at your best guess."
      : `It stops working if ${beyond(key, hold.lowBreaks && show(hold.low), hold.highBreaks && show(hold.high))}.`;
  return { sentence, axis: axisFor(key, world, ranges[key], hold), hold, verdict: verdictWithin(plan, world, ranges, promise) };
}

export function rangeProblem(hold: HoldInterval | null, range: Range): "low" | "high" | "both" | "none" | "always-broken" {
  if (!hold) return "always-broken";
  const low = hold.lowBreaks !== null && range.low < hold.low;
  const high = hold.highBreaks !== null && range.high > hold.high;
  // A range that misses the working stretch altogether never works.
  if ((low && range.high < hold.low) || (high && range.low > hold.high)) return "always-broken";
  return low && high ? "both" : low ? "low" : high ? "high" : "none";
}

export interface QuestionAnswer { readonly sentence: string; readonly doubt: Doubt; readonly first: readonly UnknownKey[] }

/** Says how much of the range fails beside whether the best guess works, so neither hides the other. */
export function spreadSentence({ plan, world, promise }: LabInputs, doubt: Doubt, whose: "your" | "our" = "your"): string {
  const works = keepsPromise(plan, world, promise);
  const broken = outOfHundred(doubt.broken, doubt.tested);
  return `${upperFirst(whose)} best guess ${works ? "keeps" : "breaks"} the promise${works === (doubt.broken * 2 < doubt.tested) ? ", and" : ", but"} it is broken in ${broken} of every 100 combinations inside ${whose} ranges. That is a count, not a chance.`;
}

/** Tested combinations as "n in 100", never rounded to 0 or 100 unless exact. */
export function outOfHundred(part: number, whole: number): string {
  if (whole === 0 || part === 0) return "0";
  if (part === whole) return "100";
  const value = (part / whole) * 100;
  return value < 1 ? "<1" : value > 99 ? ">99" : String(Math.round(value));
}

export function answerFirstQuestion(inputs: LabInputs, state: LabState): QuestionAnswer {
  const doubt = measureDoubt(inputs.options, inputs.world, inputs.ranges, inputs.promise, state.rule);
  const choice = state.rule === null ? "whether to go ahead" : "which option to choose";
  if (doubt.wrongNow === 0) {
    const settled = state.rule !== null ? "The same choice comes out in every combination tested."
      : doubt.leading === null ? "The promise is broken in every combination tested." : "The promise is kept in every combination tested.";
    return { sentence: `Nothing changes ${choice}. ${settled}`, doubt, first: [] };
  }
  const single = doubt.best[0]!;
  // Below a tenth of the doubt, an answer is not worth naming as the one to go and get.
  const worthwhile = (wrong: number) => wrong <= doubt.wrongNow * 0.9;
  if (!worthwhile(single.wrong)) {
    const together = doubt.best.find(set => worthwhile(set.wrong))!;
    return {
      sentence: `No single answer settles much. ${upperFirst(askFor(together.keys, "and"))}, together.`,
      doubt, first: together.keys
    };
  }
  // Within three in every hundred is a tie: the order would turn on the spacing of the grid.
  const tied = UNKNOWN_KEYS.filter(key => !single.keys.includes(key) && worthwhile(doubt.alone[key]) && doubt.alone[key] - single.wrong <= doubt.tested * 0.03);
  const first = [...single.keys, ...tied];
  return {
    sentence: tied.length > 0
      ? `${upperFirst(askFor(first, "or"))}. Each does about as much to settle ${choice}.`
      : `${upperFirst(askFor(first, "or"))}. No other single answer does more to settle ${choice}.`,
    doubt, first
  };
}

export interface CalendarAnswer {
  readonly sentence: string;
  readonly result: CalendarResult;
  readonly arrivals: readonly number[];
  readonly places: readonly number[];
}

/** The months behind the plan, from the same timing every other question uses. */
export function answerCalendar(inputs: LabInputs): CalendarAnswer {
  const { plan, world } = inputs;
  const months = Math.max(1, Math.round(plan.months));
  const outcome = evaluate(plan, world);
  const arrivals = (plan.timing?.arrive ?? arrivalShares("even", months)).map(share => share * outcome.demand);
  const places = (plan.timing?.open ?? openingShares("even", months)).map(share => share * outcome.staffed);
  const result = runCalendar(arrivals, places);
  const { longestLine, stillWaiting } = result;
  const sentence = longestLine.people === 0
    ? "No. Every month has room for everyone who comes forward."
    : longestLine.month === months && months > 1
      ? `Yes. The line is longest at the end, with ${count(stillWaiting)} people still waiting.`
      : Math.round(stillWaiting) === Math.round(longestLine.people)
        ? `Yes. The line reaches ${count(longestLine.people)} people by month ${longestLine.month} and never gets shorter.`
        : `Yes. The line peaks at ${count(longestLine.people)} people in month ${longestLine.month}, and ${stillWaiting === 0 ? "clears by the end" : `${count(stillWaiting)} are still waiting at the end`}.`;
  return { sentence, result, arrivals, places };
}

export interface ChallengeAnswer { readonly sentence: string; readonly attack: Attack | null; readonly broken: readonly PromisePart[] }

const NUMBER_WORDS = ["no", "one", "two", "three", "four"];

export function answerChallenge(inputs: LabInputs): ChallengeAnswer {
  const state = { plan: inputs.plan, world: inputs.world, ranges: inputs.ranges, promise: inputs.promise, accepted: [] };
  const broken = brokenAsPlanned(state);
  const attack = broken.length > 0 ? null : findAttack(state);
  const sentence = broken.length > 0
    ? `Nothing has to go wrong. ${joinWords(broken.map((part, index) => (index === 0 ? BREAK_REASONS[part] : lowerFirst(BREAK_REASONS[part]))))} even if all goes to plan.`
    : attack
      ? attack.keys.length === 1
        ? "One thing going wrong is enough."
        : `It takes ${NUMBER_WORDS[attack.keys.length]} things going wrong at once.`
      : "Nothing within your ranges breaks it, even all at once.";
  return { sentence, attack, broken };
}

export interface LearningAnswer { readonly sentence: string; readonly people: number; readonly seen: Detectable | null }

/** `trial` is a size being tried on the page. The commitment never passes one: it describes the plan. */
export function answerLearning(inputs: LabInputs, state: LabState, trial: number | null = null): LearningAnswer {
  const people = Math.round(trial ?? evaluate(inputs.plan, inputs.world).served);
  const { sitesPerGroup } = state.learning;
  const seen = detectable(people, state.learning);
  const sentence = !seen
    ? sitesPerGroup < 2
      ? "Very little. With one site, any difference could be the site itself."
      : "Very little. Too few people would be measured."
    : seen.rise === null
      ? `Very little. With ${count(people)} people at ${plural(sitesPerGroup, "site")}, even the largest possible rise could be missed.`
      : `A true rise of about ${points(seen.rise)} would be found four times in five, if ${sitesPerGroup} similar sites without the program are measured too. Smaller ones would be missed more often.`;
  return { sentence, people, seen };
}

export interface CommitmentAnswer { readonly sentence: string; readonly lines: Corridor | null }

export function answerCommitment(inputs: LabInputs, state: LabState): CommitmentAnswer {
  const lines = corridor(inputs.plan, inputs.world, inputs.ranges, inputs.promise, state.arrivals);
  const check = lines?.months[Math.min(2, lines.months.length - 1)];
  let sentence: string;
  if (!lines || !check) sentence = "Nothing yet. No level of turnout keeps this promise, so there is nothing to agree to.";
  else if (check.low === null && check.high === null) sentence = "Turnout alone cannot break this promise, so there is no turnout limit to agree.";
  else {
    const range = check.low !== null && check.high !== null
      ? `between ${count(check.low)} and ${count(check.high)} people`
      : check.low !== null ? `at least ${count(check.low)} people` : `no more than ${count(check.high!)} people`;
    sentence = `To review the plan unless ${range} have come forward by month ${check.month}.`;
  }
  return { sentence, lines };
}

export function answerSentence(id: LabConceptId, inputs: LabInputs, state: LabState): string {
  switch (id) {
    case "limits": return answerLimits(inputs, "uptake").sentence;
    case "first-question": return answerFirstQuestion(inputs, state).sentence;
    case "calendar": return answerCalendar(inputs).sentence;
    case "challenge": return answerChallenge(inputs).sentence;
    case "learning": return answerLearning(inputs, state).sentence;
    case "commitment": return answerCommitment(inputs, state).sentence;
  }
}

/** For the summary of ranges: "10% to 35%". */
export function rangeText(key: UnknownKey, range: Range, costPerPerson: number | null): string {
  return `${unknownValue(key, range.low, costPerPerson)} to ${unknownValue(key, range.high, costPerPerson)}`;
}
