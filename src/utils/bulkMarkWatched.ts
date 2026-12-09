import { fetchMovieDetails, fetchTVDetails } from "../api/tmdb";
import type { BulkImportEntry } from "../api/userApi";
import type { LibraryTitle } from "../types";
import { deviceTimeZone } from "./formatDate";
import { pacedLookup } from "./pacedLookup";
import { prefillRuntime, type RuntimeSource } from "./watchRuntime";

export type BulkWatchTitle = LibraryTitle;

/**
 * Each title's watch runtime, by the single Mark as Watched dialog's rule
 * (`prefillRuntime`), looked up at the imports' paced rate through the same
 * appended detail requests the detail pages make (often shared or cached).
 * Undefined where the details couldn't be loaded or name no runtime.
 */
export async function lookupRuntimes(
  titles: BulkWatchTitle[],
  onProgress?: (done: number, total: number) => void,
  shouldStop?: () => boolean,
): Promise<(number | undefined)[]> {
  const { results } = await pacedLookup(
    titles,
    async (t) => {
      const { data } = await (t.type === "tv" ? fetchTVDetails(t.id) : fetchMovieDetails(t.id));
      return prefillRuntime(t.type, data as RuntimeSource) ?? null;
    },
    { onProgress, shouldStop },
  );
  return results.map((r) => r ?? undefined);
}

/** The watched bulk entries: watched now, in this device's zone, no platform. */
export function bulkWatchEntries(titles: BulkWatchTitle[], runtimes: (number | undefined)[], now = new Date()): BulkImportEntry[] {
  const watchedAt = now.toISOString();
  const watchedTz = deviceTimeZone();
  return titles.map((t, i) => ({
    mediaId: t.id,
    mediaType: t.type,
    title: t.title,
    posterPath: t.posterPath,
    voteAverage: t.voteAverage,
    watchedAt,
    ...(watchedTz ? { watchedTz } : {}),
    runtimeMinutes: runtimes[i] ?? null,
    platform: null,
  }));
}
