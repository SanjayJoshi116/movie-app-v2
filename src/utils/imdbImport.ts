import type { FindMatch } from "./findAnswer";
import { normalizeWatchedAt } from "./csvParse";
import { watchedOn, type ImdbKind, type ImdbTitle } from "./imdbCsv";
import type { ImportTarget } from "./importRunner";

const identity = (match: FindMatch, title: ImdbTitle) => ({
  mediaId: match.mediaId,
  mediaType: match.mediaType,
  title: match.title || title.name,
});

const snapshot = (match: FindMatch) => ({
  posterPath: match.posterPath,
  // Unknown stays unset, so the server keeps its default instead of a made-up 0.
  ...(match.voteAverage === undefined ? {} : { voteAverage: match.voteAverage }),
});

/** The day's noon, or undefined (the import time) while it is still ahead. */
const timeOf = (title: ImdbTitle) => normalizeWatchedAt(title.day ?? "");

const ratings: ImportTarget<ImdbTitle, FindMatch> = {
  collection: "ratings",
  entry: (title, match) => {
    const ratedAt = timeOf(title);
    return { ...identity(match, title), userRating: title.rating, ...(ratedAt ? { ratedAt } : {}) };
  },
};

const watched: ImportTarget<ImdbTitle, FindMatch> = {
  collection: "watched",
  entry: (title, match) => {
    // A row without a day is only rated: the import day would be made up.
    const watchedAt = title.day ? watchedOn(title.day) : undefined;
    return watchedAt ? { ...identity(match, title), ...snapshot(match), watchedAt, watchedTz: "UTC" } : null;
  },
};

const watchlist: ImportTarget<ImdbTitle, FindMatch> = {
  collection: "watchlist",
  entry: (title, match) => {
    const addedAt = timeOf(title);
    return { ...identity(match, title), ...snapshot(match), ...(addedAt ? { addedAt } : {}) };
  },
};

/** Where an IMDb import writes: a rating is a watch only when the user says so. */
export function imdbTargets(kind: ImdbKind, alsoWatched: boolean): ImportTarget<ImdbTitle, FindMatch>[] {
  if (kind === "watchlist") return [watchlist];
  return alsoWatched ? [ratings, watched] : [ratings];
}
