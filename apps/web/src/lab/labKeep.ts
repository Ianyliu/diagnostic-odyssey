import type { Answer, ExampleKey, LabState } from "./labStore.ts";
import type { ArrivalPattern, StaffingPattern } from "./model/calendar.ts";
import { DOMAINS } from "./model/limits.ts";
import { UNKNOWN_KEYS, labInputProblem, type PlanPromise, type Range, type UnknownKey } from "./model/plan.ts";

/**
 * Answers can take days to come back, and the workspace is cleared when its tab closes. This keeps one plan
 * and its answers on this device, only when the analyst asks for it, and never opens it by itself.
 *
 * What is read back is treated as untrusted: anything unexpected means nothing is opened.
 */

export const KEEP_KEY = "diagnostic-odyssey.lab-plan.v1";

const EXAMPLES: readonly ExampleKey[] = [...UNKNOWN_KEYS, "promise", "running", "opening", "arrivals", "learning"];
const ARRIVALS: readonly ArrivalPattern[] = ["even", "slow-start", "early-rush"];
const STAFFING: readonly StaffingPattern[] = ["even", "build-up", "late-opening"];
const BASES: readonly Answer["basis"][] = ["estimate", "similar", "records"];

export type KeptState = Pick<LabState, "edit" | "ranges" | "promise" | "kept" | "answers" | "arrivals" | "staffing" | "drawn" | "drawnFrom" | "coreShare">;
export interface KeptPlan { readonly on: string; readonly state: KeptState }

export function writeKept(state: LabState, on: string): string {
  const { edit, ranges, promise, kept, answers, arrivals, staffing, drawn, drawnFrom, coreShare } = state;
  return JSON.stringify({ version: 1, on, state: { edit, ranges, promise, kept, answers, arrivals, staffing, drawn, drawnFrom, coreShare } });
}

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);
const amount = (value: unknown, most = 1e12): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= most;
const isRange = (key: UnknownKey, value: unknown): value is Range => isFields(value) && amount(value.low, DOMAINS[key].high) && amount(value.high, DOMAINS[key].high) && value.low <= value.high;
const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
const isUnknown = (value: unknown): value is UnknownKey => (UNKNOWN_KEYS as readonly unknown[]).includes(value);
const oneOf = <T,>(list: readonly T[], value: unknown): value is T => (list as readonly unknown[]).includes(value);

function isAnswer(value: unknown): value is Answer {
  return isFields(value) && isUnknown(value.key) && oneOf(BASES, value.basis) && isDay(value.on) && isRange(value.key, value.before) && isRange(value.key, value.after)
    && amount(value.unit) && typeof value.breaksBefore === "boolean" && typeof value.breaksAfter === "boolean" && amount(value.wrongBefore, 1) && amount(value.wrongAfter, 1);
}

function isPromise(value: unknown): value is PlanPromise {
  return isFields(value) && (["minPeople", "maxCostPerPerson", "maxBudget"] as const).every(part => value[part] === null || amount(value[part]))
    && (value.maxLeft === null || amount(value.maxLeft, 1));
}

function readEdit(value: unknown): LabState["edit"] | undefined {
  if (!isFields(value) || !isFields(value.plan) || !isFields(value.world) || typeof value.base !== "string" || value.base.length > 200) return undefined;
  const { places, fixedCost, costPerPerson, months, core, rate } = value.plan;
  const { eligible, uptake, delivery, unitCost } = value.world;
  if (![places, fixedCost, costPerPerson, months, core, rate, eligible, unitCost].every(item => amount(item)) || !amount(uptake, 1) || !amount(delivery, 2)) return undefined;
  const plan = { places, fixedCost, costPerPerson, months, core, rate } as NonNullable<LabState["edit"]>["plan"];
  const world = { eligible, uptake, delivery, unitCost } as NonNullable<LabState["edit"]>["world"];
  return labInputProblem({ ...plan, name: "", timing: null }, world) === null ? { plan, world, base: value.base } : undefined;
}

export function readKept(text: string | null): KeptPlan | null {
  if (text === null || text.length > 20_000) return null;
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return null; }
  if (!isFields(parsed) || parsed.version !== 1 || !isDay(parsed.on) || !isFields(parsed.state)) return null;
  const { ranges, promise, kept, answers, arrivals, staffing, drawn, drawnFrom, coreShare } = parsed.state;
  const edit = readEdit(parsed.state.edit);
  if (edit === undefined || !isPromise(promise) || !oneOf(ARRIVALS, arrivals) || !oneOf(STAFFING, staffing)) return null;
  if (!isFields(ranges) || !Object.entries(ranges).every(([key, range]) => isUnknown(key) && isRange(key, range))) return null;
  if (!Array.isArray(kept) || !kept.every(item => oneOf(EXAMPLES, item))) return null;
  if (!Array.isArray(answers) || answers.length > UNKNOWN_KEYS.length || !answers.every(isAnswer)) return null;
  if (new Set(answers.map(answer => answer.key)).size !== answers.length) return null;
  // An answer without the range it left behind would claim a source for a number that is still an example.
  if (!answers.every(answer => ranges[answer.key] !== undefined)) return null;
  if (drawn !== null && !(Array.isArray(drawn) && drawn.length > 0 && drawn.length <= 60 && drawn.every(share => amount(share, 1)))) return null;
  if (drawnFrom !== null && !amount(drawnFrom, 1e8)) return null;
  if (coreShare !== null && !amount(coreShare, 1)) return null;
  return {
    on: parsed.on,
    state: { edit, ranges: ranges as KeptState["ranges"], promise, kept: [...new Set(kept)], answers, arrivals, staffing, drawn, drawnFrom, coreShare }
  };
}

/** Storage can be missing, blocked or full. Every one of those means "not kept", never an error. */
export const keptPlans = {
  read(): KeptPlan | null {
    try { return readKept(window.localStorage.getItem(KEEP_KEY)); } catch { return null; }
  },
  keep(state: LabState, on: string): boolean {
    try { window.localStorage.setItem(KEEP_KEY, writeKept(state, on)); return true; } catch { return false; }
  },
  forget(): boolean {
    try { window.localStorage.removeItem(KEEP_KEY); return true; } catch { return false; }
  }
};
