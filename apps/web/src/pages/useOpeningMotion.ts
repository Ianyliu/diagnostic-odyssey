import { useEffect, useState } from "react";
import { markOpeningSeen, OPENING_DURATION_MS, reducedMotionRequested, sessionStorageOrNull, shouldPlayOpening } from "./openingMotion";
import { getBrowserMediaQuery, readMediaQueryMatches, subscribeToMediaQuery } from "../browserMedia";

const documentEntry = typeof window !== "undefined" ? {
  pathname: window.location.pathname,
  search: window.location.search,
  hash: window.location.hash
} : { pathname: "/", search: "", hash: "" };

/**
 * Chapter I opening choreography: plays once per tab session on a fresh, unqualified `/` visit and
 * settles immediately on any deliberate input, hidden visibility, or a reduced-motion preference.
 * The Chapter IV pathway owns its own Replay control (see LandingJourney).
 */
export function useOpeningMotion(): { readonly playing: boolean } {
  const [playing, setPlaying] = useState(() => shouldPlayOpening({
    ...documentEntry,
    reducedMotion: reducedMotionRequested(),
    storage: sessionStorageOrNull()
  }));

  useEffect(() => {
    const media = getBrowserMediaQuery("(prefers-reduced-motion: reduce)");
    const handleChange = () => {
      if (readMediaQueryMatches(media, true)) setPlaying(false);
    };
    return subscribeToMediaQuery(media, handleChange);
  }, []);

  useEffect(() => {
    if (!playing) return;
    // A blocked first-entry storage write fails closed and leaves the static hero visible.
    if (!markOpeningSeen(sessionStorageOrNull())) {
      setPlaying(false);
      return;
    }
    const settle = () => setPlaying(false);
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest(".preview-replay")) return;
      settle();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        (event.key === "Enter" || event.key === " ") &&
        event.target instanceof Element &&
        event.target.closest(".preview-replay")
      ) {
        return;
      }
      settle();
    };
    if (reducedMotionRequested()) {
      settle();
      return;
    }
    const settleOnHidden = () => {
      if (document.hidden) settle();
    };
    window.addEventListener("pointerdown", handlePointerDown, { passive: true });
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("wheel", settle, { passive: true });
    window.addEventListener("touchstart", settle, { passive: true });
    window.addEventListener("pagehide", settle);
    document.addEventListener("visibilitychange", settleOnHidden);
    const timer = window.setTimeout(settle, OPENING_DURATION_MS);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("wheel", settle);
      window.removeEventListener("touchstart", settle);
      window.removeEventListener("pagehide", settle);
      document.removeEventListener("visibilitychange", settleOnHidden);
    };
  }, [playing]);

  return { playing };
}
