/** Router state that asks the Brief page to return focus to its Present control. */
export const BOARDROOM_RETURN_STATE = { boardroomReturn: true } as const;

export function isBoardroomReturn(state: unknown): boolean {
  return typeof state === "object" && state !== null && (state as { boardroomReturn?: unknown }).boardroomReturn === true;
}

export type BoardroomKeyAction ="next" | "previous" | "first" | "last" | "fullscreen" | "exit";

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
    case "Escape":
      return "exit";
    default:
      return null;
  }
}
