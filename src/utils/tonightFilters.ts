import { movieGenres, tvGenres } from "../constants/genres";
import type { MediaType } from "../types";
import type { WatchlistFactDTO } from "../types/domain";

// tonight-filters: the Watchlist's length, genre and "On my services" filters.

export const LENGTHS = ["any", "45", "100", "120"] as const;
export type LengthFilter = (typeof LENGTHS)[number];

// A Record, so a length without a label (or a label without a length) won't compile.
const LENGTH_LABELS: Record<LengthFilter, string> = {
  any: "Any length",
  45: "Up to 45 min",
  100: "Up to 100 min",
  120: "Up to 2 hours",
};

export const LENGTH_OPTIONS = LENGTHS.map((value) => ({ value, label: LENGTH_LABELS[value] }));

const GENRE_NAMES: Record<MediaType, Map<number, string>> = {
  movie: new Map(movieGenres.map((g) => [g.id, g.name])),
  tv: new Map(tvGenres.map((g) => [g.id, g.name])),
};

/** Every genre name the filter can hold: movies' and shows' equal names are one choice. */
export const ALL_GENRE_NAMES = [...new Set([...movieGenres, ...tvGenres].map((g) => g.name))];

/** A title's genres by name; ids differ between movies and shows. */
export const genreNames = (fact: WatchlistFactDTO): string[] =>
  fact.genres.flatMap((id) => GENRE_NAMES[fact.type].get(id) ?? []);

export interface TonightFilters {
  length: LengthFilter;
  /** A genre's name, "" for any. */
  genre: string;
  /** The user's service ids, or null with "On my services" off. */
  services: ReadonlySet<number> | null;
}

/** `unknown`: nothing known rules the title out, but not everything asked is known. */
export type Verdict = "pass" | "fail" | "unknown";

export function judge(fact: WatchlistFactDTO | undefined, { length, genre, services }: TonightFilters): Verdict {
  if (fact?.gone) return length !== "any" || genre || services ? "fail" : "pass";
  const checks: (boolean | null)[] = [];
  if (length !== "any") checks.push(fact?.minutes == null ? null : fact.minutes <= Number(length));
  if (genre) checks.push(!fact || fact.genres.length === 0 ? null : genreNames(fact).includes(genre));
  if (services) checks.push(fact?.services == null ? null : fact.services.some((id) => services.has(id)));
  if (checks.includes(false)) return "fail";
  return checks.includes(null) ? "unknown" : "pass";
}

/** "98 min"; a show's is one episode's, usually the latest one's, so only about right. */
export function lengthLabel(fact: WatchlistFactDTO | undefined): string | null {
  if (fact?.minutes == null) return null;
  return fact.type === "movie" ? `${fact.minutes} min` : `About ${fact.minutes} min an episode`;
}
