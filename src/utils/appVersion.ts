/**
 * Which version of the app a tab runs, and which one the server serves now
 * (`deploy-safe-tabs`). A build's script names are hashed, so the set of
 * `/static/js/` scripts names the version: no `version.json` needed, and
 * `index.html` is already served `no-cache`. This needs `INLINE_RUNTIME_CHUNK=false`,
 * which makes the runtime chunk a named script too.
 */

const SCRIPT_PATH = /^\/static\/js\//;

/**
 * The `/static/js/` script paths a document names, without origin or query.
 * Scripts webpack inserts itself to load a chunk on demand (`data-webpack`)
 * are skipped: the served `index.html` never names them.
 */
export function scriptSet(doc: Document): Set<string> {
  const out = new Set<string>();
  doc.querySelectorAll("script[src]:not([data-webpack])").forEach((el) => {
    const src = el.getAttribute("src");
    if (!src) return;
    let path: string;
    try {
      path = new URL(src, window.location.origin).pathname;
    } catch {
      return;
    }
    if (SCRIPT_PATH.test(path)) out.add(path);
  });
  return out;
}

let starting: Set<string> | null = null;

/** Records the scripts this tab started with. index.tsx calls it before React renders, before any page chunk is requested. */
export function recordStartingScripts(): void {
  starting = scriptSet(document);
}

/** The scripts recorded at start, or the document's own when nothing was recorded (tests). */
export function startingScripts(): Set<string> {
  return starting ?? scriptSet(document);
}

/**
 * The scripts the served `index.html` names now: one `GET /`, never cached.
 * An empty set means the check failed (a network error, an error page, a
 * proxy page without the app's scripts).
 */
export async function fetchServedScripts(): Promise<Set<string>> {
  try {
    const res = await fetch("/", { cache: "no-store", credentials: "same-origin" });
    if (!res.ok) return new Set();
    const html = await res.text();
    return scriptSet(new DOMParser().parseFromString(html, "text/html"));
  } catch {
    return new Set();
  }
}

/** A stable key for a script set: compares sets in any order, and names the one dismissed. */
export function scriptKey(set: Set<string>): string {
  return Array.from(set).sort().join("\n");
}

/** Whether the served set names a different version from the running one. An empty served set is a failed check, never a new version. */
export function isNewVersion(running: Set<string>, served: Set<string>): boolean {
  return served.size > 0 && scriptKey(running) !== scriptKey(served);
}
