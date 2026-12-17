import type { MediaType } from "../types";
import { normalizeHeader, normalizeWatchedAt, parseCSV, parseTitle } from "./csvParse";
import { isImdbTitleId } from "./titleLink";

/** What an IMDb export holds. The user confirms it; the columns only suggest it. */
export type ImdbKind = "ratings" | "watchlist";

/** Why a row isn't imported. */
export type ImdbLeftOut = "episode" | "game" | "podcast" | "duplicate" | "noId" | "noRating";

/** One title of an IMDb export, ready to be looked up. */
export interface ImdbTitle {
  imdbId: string;
  /** IMDb's name for it, for the list of titles TMDB doesn't have. */
  name: string;
  /** Which of TMDB's lists to prefer when the id gives results in both. */
  type: MediaType;
  /** 1–10, whole. Set for a ratings import only. */
  rating?: number;
  /** The calendar day it was rated or listed (YYYY-MM-DD), when the file has a real one. */
  day?: string;
}

interface ImdbRow {
  imdbId: string;
  name: string;
  titleType: string;
  rating: string;
  rated: string;
  created: string;
}

export interface ImdbFile {
  /** The likelier kind, from the columns. */
  guess: ImdbKind;
  hasRatings: boolean;
  rows: ImdbRow[];
}

/** How IMDb names the columns this reads, as normalized headers. */
const COLUMN = {
  imdbId: "const", name: "title", titleType: "title_type", rating: "your_rating", rated: "date_rated", created: "created",
} as const;

/**
 * Reads the rows of an IMDb export (imdb-import), finding columns by name in
 * any order. Only the id column is required here; a ratings import also needs
 * `hasRatings`.
 */
export function readImdbCsv(text: string): { file: ImdbFile } | { error: string } {
  const [header, ...lines] = parseCSV(text);
  if (!header) return { error: "This file is empty." };
  const headers = header.map(normalizeHeader);
  const at = (name: string) => headers.indexOf(name);
  if (at(COLUMN.imdbId) === -1) {
    return { error: 'This isn\'t an IMDb export: it has no "Const" column with IMDb ids.' };
  }
  if (lines.length === 0) return { error: "This IMDb export has no titles in it." };
  const cell = (cols: string[], name: string) => (cols[at(name)] ?? "").trim();
  const hasRatings = at(COLUMN.rating) !== -1;
  // A watchlist export can have a rating column too, so its own columns decide first.
  const listed = at(COLUMN.created) !== -1 || at("position") !== -1;
  return {
    file: {
      guess: hasRatings && !listed ? "ratings" : "watchlist",
      hasRatings,
      rows: lines.map((cols) => ({
        imdbId: cell(cols, COLUMN.imdbId).toLowerCase(),
        name: parseTitle(cell(cols, COLUMN.name)),
        titleType: cell(cols, COLUMN.titleType),
        rating: cell(cols, COLUMN.rating),
        rated: cell(cols, COLUMN.rated),
        created: cell(cols, COLUMN.created),
      })),
    },
  };
}

/** "TV Mini Series" and "tvMiniSeries" alike. Podcasts come first: they have series and episodes too. */
function readTitleType(raw: string): MediaType | "episode" | "game" | "podcast" {
  const type = raw.toLowerCase();
  if (type.includes("podcast")) return "podcast";
  if (type.includes("episode")) return "episode";
  if (type.includes("game")) return "game";
  return type.includes("series") ? "tv" : "movie";
}

function readRating(raw: string): number | undefined {
  const n = raw === "" ? NaN : Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : undefined;
}

/** The time to store for a watch on a calendar day, sent with the zone UTC so
 *  it reads as that day everywhere: noon, or midnight while today's noon (UTC)
 *  is still ahead. Undefined when the day isn't real, or hasn't begun. */
export function watchedOn(day: string): string | undefined {
  return normalizeWatchedAt(day) ?? normalizeWatchedAt(`${day}T00:00:00Z`);
}

function readDay(raw: string): string | undefined {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : undefined;
  return day && watchedOn(day) ? day : undefined;
}

/**
 * The titles to import from a file read as `kind`, each id once, with a count
 * of the rows left out per reason. Kept and left-out rows add up to the file.
 * A bad date is dropped for its row only.
 */
export function imdbTitles(file: ImdbFile, kind: ImdbKind): { titles: ImdbTitle[]; leftOut: Partial<Record<ImdbLeftOut, number>> } {
  const titles: ImdbTitle[] = [];
  const leftOut: Partial<Record<ImdbLeftOut, number>> = {};
  const seen = new Set<string>();
  const skip = (reason: ImdbLeftOut) => { leftOut[reason] = (leftOut[reason] ?? 0) + 1; };

  for (const row of file.rows) {
    const type = readTitleType(row.titleType);
    const rating = kind === "ratings" ? readRating(row.rating) : undefined;
    if (!isImdbTitleId(row.imdbId)) skip("noId");
    else if (type !== "movie" && type !== "tv") skip(type);
    else if (kind === "ratings" && rating === undefined) skip("noRating");
    else if (seen.has(row.imdbId)) skip("duplicate");
    else {
      seen.add(row.imdbId);
      const day = readDay(kind === "ratings" ? row.rated : row.created);
      titles.push({
        imdbId: row.imdbId,
        name: row.name || row.imdbId,
        type,
        ...(rating === undefined ? {} : { rating }),
        ...(day ? { day } : {}),
      });
    }
  }
  return { titles, leftOut };
}
