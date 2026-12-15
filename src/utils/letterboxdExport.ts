import type { RatingsMap, WatchedEntry } from "../types";
import { downloadCSV } from "./export";
import { isoDateInTz } from "./formatDate";
import { titleKey } from "./titleKey";

/**
 * A CSV in Letterboxd's import format (letterboxd-export): watched movies
 * joined with their rating and review, then movies rated but not watched (no
 * diary date). Series are left out: Letterboxd takes films only. Written
 * without the formula guard: Letterboxd keeps a leading `'` as text, so a
 * review starting with "-" or "@" would arrive changed. The file is for its
 * importer, not a spreadsheet.
 */
export type LetterboxdRow = {
  tmdbID: number;
  Title: string;
  Year: number | "";
  WatchedDate: string;
  Rating10: number | "";
  Review: string;
};

/** The app's 0.5–10 half steps on Letterboxd's whole 1–10 (halves round up). */
export function toRating10(score: number | undefined): number | "" {
  if (score === undefined || !Number.isFinite(score) || score <= 0) return "";
  return Math.min(10, Math.max(1, Math.round(score)));
}

function yearOf(year: number | null | undefined): number | "" {
  return typeof year === "number" && Number.isInteger(year) && year >= 1800 && year <= 3000 ? year : "";
}

/** Whether a Letterboxd export would hold any row: a watched or rated movie. */
export const hasLetterboxdRows = (watched: WatchedEntry[], ratings: RatingsMap) =>
  watched.some((w) => w.type === "movie") || Object.values(ratings).some((r) => r.type === "movie");

export function letterboxdRows(watched: WatchedEntry[], ratings: RatingsMap): LetterboxdRow[] {
  const rows: LetterboxdRow[] = [];
  const seen = new Set<string>();
  // The watched history's own order: newest first.
  for (const w of watched) {
    if (w.type !== "movie") continue;
    const key = titleKey(w.id, w.type);
    seen.add(key);
    const rating = ratings[key];
    rows.push({
      tmdbID: w.id,
      Title: w.title,
      Year: yearOf(w.releaseYear),
      // The watch's day in the zone it was logged in (the device's when blank).
      WatchedDate: isoDateInTz(w.watchedAt, w.watchedTz) ?? "",
      Rating10: toRating10(rating?.userRating),
      Review: rating?.review ?? "",
    });
  }
  const ratedOnly = Object.entries(ratings)
    .filter(([key, r]) => r.type === "movie" && !seen.has(key))
    .map(([, r]) => r)
    .sort((a, b) => b.ratedAt.localeCompare(a.ratedAt));
  for (const r of ratedOnly) {
    rows.push({ tmdbID: r.id, Title: r.title, Year: "", WatchedDate: "", Rating10: toRating10(r.userRating), Review: r.review ?? "" });
  }
  return rows;
}

/** How the Letterboxd file is written: no BOM, no formula guard. */
export const LETTERBOXD_CSV = { bom: false, formulaGuard: false } as const;

export function downloadLetterboxd(watched: WatchedEntry[], ratings: RatingsMap): void {
  // No byte order mark: a web importer may read it as part of `tmdbID`.
  downloadCSV(letterboxdRows(watched, ratings), "letterboxd.csv", LETTERBOXD_CSV);
}
