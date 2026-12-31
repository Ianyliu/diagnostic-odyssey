import { BREAK_REASONS, count, joinWords, money, percent, unknownValue } from "./format.ts";
import { inputSignature, type Agreed, type ChallengeRound, type Condition, type Game, type LabInputs } from "./labStore.ts";
import { findAttack, roundCondition, type Attack, type GameState, type Reply, type ReplyKind } from "./model/challenge.ts";
import { holdInterval } from "./model/limits.ts";
import type { PlanPromise, PromisePart, Ranges, UnknownKey } from "./model/plan.ts";

/** The words and bookkeeping of the challenge, apart from how it is drawn. */

export const AT_ONCE = ["nothing", "one thing", "two things at once", "three things at once", "four things at once"] as const;

export function newGame(inputs: LabInputs, level: number): Game {
  return {
    signature: inputSignature(inputs), rounds: [], level,
    state: { plan: inputs.plan, world: inputs.world, ranges: inputs.ranges, promise: inputs.promise, accepted: [] }
  };
}

export function playRound(game: Game, attack: Attack, reply: Reply): Game {
  const round: ChallengeRound = { attack, reply: reply.kind, before: reply.before, after: reply.after, unit: game.state.plan.costPerPerson, best: game.state.world, running: reply.next.plan.fixedCost };
  return { ...game, state: reply.next, rounds: [...game.rounds, round] };
}

/** "only 12.5% come forward and each person costs $351". "Only" is dropped when the unknown moved up. */
export function attackText(attack: Attack, best: GameState["world"], unit: number, at: "breaking" | "worst"): string {
  return joinWords(attack.keys.map(key => {
    const shown = unknownValue(key, attack[at][key], unit);
    const only = attack.worst[key] < best[key] ? "only " : "";
    if (key === "uptake") return `${only}${shown} come forward`;
    if (key === "eligible") return `${only}${shown} people are eligible`;
    if (key === "delivery") return `${only}${shown} of the places are staffed`;
    return `each person costs ${shown}`;
  }));
}

export function consequence(attack: Attack): string {
  const { outcome, part } = attack;
  switch (part) {
    case "minPeople": return `Only ${count(outcome.served)} people are served.`;
    case "maxLeft": return `${count(outcome.left)} of ${count(outcome.demand)} people are left without a place.`;
    case "maxCostPerPerson": return outcome.served === 0 ? "Money is spent and nobody is served." : `Each person served costs ${money(outcome.cost / outcome.served)}.`;
    case "maxBudget": return `The total comes to ${money(outcome.cost)}.`;
  }
}

function relaxedText(part: PromisePart, value: number): string {
  switch (part) {
    case "minPeople": return `Promise to serve only ${count(value)} people`;
    case "maxLeft": return `Allow up to ${percent(value)} to be left without a place`;
    case "maxCostPerPerson": return `Allow up to ${money(value)} per person served`;
    case "maxBudget": return `Allow up to ${money(value)} in total`;
  }
}

/** Something to confirm before starting: "at least 80% of the places can be staffed". */
export function conditionPhrase({ key, end, value }: Condition, unit: number): string {
  const amount = `${end === "low" ? "at least" : "at most"} ${unknownValue(key, value, unit)}`;
  switch (key) {
    case "uptake": return `${amount} of eligible people come forward`;
    case "eligible": return `${amount} people are eligible`;
    case "delivery": return `${amount} of the places can be staffed`;
    case "unitCost": return `each person costs ${amount}`;
  }
}

/** Something that can only be seen once the pilot runs: "turnout falls below 12.5%". */
export function watchPhrase({ end, value }: Condition): string {
  return `turnout is heading ${end === "low" ? "below" : "above"} ${percent(value)} of eligible people`;
}

type Answered = Pick<ChallengeRound, "attack" | "before" | "after" | "unit"> & { readonly reply: ReplyKind; readonly running: number };

export function replyText({ attack, reply, before, after, unit, running }: Answered): { readonly title: string; readonly detail: string } {
  const from = before ?? 0, to = after ?? 0;
  switch (reply) {
    case "add-places": return { title: `Plan ${count(to)} places`, detail: `${count(to - from)} more, and running cost becomes ${money(running)}` };
    case "cut-places": return { title: `Plan ${count(to)} places`, detail: `${count(from - to)} fewer, and running cost becomes ${money(running)}` };
    case "cut-running-cost": return { title: `Cut running cost to ${money(to)}`, detail: `${money(from - to)} less` };
    case "cut-unit-cost": return { title: `Cut cost per person to ${money(to)}`, detail: `${money(from - to)} less for each person` };
    case "relax-promise": return { title: "Promise less", detail: relaxedText(attack.part, to) };
    case "confirm-first": return { title: "Find out before you start", detail: `Start only once you know ${conditionPhrase(conditionOf(attack.keys[0]!, from, to), unit)}` };
    case "watch": return { title: "Watch for it", detail: `You can’t confirm this before you start. Review the plan if ${watchPhrase(conditionOf(attack.keys[0]!, from, to))}` };
    case "accept": return { title: "Accept the risk", detail: "Carry on and write it down" };
  }
}

const conditionOf = (key: UnknownKey, before: number, after: number): Condition => ({ key, end: after < before ? "high" : "low", value: after });

export function roundText(round: ChallengeRound): string {
  return `${BREAK_REASONS[round.attack.part]} if ${attackText(round.attack, round.best, round.unit, "breaking")}`;
}

/** The last limit set on each end of each unknown, either to confirm before starting or to watch for. */
export function conditionsFrom(rounds: readonly ChallengeRound[], kind: "confirm-first" | "watch"): Condition[] {
  const conditions = new Map<string, Condition>();
  for (const round of rounds) {
    const key = round.attack.keys[0];
    if (round.reply !== kind || !key || round.before === null || round.after === null) continue;
    const condition = conditionOf(key, round.before, round.after);
    conditions.set(`${key}:${condition.end}`, condition);
  }
  return [...conditions.values()];
}

/** The ranges as they were before any reply narrowed them inside the game. */
export function rangesBefore(game: Game): Ranges {
  let ranges = game.state.ranges;
  for (const round of [...game.rounds].reverse()) {
    const key = round.attack.keys[0];
    if ((round.reply !== "confirm-first" && round.reply !== "watch") || !key || round.before === null || round.after === null) continue;
    ranges = { ...ranges, [key]: { ...ranges[key], [conditionOf(key, round.before, round.after).end]: round.before } };
  }
  return ranges;
}

/** Identifies the rounds of a game, so a different game of the same length is not taken for the one kept. */
export function roundsKey(rounds: readonly ChallengeRound[]): string {
  return rounds.map(round => [round.attack.part, round.attack.keys.join("+"), round.reply, round.after].join(":")).join("|");
}

/** What the result still depends on, so it is never read as better than it is. */
export function reliesOn({ conditions, watch, acceptedRisks }: Pick<Agreed, "conditions" | "watch" | "acceptedRisks">): string[] {
  return [
    ...(conditions.length > 0 ? ["what is still to be confirmed turns out well"] : []),
    ...(watch.length > 0 ? ["turnout stays inside the limits"] : []),
    ...(acceptedRisks.length > 0 ? ["the accepted risks do not happen"] : [])
  ];
}

/**
 * The limits a finished game leaves behind, worked out again for the plan it ended with. Adding places in
 * a later round moves a turnout limit set in an earlier one, and a limit the range no longer reaches is
 * not worth agreeing.
 */
export function finalLimits(game: Game, kind: "confirm-first" | "watch"): Condition[] {
  const { plan, world, promise } = game.state;
  const before = rangesBefore(game);
  return conditionsFrom(game.rounds, kind).flatMap(({ key, end }) => {
    // A risk that was accepted is not a limit to agree on, so leave its part of the promise out here.
    const accepted = game.state.accepted.filter(risk => risk.keys.length === 1 && risk.keys[0] === key).map(risk => risk.part);
    const asked = accepted.reduce<PlanPromise>((all, part) => ({ ...all, [part]: null }), promise);
    const hold = holdInterval(plan, world, asked, key);
    const limit = end === "low" ? (hold?.lowBreaks ? hold.low : null) : (hold?.highBreaks ? hold.high : null);
    if (limit === null || (end === "low" ? before[key].low >= limit : before[key].high <= limit)) return [];
    return [{ key, end, value: roundCondition(key, limit, end) }];
  });
}

/**
 * What the game settled, tied to the plan it was settled for. The analyst's ranges stay as wide as
 * they were: agreeing to find something out is not the same as knowing it.
 */
export function agreementFrom(game: Game): { readonly agreed: Agreed; readonly game: Game } {
  const { plan, world, promise, accepted } = game.state;
  const before = rangesBefore(game);
  const conditions = finalLimits(game, "confirm-first"), watch = finalLimits(game, "watch");
  const ranges = [...conditions, ...watch].reduce<Ranges>((all, { key, end, value }) => ({ ...all, [key]: { ...all[key], [end]: value } }), before);
  const next = findAttack({ ...game.state, ranges });
  const signature = inputSignature({ plan, world, promise, ranges: before });
  return {
    agreed: { signature, rounds: roundsKey(game.rounds), conditions, watch, acceptedRisks: accepted, takes: next ? next.keys.length : null },
    game: { ...game, signature }
  };
}

/** True when a later decision moved a limit that an earlier one set, so the page can say so. */
export function limitsMoved(game: Game): boolean {
  return (["confirm-first", "watch"] as const).some(kind => JSON.stringify(conditionsFrom(game.rounds, kind)) !== JSON.stringify(finalLimits(game, kind)));
}
