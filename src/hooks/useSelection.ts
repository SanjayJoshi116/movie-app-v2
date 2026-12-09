import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { titleKey } from "../utils/titleKey";

/**
 * Which cards of a page are selected (library-bulk-actions). `visibleKeys` is
 * the page's cards in display order (`titleKey`s): a new array identity (a
 * filter, sort or page change) clears the selection, which is the simplest
 * correct rule, so callers memoize it. Shift + toggle selects the range from
 * the last toggled card, in display order.
 */
export function useSelection(visibleKeys: string[]) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const anchor = useRef<string | null>(null);

  useEffect(() => {
    setSelected(new Set());
    anchor.current = null;
  }, [visibleKeys]);

  const toggle = useCallback((key: string, { shift = false }: { shift?: boolean } = {}) => {
    // The range is read from the anchor now, not inside the updater: React may
    // run the updater during the next render, after the anchor below moved.
    const from = anchor.current === null ? -1 : visibleKeys.indexOf(anchor.current);
    const to = visibleKeys.indexOf(key);
    const range = shift && from >= 0 && to >= 0
      ? visibleKeys.slice(Math.min(from, to), Math.max(from, to) + 1)
      : null;
    anchor.current = key;
    setSelected((prev) => {
      const next = new Set(prev);
      if (range) {
        for (const k of range) next.add(k);
      } else if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }, [visibleKeys]);

  const selectAll = useCallback(() => setSelected(new Set(visibleKeys)), [visibleKeys]);
  const clear = useCallback(() => {
    setSelected(new Set());
    anchor.current = null;
  }, []);

  return { selected, toggle, selectAll, clear, count: selected.size };
}

/**
 * A library page's select mode over the cards it shows (`pageItems`, in
 * display order). `resetKey` names the view (search, filters, sort, page):
 * a change clears the selection even when the same cards stay visible.
 */
export function useSelectMode<T extends { id: number; type: string }>(pageItems: T[], resetKey: string) {
  const [active, setActive] = useState(false);
  const joined = pageItems.map((i) => titleKey(i.id, i.type)).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const visibleKeys = useMemo(() => (joined ? joined.split("|") : []), [joined, resetKey]);
  const selection = useSelection(visibleKeys);
  const { clear } = selection;
  const selectedItems = useMemo(
    () => pageItems.filter((i) => selection.selected.has(titleKey(i.id, i.type))),
    [pageItems, selection.selected],
  );
  const start = useCallback(() => setActive(true), []);
  const done = useCallback(() => { setActive(false); clear(); }, [clear]);
  return { active, start, done, selection, selectedItems, isSelected: (i: T) => selection.selected.has(titleKey(i.id, i.type)) };
}
