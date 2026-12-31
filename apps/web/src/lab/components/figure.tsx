import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import type { Range } from "../model/plan";

/** Draw at real pixels, so labels keep their size on a phone instead of shrinking with a viewBox. */
export function useWidth(initial = 720): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(initial);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWidth(Math.max(240, Math.floor(element.clientWidth)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

export function scale(domain: Range, from: number, to: number) {
  const span = domain.high - domain.low || 1;
  const forward = (value: number) => from + ((value - domain.low) / span) * (to - from);
  const back = (position: number) => domain.low + ((position - from) / (to - from || 1)) * span;
  return { at: (value: number) => Math.round(forward(value) * 10) / 10, back };
}

export function ticks(domain: Range, wanted: number): number[] {
  const rough = (domain.high - domain.low) / Math.max(1, wanted);
  if (!(rough > 0)) return [domain.low];
  const power = 10 ** Math.floor(Math.log10(rough));
  const size = [1, 2, 2.5, 5, 10].map(step => step * power).find(step => step >= rough) ?? rough;
  const result: number[] = [];
  for (let value = Math.ceil(domain.low / size - 1e-9) * size; value <= domain.high + size * 1e-6; value += size) result.push(Number(value.toPrecision(12)));
  return result;
}

interface HandleProps {
  readonly along: "x" | "y";
  readonly cx: number;
  readonly cy: number;
  readonly label: string;
  readonly valueText: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** Position in the figure, in pixels, to value. */
  readonly toValue: (position: number) => number;
  readonly onChange: (value: number) => void;
  readonly children: ReactNode;
  readonly className?: string;
}

/** A draggable mark that is also a keyboard slider. */
export function Handle({ along, cx, cy, label, valueText, value, min, max, step, toValue, onChange, children, className = "" }: HandleProps) {
  const commit = (next: number) => {
    const snapped = Math.round(Math.min(max, Math.max(min, next)) / step) * step;
    const clean = Number(Math.min(max, Math.max(min, snapped)).toPrecision(12));
    if (clean !== value) onChange(clean);
  };
  const onKeyDown = (event: KeyboardEvent<SVGGElement>) => {
    const big = step * 10;
    const moves: Record<string, number> = {
      ArrowRight: value + step, ArrowUp: value + step, ArrowLeft: value - step, ArrowDown: value - step,
      PageUp: value + big, PageDown: value - big, Home: min, End: max
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    commit(next);
  };
  const onPointerMove = (event: PointerEvent<SVGGElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
    if (!box) return;
    commit(toValue(along === "x" ? event.clientX - box.left : event.clientY - box.top));
  };
  return (
    <g
      className={`lab-handle is-${along} ${className}`}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-orientation={along === "x" ? "horizontal" : "vertical"}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      onKeyDown={onKeyDown}
      onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); event.currentTarget.focus(); }}
      onPointerMove={onPointerMove}
    >
      <circle className="lab-handle-hit" cx={cx} cy={cy} r={22} />
      {children}
    </g>
  );
}

/** Diagonal hatching, the site's existing sign for "does not fit". Each figure needs its own id. */
export function Hatch({ id, className }: { id: string; className: string }) {
  return (
    <pattern id={id} width={7} height={7} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line className={className} x1={0} y1={0} x2={0} y2={7} strokeWidth={2.5} />
    </pattern>
  );
}
