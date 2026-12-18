import type { MediaType } from "../types";
import { isRecord } from "./appended";
import { parsePosterPath, parseTitle } from "./csvParse";
import { isTmdbId } from "./tmdbId";

// Readers of TMDB's `/find` answer (`findByImdbId`).

/**
 * The page a TMDB `/find` answer points to, or null when it names nothing. An
 * IMDb id belongs to one thing, so the first usable entry wins; a malformed
 * list or entry counts as empty.
 */
export function findDestination(data: unknown): string | null {
  if (!isRecord(data)) return null;
  const first = (key: string): Record<string, unknown> | undefined => {
    const list = data[key];
    return Array.isArray(list) ? list.find(isRecord) : undefined;
  };
  for (const [key, type] of [["movie_results", "movie"], ["tv_results", "tv"], ["person_results", "person"]] as const) {
    const id = first(key)?.id;
    if (isTmdbId(id)) return `/${type}/${id}`;
  }
  for (const key of ["tv_episode_results", "tv_season_results"]) {
    const entry = first(key);
    const showId = entry?.show_id;
    if (!isTmdbId(showId)) continue;
    const season = entry?.season_number;
    return typeof season === "number" && Number.isInteger(season) && season >= 0
      ? `/tv/${showId}?season=${season}`
      : `/tv/${showId}`;
  }
  return null;
}

/** The title an IMDb id stands for on TMDB, with what a library row stores. */
export interface FindMatch {
  mediaId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage?: number;
}

/**
 * The movie or show a TMDB `/find` answer holds for a title whose kind is
 * known, or null. One id can give a movie and an unrelated show (`tt0137523`),
 * so the list of `type` wins. When it is empty, a single result in the other
 * list is taken: the two sites can file specials and mini-series differently.
 */
export function pickFindResult(data: unknown, type: MediaType): FindMatch | null {
  if (!isRecord(data)) return null;
  const usable = (key: string): Record<string, unknown>[] => {
    const list = data[key];
    return Array.isArray(list) ? list.filter(isRecord).filter((r) => isTmdbId(r.id)) : [];
  };
  const results = { movie: usable("movie_results"), tv: usable("tv_results") };
  const other: MediaType = type === "tv" ? "movie" : "tv";
  const mediaType = results[type].length > 0 ? type : results[other].length === 1 ? other : null;
  const hit = mediaType && results[mediaType][0];
  if (!mediaType || !hit || !isTmdbId(hit.id)) return null;
  const name = mediaType === "tv" ? hit.name : hit.title;
  const { poster_path: poster, vote_average: score } = hit;
  return {
    mediaId: hit.id,
    mediaType,
    title: typeof name === "string" ? parseTitle(name) : "",
    posterPath: parsePosterPath(typeof poster === "string" ? poster : undefined) ?? null,
    ...(typeof score === "number" && score >= 0 && score <= 10 ? { voteAverage: score } : {}),
  };
}
