/**
 * Optional fullscreen for boardroom mode. Fullscreen is an enhancement: when the browser refuses
 * or lacks it, the deck still fills the viewport, and no error reaches the presenter.
 */
export interface FullscreenDocument {
  readonly fullscreenEnabled?: boolean;
  readonly fullscreenElement: Element | null;
  readonly documentElement: { requestFullscreen?: () => Promise<void> };
  exitFullscreen?: () => Promise<void>;
}

export function isFullscreenAvailable(doc: FullscreenDocument): boolean {
  return doc.fullscreenEnabled === true && typeof doc.documentElement.requestFullscreen === "function";
}

/** Must run inside a user gesture (a click or key press) or the browser refuses it. */
export function enterFullscreen(doc: FullscreenDocument): void {
  if (!isFullscreenAvailable(doc) || doc.fullscreenElement) return;
  doc.documentElement.requestFullscreen!().catch(() => {});
}

export function leaveFullscreen(doc: FullscreenDocument): void {
  if (!doc.fullscreenElement || typeof doc.exitFullscreen !== "function") return;
  doc.exitFullscreen().catch(() => {});
}

export function toggleFullscreen(doc: FullscreenDocument): void {
  if (doc.fullscreenElement) leaveFullscreen(doc);
  else enterFullscreen(doc);
}
