import type { MediaType, TMDBMovieSummary, TMDBTVSummary } from "../types";

// What a browse/search card needs from a TMDB list item. TMDB names the title
// `title` for movies and `name` for TV; the caller states the type (it knows
// which endpoint it fetched from), so nothing is guessed from the shape.
export interface MediaSummary {
  id: number;
  type: MediaType;
  title: string;
  posterPath: string | null;
  voteAverage: number;
  /** The release (movie) or first-air (TV) year, or null when TMDB gives no usable date. */
  year: string | null;
}

/**
 * The year of a TMDB `yyyy-mm-dd` date, read from the text: never through
 * `Date`, which reads `yyyy-01-01` as UTC midnight and would show the previous
 * year west of UTC (card-year-and-score).
 */
export function yearOf(date: unknown): string | null {
  return typeof date === "string" && /^\d{4}/.test(date) ? date.slice(0, 4) : null;
}

export function toMediaSummary(item: TMDBMovieSummary, type: "movie"): MediaSummary;
export function toMediaSummary(item: TMDBTVSummary, type: "tv"): MediaSummary;
export function toMediaSummary(item: TMDBMovieSummary | TMDBTVSummary, type: MediaType): MediaSummary {
  return {
    id: item.id,
    type,
    title: type === "movie" ? (item as TMDBMovieSummary).title : (item as TMDBTVSummary).name,
    posterPath: item.poster_path,
    voteAverage: item.vote_average,
    year: yearOf(type === "movie" ? (item as TMDBMovieSummary).release_date : (item as TMDBTVSummary).first_air_date),
  };
}
