import type { RewatchDTO } from "../types/domain";
import { titleKey } from "./titleKey";

/** Each title's rewatches, in the order given (rewatches). */
export function rewatchesByTitle(rewatches: readonly RewatchDTO[]): Map<string, RewatchDTO[]> {
  const byTitle = new Map<string, RewatchDTO[]>();
  for (const r of rewatches) {
    const key = titleKey(r.mediaId, r.mediaType);
    const rows = byTitle.get(key);
    if (rows) rows.push(r);
    else byTitle.set(key, [r]);
  }
  return byTitle;
}

/**
 * A title's viewings, newest first: the last one is its first watch. That is
 * the earliest by date, not always the stored watch: an older viewing can be
 * logged after the title was marked watched.
 */
export function viewingsNewestFirst<W extends { watchedAt: string }>(
  watch: W, rewatches: readonly RewatchDTO[],
): (W | RewatchDTO)[] {
  return [...rewatches, watch].sort((a, b) => Date.parse(b.watchedAt) - Date.parse(a.watchedAt));
}
