import userApi from "../api/userApi";
import type { BulkImportResponseDTO } from "../types/domain";
import type { BulkImportEntry } from "../api/userApi";

/** Undo found no room: the collection filled up since the removal. */
export class LibraryFullError extends Error {
  constructor() {
    super("The collection reached its limit.");
    this.name = "LibraryFullError";
  }
}

export interface RestoredRow {
  /** The new row's server id, or null when the title was already back. */
  id: number | null;
  /** Watchlist only: the entry came back without its pin (50 others are pinned). */
  pinDropped: boolean;
}

/**
 * Puts one removed entry back through its bulk endpoint (undo-removals): the
 * only write that takes every field the user had, and create-only, so it can't
 * overwrite an entry added again meanwhile. Not `bulkImport()`, which counts a
 * refused request instead of throwing its error.
 */
export async function restoreEntry(kind: "watched" | "watchlist", entry: BulkImportEntry): Promise<RestoredRow> {
  const { data } = await userApi.post<BulkImportResponseDTO>(`/${kind}/bulk/`, { entries: [entry] });
  if (data.overLimit > 0) throw new LibraryFullError();
  return { id: data.id ?? null, pinDropped: (data.pinsDropped ?? 0) > 0 };
}
