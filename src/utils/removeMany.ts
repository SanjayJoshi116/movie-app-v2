import { bulkRemove, sessionGuard, type BulkRemoveKind } from "../api/userApi";
import type { MediaType } from "../types";
import { titleKey } from "./titleKey";

export interface RemoveManyResult {
  /** Rows the server removed. */
  removed: number;
  /** Titles in requests that failed: they stay shown. */
  failed: number;
}

/**
 * The bulk remove behind every library hook's `removeMany`
 * (library-bulk-actions): one request per 500 titles, and each settled
 * chunk's titles handed to `applyRemoved` (as `titleKey`s) so the page drops
 * them while later chunks run. A failed chunk is counted and its titles kept.
 * Once the session ends, nothing more is sent or applied and
 * `SessionEndedError` propagates (callers stay silent on it).
 */
export async function removeManyTitles(
  kind: BulkRemoveKind,
  titles: { id: number; type: MediaType }[],
  applyRemoved: (keys: Set<string>) => void,
): Promise<RemoveManyResult> {
  const guard = sessionGuard();
  const result: RemoveManyResult = { removed: 0, failed: 0 };
  await bulkRemove(
    kind,
    titles.map((t) => ({ mediaId: t.id, mediaType: t.type })),
    ({ items, removed }) => {
      if (!guard.isCurrent()) return;
      if (removed === null) {
        result.failed += items.length;
        return;
      }
      result.removed += removed;
      applyRemoved(new Set(items.map((i) => titleKey(i.mediaId, i.mediaType))));
    },
    { guard },
  );
  guard.check();
  return result;
}

/**
 * The inflight action name of one bulk remove: the titles it removes, so only
 * a repeat of the same selection joins a pending one. A different selection
 * queues behind it and runs on its own.
 */
export function removeManyAction(titles: { id: number; type: MediaType }[]): string {
  return `remove-many:${titles.map((t) => titleKey(t.id, t.type)).sort().join(",")}`;
}
