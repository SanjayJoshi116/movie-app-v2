import type { NewReleaseNotification } from "../api/userApi";
import { formatDateDMY } from "./formatDate";

type Source = Pick<NewReleaseNotification, "personName" | "studioName">;

/** Who a bell release is from: the followed person, else the followed studio (follow-studios). */
export function releaseFrom(item: Source): string {
  if (item.personName || item.studioName === undefined) return item.personName;
  return item.studioName.trim() || "a studio you follow";
}

/** The bell's lead-in for a release: "New from <person>" or "From <studio>". */
export const releaseSource = (item: Source): string =>
  item.personName || item.studioName === undefined ? `New from ${item.personName}` : `From ${releaseFrom(item)}`;

/** A watchlist movie's digital release (watchlist-releases), and whose date it is when not the region's. */
export const digitalNote = (item: Pick<NewReleaseNotification, "usDate">): string =>
  item.usDate ? "Out to watch at home (US date)" : "Out to watch at home";

/** Where a bell item opens: show news opens the show on that season (the Episode Guide reads ?season). */
export const notificationPath = (item: Pick<NewReleaseNotification, "kind" | "type" | "id" | "season">): string =>
  item.type === "movie" ? `/movie/${item.id}`
    : item.kind !== "release" ? `/tv/${item.id}?season=${item.season}` : `/tv/${item.id}`;

/** The short note under a news card on Home. */
export function newsNote(item: NewReleaseNotification): string {
  switch (item.kind) {
    case "release": return releaseFrom(item);
    case "episode": return `S${item.season} E${item.episode}`;
    case "season": return `Season ${item.season}`;
    case "digital": return digitalNote(item);
  }
}

/** A bell item's second line. Show news names episodes by number only, never by title. */
export function itemLine(item: NewReleaseNotification): string {
  if (item.kind === "episode") return `S${item.season}E${item.episode} is out · ${formatDateDMY(item.releaseDate)}`;
  if (item.kind === "season") return `Season ${item.season} starts ${formatDateDMY(item.releaseDate)}`;
  if (item.kind === "digital") return `${digitalNote(item)} · ${formatDateDMY(item.releaseDate)}`;
  return `${releaseSource(item)}${item.role ? ` · ${item.role}` : ""} · ${formatDateDMY(item.releaseDate)}`;
}
