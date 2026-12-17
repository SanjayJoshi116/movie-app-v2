import {
  bulkAddListItems, SessionEndedError, type BulkImportEntry, type BulkImportResult, type SessionGuard,
} from "../api/userApi";
import type { LibraryTitle, UserList } from "../types";
import { orderForImport } from "./listImport";
import { notAddedParts } from "./importSummary";
import { arrayOr, isRecord } from "./appended";
import { isReleased } from "./formatDate";
import { mediaLabel } from "./mediaLabel";

/** Items per list (`library_limits.LIMITS["list_items"]` on the server). */
export const LIST_ITEM_LIMIT = 2_000;

/** One title a list tool adds, in the order the user sees it. */
export type ListToolTitle = LibraryTitle & {
  /** Only Duplicate sends these, so the copy keeps the source's order and dates. */
  addedAt?: string;
  /** item-notes: a list item's note, sent by Duplicate and Merge only. */
  note?: string;
};

/**
 * Add titles to a list so it shows them in the order given; every bulk add to a
 * list goes through here. A ranked list (ranked-lists) ranks titles in the
 * order they arrive, so they go as given and stop at the first failed request:
 * later ones would take the missing ones' ranks. Any other list reads newest first.
 */
export function addTitlesInOrder(
  listId: number, titles: BulkImportEntry[], { ranked = false, guard }: { ranked?: boolean; guard: SessionGuard },
): Promise<BulkImportResult> {
  return ranked
    ? bulkAddListItems(listId, titles, { guard, inOrder: true })
    : bulkAddListItems(listId, orderForImport(titles, (t) => t.addedAt ?? undefined), { guard });
}

export interface SaveTitlesOptions {
  /** The list to add to (Merge), or how to create one (every other tool). */
  target: Pick<UserList, "id" | "name" | "ranked"> | { create: () => Promise<UserList | undefined> };
  titles: ListToolTitle[];
  /** Duplicate: keep each title's `addedAt`. Otherwise the titles are added now. */
  keepDates?: boolean;
  /** Duplicate and Merge (item-notes): copy each list item's note. Never a
   *  watchlist entry's: its note describes the watchlist entry, not a list. */
  keepNotes?: boolean;
  guard: SessionGuard;
}

export interface SaveTitlesResult {
  list: { id: number; name: string };
  result: BulkImportResult;
}

/**
 * The one path every list tool writes through (list-tools): create the list (or
 * take the merge target), then add the titles with `addTitlesInOrder`, one
 * request per 500 titles, never one POST per title.
 *
 * A failed create (the 200-list limit, a network error) throws and adds
 * nothing. A refused chunk after the create doesn't throw: it's counted in
 * `result.failed`, and the created list is kept. A session that ends mid-run
 * throws `SessionEndedError` before the next write.
 */
export async function saveTitlesAsList({
  target, titles, keepDates = false, keepNotes = false, guard,
}: SaveTitlesOptions): Promise<SaveTitlesResult> {
  guard.check();
  let list: Pick<UserList, "id" | "name" | "ranked">;
  if ("create" in target) {
    const created = await target.create();
    guard.check();
    // createList drops its answer when the session ended meanwhile.
    if (!created) throw new SessionEndedError();
    list = created;
  } else {
    list = target;
  }

  const entries: BulkImportEntry[] = titles.map((t) => ({
    mediaId: t.id,
    mediaType: t.type,
    title: t.title,
    posterPath: t.posterPath,
    voteAverage: t.voteAverage,
    ...(keepDates && t.addedAt ? { addedAt: t.addedAt } : {}),
    // Merge: a title the target already has keeps its own note (bulk is create-only).
    ...(keepNotes && t.note ? { note: t.note } : {}),
  }));
  const result = await addTitlesInOrder(list.id, entries, { ranked: list.ranked, guard });
  guard.check();
  return { list: { id: list.id, name: list.name }, result };
}

/** Every title the tool sent is in the list now: added, or already there. */
export const allTitlesIn = (result: BulkImportResult, sent: number) => result.added + result.skipped === sent;

/**
 * The message ending a list tool's run: how many were added, already there
 * and over the limit. An error when titles didn't make it in, naming the list
 * (which is kept), else success.
 */
export function listToolSummary(listName: string, result: BulkImportResult): { kind: "success" | "error"; text: string } {
  const parts = [`${result.added} added`];
  if (result.skipped > 0) parts.push(`${result.skipped} already in the list`);
  parts.push(...notAddedParts({ ignored: result.ignored, overLimit: 0 }));
  if (result.overLimit > 0) {
    parts.push(`${result.overLimit} didn't fit the ${LIST_ITEM_LIMIT.toLocaleString("en-US")}-title limit`);
  }
  if (result.failed > 0) {
    return {
      kind: "error",
      text: `"${listName}" was saved, but ${result.failed} title${result.failed === 1 ? " wasn't" : "s weren't"} added (${parts.join(", ")}).`,
    };
  }
  const kind = result.overLimit > 0 || result.ignored > 0 ? "error" : "success";
  return { kind, text: `"${listName}": ${parts.join(", ")}.` };
}

export interface CollectionPart {
  title: ListToolTitle;
  /** TMDB's `release_date`, "" when unknown. */
  releaseDate: string;
}

/**
 * A TMDB collection's parts, oldest first, undated last (collection-pages).
 * Only entries with an integer id are kept; a blank title shows through
 * `mediaLabel`; a bad score is 0. The collection page and the list tool both
 * read parts through here, so they agree on order and validity.
 */
export function collectionParts(parts: unknown): CollectionPart[] {
  return arrayOr<unknown>(parts)
    .filter(isRecord)
    .filter((p): p is Record<string, unknown> & { id: number } => Number.isInteger(p.id) && (p.id as number) > 0)
    .map((p) => ({
      releaseDate: typeof p.release_date === "string" ? p.release_date : "",
      title: {
        id: p.id,
        type: "movie" as const,
        title: mediaLabel(typeof p.title === "string" ? p.title : "", p.id),
        posterPath: typeof p.poster_path === "string" && p.poster_path ? p.poster_path : null,
        voteAverage: typeof p.vote_average === "number" && Number.isFinite(p.vote_average)
          && p.vote_average >= 0 && p.vote_average <= 10 ? p.vote_average : 0,
      },
    }))
    .sort((a, b) => (a.releaseDate && b.releaseDate
      ? a.releaseDate.localeCompare(b.releaseDate)
      : a.releaseDate ? -1 : b.releaseDate ? 1 : 0));
}

/** A part not out yet on the device's `today` (yyyy-mm-dd): dated later, or undated. */
export const isUpcomingPart = (part: CollectionPart, today: string) => !isReleased(part.releaseDate, today);
