import type { NewReleaseNotification } from "../api/userApi";

type Source = Pick<NewReleaseNotification, "personName" | "studioName">;

/** Who a bell release is from: the followed person, else the followed studio (follow-studios). */
export function releaseFrom(item: Source): string {
  if (item.personName || item.studioName === undefined) return item.personName;
  return item.studioName.trim() || "a studio you follow";
}

/** The bell's lead-in for a release: "New from <person>" or "From <studio>". */
export const releaseSource = (item: Source): string =>
  item.personName || item.studioName === undefined ? `New from ${item.personName}` : `From ${releaseFrom(item)}`;

/** Where a bell item opens: show news opens the show on that season (the Episode Guide reads ?season). */
export const notificationPath = (item: Pick<NewReleaseNotification, "kind" | "type" | "id" | "season">): string =>
  item.type === "movie" ? `/movie/${item.id}`
    : item.kind !== "release" ? `/tv/${item.id}?season=${item.season}` : `/tv/${item.id}`;
