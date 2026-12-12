import { APP_VERSION } from "../constants/app";
import { isPublicLinkPath } from "./postLoginPath";

/** Longest error message the report keeps. */
export const MESSAGE_MAX = 300;

/**
 * A pathname (never a query string or hash: `location.pathname` has neither)
 * with every route value swapped back for its parameter name
 * (`crash-screen-actions`): `/movie/550` with `{ id: "550" }` → `/movie/:id`.
 * The app's only splat route is the top-level `*`, so any splat is `/*`. On
 * a mailed-link path (reset, email confirmation, "this wasn't me"), a segment
 * that matches no parameter could be a secret, so only the first is kept.
 */
export function routePattern(pathname: string, params: Record<string, string | undefined>): string {
  if (params["*"] !== undefined) return "/*";
  const named = Object.entries(params).filter((e): e is [string, string] => !!e[1]);
  const segments = pathname.split("/").filter(Boolean);
  let unmatched = false;
  const out = segments.map((seg, i) => {
    let decoded = seg;
    try {
      decoded = decodeURIComponent(seg);
    } catch {
      // A malformed escape stays as written.
    }
    const hit = named.find(([, value]) => value === decoded);
    if (hit) return `:${hit[0]}`;
    if (i > 0) unmatched = true;
    return seg;
  });
  if (unmatched && isPublicLinkPath(pathname)) return `/${segments[0]}`;
  return `/${out.join("/")}`;
}

/** The error's message without anything that looks like a query string, capped. */
export function cleanMessage(message: string): string {
  const noQuery = message.replace(/\?\S*/g, "?…");
  return noQuery.length > MESSAGE_MAX ? `${noQuery.slice(0, MESSAGE_MAX)}…` : noQuery;
}

/**
 * The four-line report Copy details copies: version, route pattern, error and
 * time (UTC). Nothing from the address but its pattern; no user agent.
 */
export function crashReport(
  error: Error | null,
  pathname: string,
  params: Record<string, string | undefined>,
  now: Date = new Date(),
): string {
  const name = error?.name || "Error";
  const message = cleanMessage(error?.message ?? "");
  return [
    `CINE DB ${APP_VERSION}`,
    `Route: ${routePattern(pathname, params)}`,
    `Error: ${message ? `${name}: ${message}` : name}`,
    `Time: ${now.toISOString()}`,
  ].join("\n");
}
