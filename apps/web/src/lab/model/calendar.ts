/**
 * Month by month: a yearly total can say everyone fits while the calendar says people wait.
 *
 * A plain queue. People come forward each month, each place starts one person, and whoever is not
 * started waits for the next month, first come first served. Nobody gives up waiting and nobody needs
 * a second place; both are stated in the interface because both would change the result.
 */

export type ArrivalPattern = "even" | "slow-start" | "early-rush";
export type StaffingPattern = "even" | "build-up" | "late-opening";

const cumulativeRound = (shares: readonly number[], total: number): number[] => {
  const sum = shares.reduce((a, b) => a + b, 0);
  if (sum <= 0) return shares.map(() => 0);
  let running = 0, assigned = 0;
  return shares.map(share => {
    running += share;
    const target = Math.round((total * running) / sum);
    const value = target - assigned;
    assigned = target;
    return value;
  });
};

export function arrivalShares(pattern: ArrivalPattern, months: number): number[] {
  return Array.from({ length: months }, (_, index) =>
    pattern === "even" ? 1 : pattern === "slow-start" ? index + 1 : months - index);
}

export function arrivalsByMonth(pattern: ArrivalPattern, total: number, months: number): number[] {
  return cumulativeRound(arrivalShares(pattern, months), total);
}

/** Places per month at full staffing are the yearly places spread evenly; ramps lose the early ones. */
export function placesByMonth(pattern: StaffingPattern, total: number, months: number): number[] {
  const even = cumulativeRound(Array.from({ length: months }, () => 1), total);
  if (pattern === "even") return even;
  return even.map((value, index) => {
    if (pattern === "late-opening") return index < 3 ? 0 : value;
    return Math.round(value * Math.min(1, (index + 1) / 4));
  });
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

export function runCalendar(arrivals: readonly number[], places: readonly number[]): CalendarResult {
  let waiting = 0;
  const months = arrivals.map((arrive, index): CalendarMonth => {
    const available = Math.max(0, Math.round(places[index] ?? 0));
    const started = Math.min(waiting + arrive, available);
    waiting = waiting + arrive - started;
    return { month: index + 1, arrive, places: available, started, waiting, unused: available - started };
  });
  const sum = (pick: (month: CalendarMonth) => number) => months.reduce((total, month) => total + pick(month), 0);
  const longest = months.reduce((best, month) => (month.waiting > best.waiting ? month : best), months[0]!);

  // First come, first served: the last person to arrive in a month starts when the running total of
  // starts reaches the running total of arrivals.
  let longestWait = 0, arrived = 0, from = 0, startedBy = 0;
  const startedThrough = months.map(month => (startedBy += month.started));
  months.forEach((month, index) => {
    const before = arrived;
    arrived += month.arrive;
    if (arrived === before) return;
    // The latest-started person of this month's arrivals who does start.
    const last = Math.min(arrived, startedThrough[startedThrough.length - 1]!);
    if (last <= before) return;
    while (startedThrough[from]! < last) from += 1;
    longestWait = Math.max(longestWait, from - index);
  });

  return {
    months,
    started: sum(month => month.started),
    totalPlaces: sum(month => month.places),
    totalArrivals: sum(month => month.arrive),
    stillWaiting: waiting,
    unused: sum(month => month.unused),
    longestLine: { month: longest?.month ?? 1, people: longest?.waiting ?? 0 },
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
  let low = 0, high = Math.max(1, arrivals.reduce((a, b) => a + b, 0));
  if (runCalendar(arrivals, withExtra(high)).stillWaiting > 0) return null;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (runCalendar(arrivals, withExtra(middle)).stillWaiting === 0) high = middle; else low = middle;
  }
  return withExtra(high);
}
