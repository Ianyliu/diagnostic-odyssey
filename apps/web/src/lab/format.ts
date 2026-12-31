import { formatPlanningCurrency, formatPlanningNumber } from "../data/planningNumberFormatting.ts";
import type { Basis } from "./labStore.ts";
import type { ArrivalPattern, StaffingPattern } from "./model/calendar.ts";
import type { PlanPromise, PromisePart, UnknownKey } from "./model/plan.ts";

export const count = (value: number): string => formatPlanningNumber(Math.round(value));
export const people = (value: number): string => `${count(value)} ${Math.round(value) === 1 ? "person" : "people"}`;
export const money = (value: number): string => formatPlanningCurrency(value);
export const plural = (value: number, one: string, many = `${one}s`): string => `${count(value)} ${value === 1 ? one : many}`;
export const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);
export const upperFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** Whole percent where that is exact enough, one decimal otherwise. */
export function percent(share: number): string {
  const rounded = Math.round(share * 1000) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`;
}

/** Limits are rounded towards the safe side: a plan that breaks at 31.25% must not be said to hold at 31.3%. */
export const percentUp = (share: number): string => percent(Math.ceil(share * 1000 - 1e-6) / 1000);
export const percentDown = (share: number): string => percent(Math.floor(share * 1000 + 1e-6) / 1000);

/** Both ends of a band, rounded inwards, with as many decimals as it takes for a narrow one to survive that. */
export function bandEnds({ low, high }: { readonly low: number; readonly high: number }): { readonly low: string; readonly high: string } {
  for (let decimals = 1; decimals <= 6; decimals++) {
    const unit = 10 ** (decimals + 2);
    const from = Math.ceil(low * unit - 1e-6) / unit, to = Math.floor(high * unit + 1e-6) / unit;
    if (from <= to) return { low: `${Number((from * 100).toFixed(decimals))}%`, high: `${Number((to * 100).toFixed(decimals))}%` };
  }
  return { low: percent(low), high: percent(high) };
}

export const points = (share: number): string => plural(Math.round(share * 100), "point");

export const UNKNOWN_LABELS: Readonly<Record<UnknownKey, string>> = {
  uptake: "Share who come forward",
  eligible: "People eligible",
  delivery: "Places actually staffed",
  unitCost: "Cost per person"
};

export const UNKNOWN_QUESTIONS: Readonly<Record<UnknownKey, string>> = {
  uptake: "What share of eligible people will come forward?",
  eligible: "How many people are eligible?",
  delivery: "How many of the planned places can really be staffed?",
  unitCost: "What will each person really cost?"
};

/** The same, inside a sentence: "Find out …". */
export const UNKNOWN_CLAUSES: Readonly<Record<UnknownKey, string>> = {
  uptake: "how many will come forward",
  eligible: "how many people are eligible",
  delivery: "how many places can be staffed",
  unitCost: "what each person will cost"
};

/** For labels on a figure. */
export const UNKNOWN_SHORT: Readonly<Record<UnknownKey, string>> = {
  uptake: "Turnout", eligible: "People eligible", delivery: "Places staffed", unitCost: "Cost per person"
};

/** Turnout can be narrowed down before a pilot, but only running it settles it. The rest can be found out. */
export function askFor(keys: readonly UnknownKey[], word: "and" | "or"): string {
  const settle = keys.filter(key => key !== "uptake").map(key => UNKNOWN_CLAUSES[key]);
  return joinWords([
    ...(keys.includes("uptake") ? [`narrow down ${UNKNOWN_CLAUSES.uptake}`] : []),
    ...(settle.length > 0 ? [`find out ${joinWords(settle, word)}`] : [])
  ], word);
}

export const OPENING_LABELS: Readonly<Record<StaffingPattern, string>> = {
  even: "All open from day one", "build-up": "Built up over four months", "late-opening": "Opened in month four"
};
export const ARRIVAL_LABELS: Readonly<Record<ArrivalPattern, string>> = {
  even: "Evenly", "slow-start": "Slowly at first", "early-rush": "Mostly early"
};

/** Who could answer. These are roles to ask, not confirmed data sources. */
export const UNKNOWN_OWNERS: Readonly<Record<UnknownKey, string>> = {
  uptake: "Outreach partners or a similar local program",
  eligible: "The health system or payer that can count the group",
  delivery: "Program operations or the clinics providing staff",
  unitCost: "The program’s finance lead"
};

/** The ready-made data request that covers an unknown, where the application has one. */
export const UNKNOWN_REQUEST_FIELD: Readonly<Partial<Record<UnknownKey, "reach" | "capacity">>> = {
  uptake: "reach",
  delivery: "capacity"
};

export const BASIS_LABELS: Readonly<Record<Basis, string>> = {
  guess: "a guess",
  estimate: "an estimate from people who would know",
  similar: "results from a similar program",
  records: "a count from our own records"
};

/** With a cost per person, `unitCost` reads as dollars; without one it reads as a change from plan. */
export function unknownValue(key: UnknownKey, value: number, costPerPerson: number | null = null): string {
  if (key === "eligible") return count(value);
  if (key === "unitCost") {
    if (costPerPerson !== null) return money(costPerPerson * value);
    const change = Math.round((value - 1) * 100);
    return change === 0 ? "as planned" : `${change > 0 ? "+" : "−"}${Math.abs(change)}%`;
  }
  return percent(value);
}

export const BREAK_REASONS: Readonly<Record<PromisePart, string>> = {
  minPeople: "Too few people served",
  maxLeft: "Too many left without a place",
  maxCostPerPerson: "Too expensive per person",
  maxBudget: "Over budget"
};

export const PROMISE_LABELS: Readonly<Record<PromisePart, string>> = {
  minPeople: "Serve at least", maxLeft: "Leave without a place", maxCostPerPerson: "Cost per person served", maxBudget: "Total cost"
};

export function promisePartText(part: PromisePart, value: number): string {
  switch (part) {
    case "minPeople": return `serve at least ${people(value)}`;
    case "maxLeft": return value === 0 ? "leave nobody without a place" : `leave no more than ${percent(value)} without a place`;
    case "maxCostPerPerson": return `spend no more than ${money(value)} per person served`;
    case "maxBudget": return `spend no more than ${money(value)} in total`;
  }
}

export function joinWords(parts: readonly string[], word = "and"): string {
  if (parts.length < 2) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} ${word} ${parts[parts.length - 1]}`;
}

export function promiseSentence(promise: PlanPromise): string {
  const parts = (Object.keys(promise) as PromisePart[])
    .flatMap(part => { const value = promise[part]; return value === null ? [] : [promisePartText(part, value)]; });
  return parts.length === 0 ? "nothing yet" : joinWords(parts);
}
