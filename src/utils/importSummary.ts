import type { BulkImportResult } from "../api/userApi";
import { missingPostersNote } from "./importPosters";

// How an import result says a collection reached its library limit.
const FULL = {
  watched: "watched history is full",
  watchlist: "watchlist is full",
  ratings: "ratings are full",
  list: "list is full",
  followed: "follow limit reached",
  followed_companies: "studio follow limit reached",
  streaming_services: "service limit reached",
  episode_progress: "episode progress is full",
  abandoned: "Didn't finish shelf is full",
  muted: "hidden-titles limit reached",
  dismissed: "For You hidden-titles limit reached",
  rewatches: "rewatch limit reached",
  hidden_people: "hidden-suggestions limit reached",
} as const;

/** A collection with a library limit (`library_limits.LIMITS` on the server). */
export type LimitedCollection = keyof typeof FULL;

/** The watchlist's pin limit (`LIMITS["watchlist_pins"]` on the server). */
export const PIN_LIMIT = 50;

/**
 * Result-message parts for entries an import sent but the server neither added
 * nor found already present: rows without a TMDB id, and rows past
 * `collection`'s library limit, and rewatches of titles that aren't watched. Also watchlist titles added without their pin
 * because the pin limit was reached, and entries whose request failed
 * (`bulkImport` counts those instead of throwing). Empty when there are none.
 */
export function notAddedParts(
  { ignored, overLimit, notAllowed = 0, pinsDropped = 0, failed = 0 }:
    Pick<BulkImportResult, "ignored" | "overLimit" | "notAllowed" | "pinsDropped"> & { failed?: number },
  collection?: LimitedCollection,
): string[] {
  const parts: string[] = [];
  if (ignored > 0) parts.push(`${ignored} without a TMDB id`);
  if (overLimit > 0 && collection) parts.push(`${overLimit} not added: ${FULL[collection]}`);
  if (notAllowed > 0) parts.push(`${notAllowed} not added: not marked watched`);
  if (pinsDropped > 0) {
    parts.push(`${pinsDropped} ${pinsDropped === 1 ? "pin" : "pins"} not restored: at most ${PIN_LIMIT} titles can be pinned`);
  }
  if (failed > 0) parts.push(`${failed} failed`);
  return parts;
}

/**
 * The toast ending a one-collection CSV import: an error (the dialog stays
 * open) when rows failed or hit the limit, info when some titles ended up
 * without a poster, else success. `already` names the skipped rows ("already
 * watched").
 */
export function importResultToast(
  result: BulkImportResult,
  { already, collection, missing }: { already: string; collection: LimitedCollection; missing: number },
): { kind: "error" | "info" | "success"; text: string } {
  const summary = [`${result.added} added`, `${result.skipped} ${already}`, ...notAddedParts(result, collection)].join(", ");
  const kind = result.failed > 0 || result.overLimit > 0 ? "error" : missing > 0 ? "info" : "success";
  const lead = kind === "error" ? "Import finished" : "Import complete";
  return { kind, text: `${lead}: ${summary}.${missingPostersNote(missing)}` };
}

/** One collection's line of the result: "Ratings: 40 added, 2 already rated". */
export function resultLine(
  label: string,
  result: BulkImportResult,
  already: string,
  collection: LimitedCollection,
): string {
  const parts = [`${result.added} added`, `${result.skipped} ${already}`, ...notAddedParts(result, collection)];
  return `${label}: ${parts.join(", ")}`;
}
