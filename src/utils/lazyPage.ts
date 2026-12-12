import { lazy, type ComponentType, type LazyExoticComponent } from "react";

/** sessionStorage key holding the time of the last automatic reload. */
export const CHUNK_RELOAD_KEY = "cinedb_chunk_reload";
/** A second chunk failure within this window shows the error instead of reloading. */
export const CHUNK_RELOAD_WINDOW_MS = 60_000;

const CHUNK_MESSAGE = /Loading (CSS )?chunk/;

/** Whether an `import()` rejection means the page's code is gone (a deploy replaced it). */
export function isChunkLoadError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const { name, message } = err as { name?: unknown; message?: unknown };
  return name === "ChunkLoadError" || (typeof message === "string" && CHUNK_MESSAGE.test(message));
}

function lastReloadAt(): number | null {
  try {
    const raw = sessionStorage.getItem(CHUNK_RELOAD_KEY);
    const at = raw === null ? NaN : Number(raw);
    return Number.isFinite(at) ? at : null;
  } catch {
    return null;
  }
}

/**
 * Decides what a failed page load does: true when the tab should reload
 * (and the marker was written), false when the error should be shown.
 * The 60 s window, not a clear on success, stops a loop, so a later deploy
 * can recover again.
 */
export function shouldReloadForChunkError(err: unknown, now = Date.now()): boolean {
  if (!isChunkLoadError(err)) return false;
  const last = lastReloadAt();
  if (last !== null && now - last >= 0 && now - last < CHUNK_RELOAD_WINDOW_MS) return false;
  try {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
  } catch {
    // Without storage there is no loop guard, so don't reload at all.
    return false;
  }
  return true;
}

/**
 * `React.lazy` for a route page (`deploy-safe-tabs`): a tab running an older
 * bundle than the server has reloads once when the page's chunk is gone, and
 * shows the route boundary's error if it fails again within a minute. Any
 * other rejection is rethrown unchanged.
 */
export function lazyPage<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
): LazyExoticComponent<T> {
  return lazy(() =>
    loader().catch((err: unknown) => {
      if (shouldReloadForChunkError(err)) {
        window.location.reload();
        // The page is going away; never settle so nothing renders meanwhile.
        return new Promise<{ default: T }>(() => {});
      }
      throw err;
    }),
  );
}
