import { formatPlanningCurrency, formatPlanningNumber } from "../data/planningNumberFormatting.ts";
import type { PlanPromise, PromisePart, UnknownKey } from "./model/plan.ts";

export const count = (value: number): string => formatPlanningNumber(Math.round(value));
export const people = (value: number): string => `${count(value)} ${Math.round(value) === 1 ? "person" : "people"}`;
export const money = (value: number): string => formatPlanningCurrency(value);
export const plural = (value: number, one: string, many = `${one}s`): string => `${count(value)} ${value === 1 ? one : many}`;

/** Whole percent where that is exact enough, one decimal otherwise. */
export function percent(share: number): string {
  const value = share * 100;
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`;
}

export const points = (share: number): string => {
  const value = Math.round(share * 100);
  return `${value} ${value === 1 ? "point" : "points"}`;
};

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
  maxTurnedAway: "Too many turned away",
  maxCostPerPerson: "Too expensive per person",
  maxBudget: "Over budget"
};

export function promisePartText(part: PromisePart, value: number): string {
  switch (part) {
    case "minPeople": return `serve at least ${people(value)}`;
    case "maxTurnedAway": return value === 0 ? "turn nobody away" : `turn away no more than ${percent(value)}`;
    case "maxCostPerPerson": return `spend no more than ${money(value)} per person served`;
    case "maxBudget": return `spend no more than ${money(value)} in total`;
  }
}

export function joinWords(parts: readonly string[]): string {
  if (parts.length < 2) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

export function promiseSentence(promise: PlanPromise): string {
  const parts = (Object.keys(promise) as PromisePart[])
    .flatMap(part => { const value = promise[part]; return value === null ? [] : [promisePartText(part, value)]; });
  return parts.length === 0 ? "No promise set" : joinWords(parts);
}
