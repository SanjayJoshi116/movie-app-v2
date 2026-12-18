import { useEffect } from "react";

/**
 * Library writes made in this tab that change what the bell lists: a watched
 * title leaves it, a watchlist title or a tracked show brings its news. userApi
 * reports each successful write here and the bell refreshes soon after. Follows
 * and mutes refresh the bell through their own contexts.
 */
const NEWS_CHANGED_EVENT = "cinedb:news-changed";

const NEWS_PATHS = ["/watched/", "/watchlist/", "/episode-progress/"];

/** Adds and removes only: a note, a pin or an edited watch (PATCH) changes no news. */
export function writeChangesNews(method: string | undefined, url: string | undefined): boolean {
  const verb = method?.toLowerCase();
  return (verb === "post" || verb === "delete") && NEWS_PATHS.some((path) => url?.startsWith(path));
}

export function notifyNewsChanged() {
  window.dispatchEvent(new Event(NEWS_CHANGED_EVENT));
}

export function useNewsChanged(onChange: () => void) {
  useEffect(() => {
    window.addEventListener(NEWS_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(NEWS_CHANGED_EVENT, onChange);
  }, [onChange]);
}
