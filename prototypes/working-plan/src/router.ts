import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

export type RouteId = "home" | "known" | "plan" | "unknown" | "brief";

export interface Route {
  id: RouteId;
  params: URLSearchParams;
}

const PATHS: Record<string, RouteId> = { "": "home", "/": "home", "/known": "known", "/plan": "plan", "/unknown": "unknown", "/brief": "brief" };

/** Only "#/…" is a route; any other fragment (for example a skip link) leaves the route alone. */
export function parseHash(hash: string): Route | null {
  if (hash !== "" && hash !== "#" && !hash.startsWith("#/")) return null;
  const raw = hash.replace(/^#/, "");
  const [path = "", query = ""] = raw.split("?");
  const id = PATHS[path] ?? "home";
  return { id, params: new URLSearchParams(query) };
}

export const hrefFor = (id: RouteId, query?: string) => `#/${id === "home" ? "" : id}${query ? `?${query}` : ""}`;

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash) ?? { id: "home", params: new URLSearchParams() });
  useEffect(() => {
    const onHash = () => {
      const next = parseHash(window.location.hash);
      if (!next) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const doc = document as Document & { startViewTransition?: (update: () => void) => unknown };
      if (!reduce && typeof doc.startViewTransition === "function") doc.startViewTransition(() => flushSync(() => setRoute(next)));
      else setRoute(next);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return route;
}

export function go(id: RouteId, query?: string) {
  window.location.hash = hrefFor(id, query);
}
