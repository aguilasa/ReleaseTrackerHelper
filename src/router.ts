import { useEffect, useState } from "react";

/**
 * Hash routing so every route works on a static host with no rewrites:
 *   #/            search (optional ?q=…)
 *   #/feature/KEY feature page
 *   #/releases    releases timeline
 *   #/gaps        gaps report
 * Anything else is "not found".
 */
export type Route =
  | { name: "search"; query: string }
  | { name: "feature"; key: string }
  | { name: "releases" }
  | { name: "gaps" }
  | { name: "notFound" };

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, "") || "/";
  const [path, search = ""] = raw.split("?", 2);
  if (path === "/" || path === "") return { name: "search", query: new URLSearchParams(search).get("q") ?? "" };
  if (path === "/releases") return { name: "releases" };
  if (path === "/gaps") return { name: "gaps" };
  const m = /^\/feature\/([^/]+)$/.exec(path);
  if (m) return { name: "feature", key: safeDecode(m[1]) };
  return { name: "notFound" };
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export const href = {
  search: (query = "") => (query ? `#/?q=${encodeURIComponent(query)}` : "#/"),
  feature: (key: string) => `#/feature/${encodeURIComponent(key)}`,
  releases: () => "#/releases",
  gaps: () => "#/gaps",
};

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

/** Updates the search query in the URL without adding a history entry per keystroke. */
export function replaceSearchQuery(query: string): void {
  const url = `${window.location.pathname}${window.location.search}${href.search(query)}`;
  window.history.replaceState(window.history.state, "", url);
}
