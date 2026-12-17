import type { MediaType } from "../types";
import { isRecord } from "./appended";
import { parsePosterPath, parseTitle } from "./csvParse";
import { isTmdbId, parseTmdbId } from "./tmdbId";

/**
 * What a pasted link from another site means here (paste-link):
 * - `page`: a TMDB link, which holds the id, so the app's own page opens;
 * - `imdb`: an IMDb id, to look up on TMDB (`findByImdbId`);
 * - `search`: a link with only the title's words in it.
 */
export type TitleLink =
  | { kind: "page"; path: string }
  | { kind: "imdb"; id: string }
  | { kind: "search"; query: string; tab: "movies" | "tv" };

const IMDB_TITLE_ID = /^tt\d{7,10}$/;
const IMDB_NAME_ID = /^nm\d{7,10}$/;
/** Whether the text is a title's id on IMDb (`tt…`), in lower case. */
export const isImdbTitleId = (text: string) => IMDB_TITLE_ID.test(text);

const LOCALE = /^[a-z]{2}(?:-[a-z]{2})?$/i;

// JustWatch words its paths in the country's language.
const JUSTWATCH_TABS: Record<string, "movies" | "tv"> = {
  movie: "movies", film: "movies", filme: "movies", pelicula: "movies",
  "tv-show": "tv", serie: "tv", series: "tv",
};

/** The first http(s) address in the text, or the whole text as an address typed without a scheme. */
function findAddress(text: string): URL | null {
  const withScheme = /https?:\/\/\S+/i.exec(text)?.[0];
  if (!withScheme && (/\s/.test(text) || !text.includes("/"))) return null;
  // Punctuation of the sentence around the link isn't part of it.
  const address = (withScheme ?? `https://${text}`).replace(/[)\]>.,;:!?'"]+$/, "");
  try {
    return new URL(address);
  } catch {
    return null;
  }
}

/** "550-fight-club" → 550. */
const leadingId = (segment: string | undefined) => parseTmdbId(/^(\d+)(?:-|$)/.exec(segment ?? "")?.[1]);

function tmdbLink([type, idPart, sub, seasonPart]: string[]): TitleLink | null {
  const id = leadingId(idPart);
  if (id === null) return null;
  if (type === "tv") {
    const season = sub === "season" && /^\d{1,4}$/.test(seasonPart ?? "") ? `?season=${Number(seasonPart)}` : "";
    return { kind: "page", path: `/tv/${id}${season}` };
  }
  if (type === "movie" || type === "person" || type === "collection") return { kind: "page", path: `/${type}/${id}` };
  return null;
}

function imdbLink(segments: string[]): TitleLink | null {
  const [type, idPart] = LOCALE.test(segments[0] ?? "") ? segments.slice(1) : segments;
  const id = (idPart ?? "").toLowerCase();
  const pattern = type === "title" ? IMDB_TITLE_ID : type === "name" ? IMDB_NAME_ID : null;
  return pattern?.test(id) ? { kind: "imdb", id } : null;
}

/** A slug's words, without a trailing release year when other words remain. */
function slugSearch(slug: string | undefined, tab: "movies" | "tv"): TitleLink | null {
  let text = slug ?? "";
  try {
    text = decodeURIComponent(text);
  } catch { /* a stray % in the address: use it as it is */ }
  const words = text.split("-").map((w) => w.trim()).filter(Boolean);
  if (words.length > 1 && /^(?:19|20)\d{2}$/.test(words[words.length - 1] ?? "")) words.pop();
  return words.length > 0 ? { kind: "search", query: words.join(" "), tab } : null;
}

/**
 * Reads a TMDB, IMDb, Letterboxd or JustWatch link, or a bare IMDb title id,
 * out of a search text; null for anything else, which is searched as text.
 * Hosts are compared exactly, so a lookalike address is only text, and a page
 * path is built from the parsed number, never from the link's own text.
 */
export function parseTitleLink(text: string): TitleLink | null {
  const trimmed = text.trim();
  if (IMDB_TITLE_ID.test(trimmed.toLowerCase())) return { kind: "imdb", id: trimmed.toLowerCase() };
  const url = findAddress(trimmed);
  if (!url) return null;
  const segments = url.pathname.split("/").filter(Boolean);
  // `host`, so an address with a port of its own doesn't match either.
  switch (url.host.replace(/^(?:www|m)\./, "")) {
    case "themoviedb.org":
      return tmdbLink(segments);
    case "imdb.com":
      return imdbLink(segments);
    case "letterboxd.com": {
      // /film/<slug>, or a member's entry for it: /<member>/film/<slug>.
      const at = segments[0] === "film" ? 0 : segments[1] === "film" ? 1 : -1;
      return at === -1 ? null : slugSearch(segments[at + 1], "movies");
    }
    case "justwatch.com": {
      const tab = JUSTWATCH_TABS[(segments[1] ?? "").toLowerCase()];
      return tab ? slugSearch(segments[2], tab) : null;
    }
    default:
      return null;
  }
}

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
