import type { UpNextItem, UpNextStatus } from "../api/userApi";
import { formatDateDMY, localISODate } from "./formatDate";
import { plural } from "./plural";

/** The page's groups, in order. The 90 days are the server's STALLED_DAYS (up_next_views.py). */
export const UP_NEXT_GROUPS: ReadonlyArray<{ status: UpNextStatus; title: string; hint?: string }> = [
  { status: "behind", title: "Behind" },
  // Not "Caught up": the tracked episode may not have been watched yet.
  { status: "caught_up", title: "On the latest episode" },
  { status: "stalled", title: "Stalled", hint: "Episodes are waiting, but your progress hasn't changed for 90 days." },
  { status: "unknown", title: "Other shows", hint: "TMDB's details don't say how many episodes are waiting." },
  { status: "unchecked", title: "Not checked yet" },
];

/**
 * A show's status in words, "" when it isn't known. Episodes are named by
 * number only (spoilers). `short` is for Home's narrow tiles.
 */
export function upNextStatusText(item: UpNextItem, { short = false } = {}): string {
  if (item.status === "behind" || item.status === "stalled") {
    if (item.behind === null) return short ? "more aired" : "more episodes aired";
    if (short) return `${item.behind} more aired`;
    return `${plural(item.behind, "more episode", "more episodes")} aired`;
  }
  if (item.next) {
    const episode = `S${item.next.season} E${item.next.episode}`;
    return item.next.date === localISODate(new Date())
      ? `${episode} airs today`
      : `${episode} on ${formatDateDMY(item.next.date)}`;
  }
  if (item.ended) return "show has ended";
  return item.status === "caught_up" ? "no new episode dated" : "";
}

/** "S2 E5, 4 more episodes aired": where the user is, then the status when known. */
export function upNextNote(item: UpNextItem, options?: { short?: boolean }): string {
  return [`S${item.season} E${item.episode}`, upNextStatusText(item, options)].filter(Boolean).join(", ");
}
