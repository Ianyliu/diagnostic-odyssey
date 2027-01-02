import { RECORD_KINDS, type LooseRecord, type RecordKind } from "./records.ts";

/**
 * Where each record's line runs. Two compositions, one rule: a line starts where its record lies, never
 * merges with another, and ends at the Planning Brief.
 *
 * `confluence` keeps the three intersecting curves of 24 November 2026. `voyage` keeps the climbing route
 * of 23 November: each kind of evidence joins it at its own stage, so the route grows as it goes.
 */

export interface Point { readonly x: number; readonly y: number }
export interface Strand { readonly record: LooseRecord; readonly points: readonly Point[] }
export interface Composition {
  readonly width: number;
  readonly height: number;
  /** Lines run down the page instead of across it. */
  readonly down: boolean;
  readonly strands: readonly Strand[];
}

/** The same scatter on every visit: these are places on a page, not random data. */
function scatter(seed: number): () => number {
  let state = seed;
  return () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
}

/** Place `index` of `count` across a band of this thickness, centred on zero. */
const across = (index: number, count: number, thickness: number) => (count < 2 ? 0 : (index / (count - 1) - 0.5) * thickness);

type Lane = { readonly at: number; readonly thick: number };
type Station = { readonly x: number; readonly lanes: Readonly<Record<RecordKind, Lane>> };

const lanes = (national: [number, number], local: [number, number], assumed: [number, number], missing: [number, number]): Readonly<Record<RecordKind, Lane>> => ({
  national: { at: national[0], thick: national[1] }, local: { at: local[0], thick: local[1] },
  assumed: { at: assumed[0], thick: assumed[1] }, missing: { at: missing[0], thick: missing[1] }
});

/** National and local cross and cross back, as they did in November; a negative thickness turns the ribbon over. */
const WEAVE: readonly Station[] = [
  { x: 330, lanes: lanes([62, 44], [142, 52], [206, 30], [250, 18]) },
  { x: 570, lanes: lanes([158, -20], [92, -24], [176, -18], [226, 14]) },
  { x: 810, lanes: lanes([66, 46], [150, 54], [206, 30], [248, 18]) },
  { x: 1052, lanes: lanes([68, 50], [135, 62], [192, 32], [228, 18]) }
];
const NARROW_WEAVE: readonly Station[] = [
  { x: 92, lanes: lanes([40, 30], [98, 38], [146, 22], [178, 14]) },
  { x: 160, lanes: lanes([108, -14], [64, -18], [124, -14], [160, 10]) },
  { x: 228, lanes: lanes([44, 30], [104, 38], [146, 22], [176, 14]) },
  { x: 292, lanes: lanes([46, 34], [93, 42], [134, 22], [160, 12]) }
];

const ofKind = (records: readonly LooseRecord[], kind: RecordKind) => records.filter(record => record.kind === kind);

export function confluence(records: readonly LooseRecord[], narrow: boolean): Composition {
  const stations = narrow ? NARROW_WEAVE : WEAVE;
  const width = narrow ? 360 : 1240, height = narrow ? 206 : 300;
  const next = scatter(20261124);
  const strands = RECORD_KINDS.flatMap(kind => {
    const members = ofKind(records, kind);
    return members.map((record, index): Strand => {
      // Every kind is scattered over the whole height: before it is sorted, evidence does not say what it is.
      const start = narrow ? { x: 4 + next() * 48, y: 10 + next() * 186 } : { x: -70 + next() * 300, y: 12 + next() * 276 };
      return { record, points: [start, ...stations.map(({ x, lanes: at }) => ({ x, y: at[kind].at + across(index, members.length, at[kind].thick) }))] };
    });
  });
  return { width, height, down: false, strands };
}

/** The route's own stops. Each kind of record joins at the stage that gathers it. */
export const VOYAGE_STOPS: readonly { readonly kind: RecordKind | null; readonly label: string; readonly to: string; readonly wide: Point; readonly narrow: Point }[] = [
  { kind: "national", label: "Burden", to: "/burden", wide: { x: 140, y: 268 }, narrow: { x: 74, y: 62 } },
  { kind: "local", label: "Local context", to: "/local-context", wide: { x: 425, y: 186 }, narrow: { x: 92, y: 168 } },
  { kind: "assumed", label: "Strategy Lab", to: "/pilot", wide: { x: 705, y: 206 }, narrow: { x: 70, y: 274 } },
  { kind: "missing", label: "Data requests", to: "/data-requests", wide: { x: 915, y: 146 }, narrow: { x: 94, y: 374 } },
  { kind: null, label: "Planning Brief", to: "/brief", wide: { x: 1108, y: 78 }, narrow: { x: 78, y: 470 } }
];

/** Where the loose records of each kind lie, as a box: left, top, width, height. */
const LOOSE: Readonly<Record<RecordKind, { readonly wide: readonly [number, number, number, number]; readonly narrow: readonly [number, number, number, number] }>> = {
  national: { wide: [-190, 96, 250, 250], narrow: [6, 2, 140, 22] },
  local: { wide: [306, 276, 98, 76], narrow: [4, 88, 40, 50] },
  assumed: { wide: [560, 282, 104, 66], narrow: [4, 200, 34, 44] },
  missing: { wide: [852, 250, 52, 84], narrow: [6, 304, 38, 40] }
};

/** How far from the middle of the route each line runs once `here` kinds have joined. Kinds keep a gap between them. */
function cable(ordered: readonly LooseRecord[], joined: readonly RecordKind[], spacing: number, apart: number): ReadonlyMap<string, number> {
  const lines = ordered.filter(record => joined.includes(record.kind));
  let at = 0, before: RecordKind | null = null;
  const places = lines.map(record => { at += before === null ? 0 : before === record.kind ? spacing * (record.kind === "assumed" || record.kind === "missing" ? 3 : 1) : apart; before = record.kind; return at; });
  return new Map(lines.map((record, index) => [record.id, places[index]! - at / 2]));
}

export function voyage(records: readonly LooseRecord[], narrow: boolean): Composition {
  const next = scatter(20261123), spacing = narrow ? 0.5 : 1.2, apart = narrow ? 4 : 8, side = narrow ? "narrow" : "wide";
  const ordered = RECORD_KINDS.flatMap(kind => ofKind(records, kind));
  const gathered = VOYAGE_STOPS.map((_, stop) => cable(ordered, VOYAGE_STOPS.slice(0, stop + 1).flatMap(item => item.kind ?? []), spacing, apart));
  const strands = ordered.map((record): Strand => {
    const box = LOOSE[record.kind][side], first = VOYAGE_STOPS.findIndex(stop => stop.kind === record.kind);
    const start = { x: box[0] + next() * box[2], y: box[1] + next() * box[3] };
    const along = VOYAGE_STOPS.slice(first).map((stop, index) => {
      const shift = gathered[first + index]!.get(record.id) ?? 0;
      // On a phone the loose records lie to the left, so the last to join runs on the left and crosses nothing.
      return narrow ? { x: stop.narrow.x - shift, y: stop.narrow.y } : { x: stop.wide.x, y: stop.wide.y + shift };
    });
    return { record, points: [start, ...along] };
  });
  return { width: narrow ? 360 : 1240, height: narrow ? 520 : 362, down: narrow, strands };
}

/** The middle of each kind's lines where they join the route, or where they reach the page. */
export function voyageLanes(composition: Composition, at: "join" | "end"): ReadonlyMap<RecordKind, Point> {
  return new Map(RECORD_KINDS.flatMap(kind => {
    const ends = composition.strands.filter(strand => strand.record.kind === kind).map(strand => strand.points.at(at === "end" ? -1 : 1)!);
    return ends.length === 0 ? [] : [[kind, { x: ends.reduce((sum, end) => sum + end.x, 0) / ends.length, y: ends.reduce((sum, end) => sum + end.y, 0) / ends.length }] as const];
  }));
}

const round = (value: number) => Math.round(value * 10) / 10;

/** Smooth, and level at every station, so neighbours stay side by side. */
export function strandPath(points: readonly Point[], down: boolean): string {
  const [start, ...rest] = points;
  if (!start) return "";
  let from = start, path = `M${round(from.x)} ${round(from.y)}`;
  for (const to of rest) {
    const half = down ? (from.y + to.y) / 2 : (from.x + to.x) / 2;
    path += down ? `C${round(from.x)} ${round(half)} ${round(to.x)} ${round(half)} ${round(to.x)} ${round(to.y)}` : `C${round(half)} ${round(from.y)} ${round(half)} ${round(to.y)} ${round(to.x)} ${round(to.y)}`;
    from = to;
  }
  return path;
}

/** The record whose line passes closest to a point, or null when none is near. */
export function nearestStrand({ strands, down }: Composition, at: Point, within: number): LooseRecord | null {
  let best: LooseRecord | null = null, least = within;
  for (const { record, points } of strands) {
    for (let index = 1; index < points.length; index++) {
      const a = points[index - 1]!, b = points[index]!;
      for (let step = 0; step <= 14; step++) {
        const t = step / 14, u = 1 - t;
        // The same curve as strandPath: both handles lie halfway along.
        const along = (p: number, q: number) => u * u * u * p + 3 * u * u * t * ((p + q) / 2) + 3 * u * t * t * ((p + q) / 2) + t * t * t * q;
        const side = (p: number, q: number) => (u * u * u + 3 * u * u * t) * p + (3 * u * t * t + t * t * t) * q;
        const x = down ? side(a.x, b.x) : along(a.x, b.x), y = down ? along(a.y, b.y) : side(a.y, b.y);
        const distance = Math.hypot(x - at.x, y - at.y);
        if (distance < least) { least = distance; best = record; }
      }
    }
  }
  return best;
}
