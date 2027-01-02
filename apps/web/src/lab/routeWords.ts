import { rangeProblem } from "./answers.ts";
import {
  BASIS_LABELS, BREAK_REASONS, UNKNOWN_CLAUSES, UNKNOWN_LABELS, UNKNOWN_OWNERS, UNKNOWN_QUESTIONS,
  bandEnds, count, lowerFirst, money, percent, percentDown, percentUp, promiseSentence, unknownValue
} from "./format.ts";
import type { LabInputs, LabState } from "./labStore.ts";
import { holdInterval, type HoldInterval } from "./model/limits.ts";
import { brokenParts, evaluate, type Range } from "./model/plan.ts";
import { ASK_KEYS, askingOrder, couldBreak, decisionRoute, rankQuestions, settledBy, standing, tied, TIE, type AskKey, type DecisionRoute, type GivenAnswer, type Standing } from "./model/route.ts";

/**
 * Plain words for the route to a decision, written from the same numbers the figure draws. A plan "holds"
 * when it meets the terms its planner set. It never "works", which could be heard as helping people.
 */

export function givenAnswers(state: LabState): GivenAnswer[] {
  return state.answers.flatMap(answer => (answer.key === "uptake" ? [] : [{ key: answer.key, before: answer.before }]));
}

/** Worked out once per plan; trying an answer must not reshuffle the questions under the reader. */
export function routeOrder(inputs: LabInputs, state: LabState): AskKey[] {
  const given = givenAnswers(state).map(answer => answer.key);
  return askingOrder(inputs.plan, inputs.world, inputs.ranges, inputs.promise, ASK_KEYS.filter(key => !given.includes(key)));
}

export function routeFor(inputs: LabInputs, state: LabState, order: readonly AskKey[], trial: Partial<Record<AskKey, number>> = {}): DecisionRoute {
  return decisionRoute(inputs.plan, inputs.world, inputs.ranges, inputs.promise, givenAnswers(state), trial, order);
}

/** The open questions with what their order rests on, best first. */
export function standings(inputs: LabInputs, state: LabState): Standing[] {
  const given = givenAnswers(state).map(answer => answer.key);
  return rankQuestions(inputs.plan, inputs.world, inputs.ranges, inputs.promise, ASK_KEYS.filter(key => !given.includes(key)));
}

/** One line on the order, including when the rule cannot tell two questions apart. */
export function orderSummary(inputs: LabInputs, state: LabState): string {
  const [first, second] = standings(inputs, state);
  if (!first) return "Every question has an answer.";
  if (!second) return "It is the only question left.";
  const name = UNKNOWN_LABELS[first.key], other = lowerFirst(UNKNOWN_LABELS[second.key]);
  const as = tied(first, second) ? ` ${UNKNOWN_LABELS[second.key]} would serve as well.` : "";
  if (first.settles > TIE) return `${name} has the most answers that settle the plan by themselves, whatever the others turn out to be.${as}`;
  if (first.breaks) return `No single answer settles the plan for good. ${name} is closest to breaking it${second.breaks && !as ? `, before ${other}` : ""}.${as}`;
  return `No single answer breaks or settles the plan. ${name} leaves no more open than the others.${as}`;
}

/**
 * The answers that settle the plan whatever the other two turn out to be, at the best guess for turnout.
 * Limits are rounded so that the sentence stays true: inwards where the plan holds, outwards where it breaks.
 */
export function settledText(inputs: LabInputs, key: AskKey): string | null {
  const { plan, world, ranges, promise } = inputs, range = ranges[key];
  const { holds, could } = settledBy(plan, world, ranges, promise, key);
  const show = (value: number, side: "low" | "high") => limitText(key, value, side, plan.costPerPerson);
  const unit = key === "delivery" ? " staffed" : "", less = key === "eligible" ? "fewer" : "less";
  const gap = (range.high - range.low) * 1e-6;
  if (!could) return "Every answer breaks it";
  const breaks = [
    could.low > range.low + gap ? `${less} than ${show(could.low, "high")}${unit}` : null,
    could.high < range.high - gap ? `more than ${show(could.high, "low")}${unit}` : null
  ].filter(part => part !== null);
  const low = holds && holds.low > range.low + gap ? show(holds.low, "low") : null, high = holds && holds.high < range.high - gap ? show(holds.high, "high") : null;
  const keeps = !holds ? null : low && high ? `${low} to ${high}${unit}` : low ? `at least ${low}${unit}` : high ? `up to ${high}${unit}` : "every answer";
  const parts = [keeps && `Holds at ${keeps}`, breaks.length > 0 && `${keeps ? "breaks" : "Breaks"} at ${breaks.join(" or ")}`].filter(Boolean);
  return parts.length > 0 ? parts.join("; ") : null;
}

/** Whether one answer's limits lean on no other guess: they stay where they are whatever the others turn out to be. */
export function limitStands(inputs: LabInputs, key: AskKey, works: HoldInterval | null): boolean {
  const { plan, world, ranges, promise } = inputs, range = ranges[key], span = range.high - range.low;
  if (!works || span <= 0 || !couldBreak(works, range)) return false;
  const { could } = settledBy(plan, world, ranges, promise, key);
  const limits = (["low", "high"] as const).filter(side => (side === "low" ? works.low > range.low : works.high < range.high));
  return could !== null && limits.every(side => Math.abs(could[side] - works[side]) < span * 2e-3);
}

/** Said beside a limit that holds only if the other guesses are right, so the two are never confused. */
export function standsAlone(inputs: LabInputs, key: AskKey, works: HoldInterval | null): string | null {
  if (!couldBreak(works, inputs.ranges[key])) return null;
  if (limitStands(inputs, key, works)) return "That limit stands whatever the other answers are.";
  const alone = settledText(inputs, key);
  return `That limit moves with the other answers.${alone ? ` Whatever they are, the plan ${lowerFirst(alone)}.` : ""}`;
}

/** The headline: what to do next, and why. */
export function routeAnswer(inputs: LabInputs, route: DecisionRoute): string {
  const { plan, world, ranges, promise } = inputs;
  const broken = brokenParts(evaluate(plan, world), promise);
  if (broken.length > 0) return `Change the plan first. Even if every best guess is right, it breaks: ${lowerFirst(BREAK_REASONS[broken[0]!])}.`;
  const now = route.stops.filter(stop => stop.answered).at(-1)?.channel ?? route.start;
  if (now.sure && now.sure.low <= ranges.uptake.low && now.sure.high >= ranges.uptake.high) return "Nothing inside your ranges breaks this plan. If the ranges are right, there is nothing left to ask.";
  const open = route.stops.filter(stop => !stop.answered);
  const next = open.find(stop => stop.matters);
  if (next) {
    const ask = `Find out ${UNKNOWN_CLAUSES[next.key]} first.`;
    const breaking = breakingAnswer(inputs, next.key, next.works);
    if (breaking) return `${ask} If your other guesses are right, ${breaking} would break the plan.`;
    const settles = settledText(inputs, next.key);
    if (open.length > 1 && settles) return `${ask} Whatever else you learn, the plan ${lowerFirst(settles)}.`;
    return open.length > 1 ? `${ask} No single answer breaks or settles the plan, and even at its least helpful this one leaves no more open than the others.`
      : `${ask} It is the last thing you can settle before starting.`;
  }
  if (!now.sure) return "Your answers are still too wide apart: the plan holds for certain at no level of turnout. Narrow one, or change the plan.";
  return `${open.length > 0 ? "At your current guesses, nothing else you could ask changes the picture" : "Your questions are answered"}. Wherever in their ranges the answers fall, the plan holds while ${bandText(now.sure)} of eligible people come forward. ${standing(now, world.uptake) === "sure" ? "Only starting settles that, so agree now when you will check." : `Your best guess, ${percent(world.uptake)}, is outside that.`}`;
}

/** Turnout limits, rounded inwards. */
export function bandText(range: Range): string {
  const { low, high } = bandEnds(range);
  return low === high ? low : `${low} to ${high}`;
}

export function turnoutText(hold: HoldInterval): string {
  if (hold.lowBreaks && hold.highBreaks) return `${bandText(hold)} of eligible people`;
  if (hold.lowBreaks) return `at least ${percentUp(hold.low)} of eligible people`;
  return hold.highBreaks ? `no more than ${percentDown(hold.high)} of eligible people` : "any number of people";
}

/** One limit on an answer, always rounded towards the safe side, and people to three figures. */
export function limitText(key: AskKey, value: number, side: "low" | "high", costPerPerson: number): string {
  const inward = (number: number, size: number) => (side === "high" ? Math.floor(number / size + 1e-6) : Math.ceil(number / size - 1e-6)) * size;
  if (key === "delivery") return side === "high" ? percentDown(value) : percentUp(value);
  if (key === "unitCost") return money(inward(value * costPerPerson, value * costPerPerson >= 20 ? 1 : 0.01));
  return count(value < 1000 ? inward(value, 1) : inward(value, 10 ** (Math.floor(Math.log10(value)) - 2)));
}

/** "more than 15,000", "less than 80% of the places staffed", or both. Null when no answer in the range breaks the plan. */
export function breakingAnswer(inputs: LabInputs, key: AskKey, holds: HoldInterval | null): string | null {
  const range = inputs.ranges[key];
  if (!holds || !couldBreak(holds, range)) return null;
  const limit = (side: "low" | "high") => limitText(key, holds[side], side, inputs.plan.costPerPerson);
  const less = key === "eligible" ? "fewer" : "less";
  const unit = key === "delivery" ? " of the places staffed" : "";
  // Counts of people are rounded to three figures, so the line is only about there.
  const about = key === "eligible" ? "about " : "";
  const below = range.low < holds.low ? `${less} than ${about}${limit("low")}` : null;
  const above = range.high > holds.high ? `more than ${about}${limit("high")}` : null;
  return `${[below, above].filter(Boolean).join(" or ")}${unit}`;
}

/** What an answer would mean, fixed before it arrives. It always says that it leans on the other guesses. */
export function answerRule(inputs: LabInputs, key: AskKey, works: HoldInterval | null): { readonly text: string; readonly problem: ReturnType<typeof rangeProblem> } {
  const problem = rangeProblem(works, inputs.ranges[key]);
  if (!works || problem === "always-broken") return { problem: "always-broken", text: "If your other guesses are right, the plan breaks at every answer in your range." };
  if (problem === "none") return { problem, text: "If your other guesses are right, no answer in your range breaks the plan." };
  const limit = (side: "low" | "high") => limitText(key, works[side], side, inputs.plan.costPerPerson);
  const less = key === "eligible" ? "Fewer" : "Less", staffed = key === "delivery" ? " staffed" : "";
  const why = (part: HoldInterval["lowBreaks"]) => (part ? lowerFirst(BREAK_REASONS[part]) : "it breaks");
  if (problem === "high") return { problem, text: `If your other guesses are right, the plan can take up to ${limit("high")}${staffed}. More means ${why(works.highBreaks)}.` };
  if (problem === "low") return { problem, text: `If your other guesses are right, the plan needs at least ${limit("low")}${staffed}. ${less} means ${why(works.lowBreaks)}.` };
  return { problem, text: `If your other guesses are right, the plan holds from ${limit("low")} to ${limit("high")}${staffed}. ${less} means ${why(works.lowBreaks)}. More means ${why(works.highBreaks)}.` };
}

/** The effect of one answer on turnout, in one sentence. */
export function stopEffect(inputs: LabInputs, route: DecisionRoute, index: number): string {
  const { channel } = route.stops[index]!;
  const before = index === 0 ? route.start : route.stops[index - 1]!.channel;
  if (!channel.possible) return "After this answer the plan breaks at every level of turnout.";
  const fits = standing(channel, inputs.world.uptake);
  const text = bandText(channel.possible);
  if (fits === "out") return `The plan would then need ${text} turnout. Your best guess, ${percent(inputs.world.uptake)}, no longer fits.`;
  if (channel.sure && Math.abs(channel.sure.low - channel.possible.low) + Math.abs(channel.sure.high - channel.possible.high) < 1e-3) return `The plan then holds at ${text} turnout${index < route.stops.length - 1 ? ", whatever else you learn before starting" : ""}.`;
  if (!before.possible) return `The plan could then hold at ${text} turnout.`;
  return channel.sure
    ? `The plan could hold at ${text} turnout, and at ${bandText(channel.sure)} for certain.`
    : `The plan could hold at ${text} turnout, but at none for certain yet.`;
}

/**
 * The question, ready to send to whoever can answer it. It says what is assumed today and what the answer
 * would change, so the reply can be judged by a rule set before it arrived.
 */
export function questionText(inputs: LabInputs, key: AskKey): string {
  const { plan, world, ranges, promise } = inputs;
  const show = (value: number) => unknownValue(key, value, plan.costPerPerson);
  const rule = answerRule(inputs, key, holdInterval(plan, world, promise, key));
  const example = inputs.examples.ranges.includes(key);
  return [
    `Question for: ${UNKNOWN_OWNERS[key]}`,
    `We are planning a pilot with ${count(plan.places)} places over ${count(plan.months)} months. Before we start, we need to know:`,
    UNKNOWN_QUESTIONS[key],
    `Today we assume ${show(world[key])}, and think it could be anywhere from ${show(ranges[key].low)} to ${show(ranges[key].high)}.${example ? " That range is only an example." : ""}`,
    `What your answer would tell us: ${rule.text.replaceAll("your", "our")}`,
    `The plan holds if it can ${promiseSentence(promise)}.${inputs.examples.promise.length > 0 ? " Some or all of those terms are only examples." : ""}`,
    "Please send a lowest, a best and a highest figure, and say where they come from: your records, a similar program, or an estimate.",
    "This is a planning question. Please do not send names or any information about individual patients."
  ].join("\n\n");
}

/** For the log of what was learned. */
export function answerLog(inputs: LabInputs, state: LabState): { readonly key: AskKey; readonly text: string }[] {
  return state.answers.flatMap(answer => {
    if (answer.key === "uptake") return [];
    const show = (value: number) => (answer.key === "unitCost" ? money(answer.unit * value) : unknownValue(answer.key, value, inputs.plan.costPerPerson));
    return [{ key: answer.key, text: `${UNKNOWN_LABELS[answer.key]}: ${show(answer.before.low)} to ${show(answer.before.high)} became ${show(answer.after.low)} to ${show(answer.after.high)}, from ${BASIS_LABELS[answer.basis]} (${answer.on}).` }];
  });
}
