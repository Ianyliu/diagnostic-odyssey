/** Router state that asks the Brief page to return focus to its Present control. */
export const BOARDROOM_RETURN_STATE = { boardroomReturn: true } as const;

export function isBoardroomReturn(state: unknown): boolean {
  return typeof state === "object" && state !== null && (state as { boardroomReturn?: unknown }).boardroomReturn === true;
}

export type BoardroomKeyAction =
  | "next" | "previous" | "first" | "last" | "fullscreen" | "overview" | "help" | "lens" | "exit";

export interface BoardroomKeyEvent {
  readonly key: string;
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
}

/**
 * Map a key press to a boardroom action. Presentation clickers send PageUp and PageDown. Keys
 * held with Ctrl, Cmd or Alt are left to the browser, and Space or Enter on a focused control
 * activates that control rather than turning the slide.
 */
export function boardroomKeyAction(event: BoardroomKeyEvent, onControl: boolean): BoardroomKeyAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  switch (event.key) {
    case "ArrowRight":
    case "PageDown":
      return "next";
    case "ArrowLeft":
    case "PageUp":
      return "previous";
    case " ":
    case "Spacebar":
      if (onControl) return null;
      return event.shiftKey ? "previous" : "next";
    case "Enter":
      return onControl ? null : "next";
    case "Home":
      return "first";
    case "End":
      return "last";
    case "f":
    case "F":
      return "fullscreen";
    case "g":
    case "G":
      return "overview";
    case "?":
      return "help";
    case "u":
    case "U":
      return "lens";
    case "Escape":
      return "exit";
    default:
      return null;
  }
}

/** The keys the help overlay lists, in the order it lists them. */
export const BOARDROOM_KEY_HELP: readonly { readonly keys: string; readonly action: string }[] = [
  { keys: "→  Space  Page Down  Enter", action: "Next slide" },
  { keys: "←  Shift+Space  Page Up", action: "Previous slide" },
  { keys: "Home  End", action: "First or last slide" },
  { keys: "G", action: "All slides" },
  { keys: "U", action: "Uncertainty lens: lead with the interval" },
  { keys: "F", action: "Full screen" },
  { keys: "?", action: "This help" },
  { keys: "Esc", action: "Close this panel, or leave and return to the Brief" }
];

const SWIPE_MIN_PX = 60;
const TAP_MAX_PX = 10;
const TAP_EDGE_SHARE = 0.2;

/**
 * Touch: a horizontal swipe turns the slide, and a tap near the left or right edge does too. A
 * mostly vertical movement is a scroll and is ignored.
 */
export function boardroomTouchAction(gesture: {
  readonly dx: number;
  readonly dy: number;
  readonly x: number;
  readonly width: number;
}): "next" | "previous" | null {
  const { dx, dy, x, width } = gesture;
  if (Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy) * 1.5) return dx < 0 ? "next" : "previous";
  if (Math.abs(dx) <= TAP_MAX_PX && Math.abs(dy) <= TAP_MAX_PX && width > 0) {
    if (x < width * TAP_EDGE_SHARE) return "previous";
    if (x > width * (1 - TAP_EDGE_SHARE)) return "next";
  }
  return null;
}
