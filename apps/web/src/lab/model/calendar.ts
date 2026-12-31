/**
 * Month by month: a yearly total can say everyone fits while the calendar says people wait.
 *
 * A plain queue. People come forward each month, each place starts one person, and whoever is not
 * started waits for the next month, first come first served. Nobody gives up waiting and nobody needs
 * a second place; both are stated in the interface because both would change the result.
 *
 * Quantities are not rounded here, so results change smoothly with the inputs; the interface rounds.
 */

export type ArrivalPattern = "even" | "slow-start" | "early-rush";
export type StaffingPattern = "even" | "build-up" | "late-opening";

/** Per month: the share of all arrivals (summing to 1), and the share of the plan's places that open. */
export interface Timing { readonly arrive: readonly number[]; readonly open: readonly number[] }

export function arrivalShares(pattern: ArrivalPattern, months: number): number[] {
  const weights = Array.from({ length: months }, (_, index) =>
    pattern === "even" ? 1 : pattern === "slow-start" ? index + 1 : months - index);
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map(weight => weight / sum);
}

/** Fully open is an equal share each month. A build-up or late opening loses the early places for good. */
export function openingShares(pattern: StaffingPattern, months: number): number[] {
  return Array.from({ length: months }, (_, index) => {
    const open = pattern === "even" ? 1 : pattern === "late-opening" ? (index < 3 ? 0 : 1) : Math.min(1, (index + 1) / 4);
    return open / months;
  });
}

/** Null when both are even: then the calendar and the yearly total agree and the engine alone decides. */
export function planTiming(arrivals: ArrivalPattern, staffing: StaffingPattern, drawn: readonly number[] | null, months: number): Timing | null {
  if (arrivals === "even" && staffing === "even" && !drawn) return null;
  return { arrive: arrivalShares(arrivals, months), open: drawn ?? openingShares(staffing, months) };
}

/** People started by the end, for a yearly number of people and places spread over the months. */
export function startedInTime(people: number, places: number, timing: Timing): number {
  let waiting = 0, started = 0;
  for (let month = 0; month < timing.arrive.length; month++) {
    waiting += people * timing.arrive[month]!;
    const starts = Math.min(waiting, places * (timing.open[month] ?? 0));
    waiting -= starts;
    started += starts;
  }
  return started;
}

export interface CalendarMonth {
  readonly month: number;
  readonly arrive: number;
  readonly places: number;
  readonly started: number;
  readonly waiting: number;
  readonly unused: number;
}

export interface CalendarResult {
  readonly months: readonly CalendarMonth[];
  readonly started: number;
  readonly totalPlaces: number;
  readonly totalArrivals: number;
  readonly stillWaiting: number;
  readonly unused: number;
  readonly longestLine: { readonly month: number; readonly people: number };
  /** Longest wait, in months, among people who are started within the calendar. */
  readonly longestWait: number;
}

/** Less than half a person is rounding, not a line. */
const NOBODY = 0.5;

export function runCalendar(arrivals: readonly number[], places: readonly number[]): CalendarResult {
  let waiting = 0;
  const months = arrivals.map((arrive, index): CalendarMonth => {
    const available = Math.max(0, places[index] ?? 0);
    const started = Math.min(waiting + arrive, available);
    waiting = Math.max(0, waiting + arrive - started);
    return { month: index + 1, arrive, places: available, started, waiting, unused: available - started };
  });
  const sum = (pick: (month: CalendarMonth) => number) => months.reduce((total, month) => total + pick(month), 0);
  const longest = months.reduce((best, month) => (month.waiting > best.waiting + 1e-6 ? month : best), months[0]!);

  // First come, first served: a month's last starter begins when the running total of starts reaches them.
  let longestWait = 0, arrived = 0, from = 0, startedBy = 0;
  const startedThrough = months.map(month => (startedBy += month.started));
  const everStarted = startedThrough[startedThrough.length - 1] ?? 0;
  months.forEach((month, index) => {
    const before = arrived;
    arrived += month.arrive;
    const last = Math.min(arrived, everStarted);
    if (last - before < NOBODY) return;
    while (startedThrough[from]! < last - NOBODY) from += 1;
    longestWait = Math.max(longestWait, from - index);
  });

  const still = waiting < NOBODY ? 0 : waiting;
  return {
    months,
    started: everStarted,
    totalPlaces: sum(month => month.places),
    totalArrivals: sum(month => month.arrive),
    stillWaiting: still,
    unused: sum(month => month.unused),
    longestLine: { month: longest?.month ?? 1, people: longest && longest.waiting >= NOBODY ? longest.waiting : 0 },
    longestWait
  };
}

/**
 * The smallest equal number of extra places in each month from `fromMonth` on that leaves nobody
 * waiting at the end. Null when even that cannot help because the people arrive in the last months.
 */
export function clearTheLine(arrivals: readonly number[], places: readonly number[], fromMonth: number): number[] | null {
  const withExtra = (extra: number) => places.map((value, index) => (index + 1 >= fromMonth ? value + extra : value));
  if (runCalendar(arrivals, places).stillWaiting === 0) return [...places];
  let low = 0, high = Math.ceil(arrivals.reduce((a, b) => a + b, 0)) + 1;
  if (runCalendar(arrivals, withExtra(high)).stillWaiting > 0) return null;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (runCalendar(arrivals, withExtra(middle)).stillWaiting === 0) high = middle; else low = middle;
  }
  return withExtra(high);
}
