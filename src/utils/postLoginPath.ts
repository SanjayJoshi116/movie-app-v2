import { matchPath } from "react-router";

/** Pages meant for signed-out users; a signed-in user is sent on from them. */
const AUTH_ONLY_PATHS = ["/login", "/register", "/forgot-password"];

const DEFAULT_PATH = "/home";

/** Whether a pathname opens one of the signed-out-only pages, matched the
 *  way <Routes> matches (case-insensitive, trailing slash ignored): an exact
 *  string check let `/login/` show the sign-in form to a signed-in user. */
export function isAuthOnlyPath(pathname: string): boolean {
  return AUTH_ONLY_PATHS.some((path) => matchPath(path, pathname) !== null);
}

/** Links mailed to a user, open whether or not anyone is signed in: password
 *  reset, email confirmation (opened on any device), and "this wasn't me"
 *  (the owner may be signed out everywhere). A new token link joins this list,
 *  and nginx.conf's redaction and Referrer-Policy maps. */
const PUBLIC_LINK_PATHS = ["/reset-password/*", "/verify-email/*", "/undo-change/*"];

/** Whether a pathname opens one of the mailed links (matched like isAuthOnlyPath). */
export function isPublicLinkPath(pathname: string): boolean {
  return PUBLIC_LINK_PATHS.some((path) => matchPath(path, pathname) !== null);
}

/** A placeholder origin: a return path must resolve to it to count as in-app. */
const SAME_SITE = "https://in-app.invalid";

/**
 * Where to go after signing in (or when a signed-in user opens an auth page):
 * the location the auth guard redirected from — path, query string and hash,
 * e.g. /search?tab=people — or Movies. An auth page as `from` would loop, so it
 * falls back to Movies too, and so does a path that would leave the site: a
 * crafted link's `//evil.example/x` (or `/\evil.example`) is another origin,
 * which React Router 7 refuses with a thrown error that crashed the app.
 */
export function postLoginPath(state: unknown): string {
  const from = (state as { from?: { pathname?: unknown; search?: unknown; hash?: unknown } } | null)?.from;
  const { pathname, search, hash } = from ?? {};
  if (typeof pathname !== "string" || !pathname.startsWith("/") || isAuthOnlyPath(pathname)) return DEFAULT_PATH;
  const path = `${pathname}${typeof search === "string" ? search : ""}${typeof hash === "string" ? hash : ""}`;
  // Resolved the way the browser and the router do it (tabs and newlines
  // dropped, backslashes read as slashes), so no spelling slips through.
  try {
    if (new URL(path, SAME_SITE).origin !== SAME_SITE) return DEFAULT_PATH;
  } catch {
    return DEFAULT_PATH;
  }
  return path;
}

/**
 * The state the route guard sends to /login. It carries the page to return
 * to, except after a sign-out in this tab: whoever signs in next may be
 * someone else, and the previous account's page (a list id, a search query)
 * isn't theirs. Opening a protected link while signed out still returns there.
 */
export function loginRedirectState(from: unknown, signedOutInThisTab: boolean | undefined): { from: unknown } | null {
  return signedOutInThisTab ? null : { from };
}

