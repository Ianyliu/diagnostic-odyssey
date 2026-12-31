import { rangeProblem } from "./answers.ts";
import {
  BASIS_LABELS, BREAK_REASONS, UNKNOWN_CLAUSES, UNKNOWN_LABELS, UNKNOWN_OWNERS, UNKNOWN_QUESTIONS,
  count, lowerFirst, money, percent, promiseSentence, unknownValue
} from "./format.ts";
import type { LabInputs, LabState } from "./labStore.ts";
import { holdInterval, type HoldInterval } from "./model/limits.ts";
import { brokenParts, evaluate } from "./model/plan.ts";
import { ASK_KEYS, askingOrder, decisionRoute, standing, type AskKey, type DecisionRoute, type GivenAnswer } from "./model/route.ts";

/** Plain words for the route to a decision, written from the same numbers the figure draws. */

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

/** The headline: what to do next, and why. */
export function routeAnswer(inputs: LabInputs, route: DecisionRoute): string {
  const { plan, world, ranges, promise } = inputs;
  const broken = brokenParts(evaluate(plan, world), promise);
  if (broken.length > 0) return `Change the plan first. Even if every best guess is right, it breaks: ${lowerFirst(BREAK_REASONS[broken[0]!])}.`;
  const now = route.stops.filter(stop => stop.answered).at(-1)?.channel ?? route.start;
  if (now.sure && now.sure.low <= ranges.uptake.low && now.sure.high >= ranges.uptake.high) return "Nothing you think possible breaks this plan. You have what you need to decide.";
  const next = route.stops.find(stop => !stop.answered && stop.matters);
  if (next) return `Find out ${UNKNOWN_CLAUSES[next.key]} first. Whatever the answer, it settles more than the others would.`;
  const { end } = route;
  if (!end) return "No level of turnout keeps the promise. Change the plan first.";
  return `Your questions are answered. The plan works if ${turnoutText(end)} come forward. Only starting settles that, so agree now when you will check.`;
}

export function turnoutText(hold: HoldInterval): string {
  if (hold.lowBreaks && hold.highBreaks) return `${percent(hold.low)} to ${percent(hold.high)} of eligible people`;
  if (hold.lowBreaks) return `at least ${percent(hold.low)} of eligible people`;
  return hold.highBreaks ? `no more than ${percent(hold.high)} of eligible people` : "any number of people";
}

/** A limit on people is rounded to three figures, always towards the safe side: 15,002 is no real number. */
export function limitText(key: AskKey, value: number, side: "low" | "high", costPerPerson: number): string {
  if (key !== "eligible" || value < 1000) return unknownValue(key, value, costPerPerson);
  const size = 10 ** (Math.floor(Math.log10(value)) - 2);
  return count((side === "high" ? Math.floor(value / size) : Math.ceil(value / size)) * size);
}

/** What was agreed before asking: which answers mean carry on, and which mean change the plan. */
export function answerRule(inputs: LabInputs, key: AskKey, works: HoldInterval | null): { readonly text: string; readonly problem: ReturnType<typeof rangeProblem> } {
  const limit = (side: "low" | "high") => limitText(key, works![side], side, inputs.plan.costPerPerson);
  const less = key === "eligible" ? "fewer" : "less", Less = key === "eligible" ? "Fewer" : "Less";
  const problem = rangeProblem(works, inputs.ranges[key]);
  if (!works || problem === "always-broken") return { problem: "always-broken", text: "No answer in your range keeps the promise, with the rest at your best guess." };
  const why = (part: HoldInterval["lowBreaks"]) => (part ? lowerFirst(BREAK_REASONS[part]) : "it breaks");
  if (problem === "none") return { problem, text: "Any answer in your range works, with the rest at your best guess." };
  if (problem === "high") return { problem, text: `${limit("high")} or ${less}: carry on. More: change the plan, because it means ${why(works.highBreaks)}.` };
  if (problem === "low") return { problem, text: `${limit("low")} or more: carry on. ${Less}: change the plan, because it means ${why(works.lowBreaks)}.` };
  return { problem, text: `${limit("low")} to ${limit("high")}: carry on. ${Less} means ${why(works.lowBreaks)}, more means ${why(works.highBreaks)}.` };
}

/** The effect of one answer on turnout, in one sentence. */
export function stopEffect(inputs: LabInputs, route: DecisionRoute, index: number): string {
  const { channel } = route.stops[index]!;
  const before = index === 0 ? route.start : route.stops[index - 1]!.channel;
  if (!channel.possible) return "No level of turnout would work after this answer.";
  const fits = standing(channel, inputs.world.uptake);
  const text = `${percent(channel.possible.low)} to ${percent(channel.possible.high)}`;
  if (fits === "out") return `Turnout would have to be ${text}. Your best guess, ${percent(inputs.world.uptake)}, no longer fits.`;
  if (channel.sure && Math.abs(channel.sure.low - channel.possible.low) + Math.abs(channel.sure.high - channel.possible.high) < 1e-3) return `The plan then works at ${text} turnout${index < route.stops.length - 1 ? ", whatever else you learn before starting" : ""}.`;
  if (!before.possible) return `The plan could then work at ${text} turnout.`;
  return channel.sure
    ? `Turnout of ${text} could still work, and ${percent(channel.sure.low)} to ${percent(channel.sure.high)} works for certain.`
    : `Turnout of ${text} could still work, but none for certain yet.`;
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
    `What we agreed to do with your answer: ${rule.text}`,
    `This follows from what the pilot has to do: ${promiseSentence(promise)}.`,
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
