import { useState, useEffect, useMemo, useCallback } from "react";
import type { MediaType } from "../types";
import { pickKey } from "../utils/queryParams";
import { matchesQuery } from "../utils/foldText";

const TYPE_FILTERS = ["all", "movie", "tv"] as const;
export type LibraryTypeFilter = (typeof TYPE_FILTERS)[number];

interface Options<T> {
  keyPrefix: string;
  items: T[];
  sortFns: Record<string, (a: T, b: T) => number>;
  defaultSort: string;
  /** Page-specific extra predicate (e.g. Watchlist's watched-status filter) applied on top of type/search. */
  extraFilter?: (item: T) => boolean;
  /** Defaults to reading `.title` — override for items whose display/search field is named differently (e.g. List.name). */
  getTitle?: (item: T) => string;
  /** What the search matches against; defaults to the title. Several fields
   *  match separately, so each keeps its own fold cache entry (the Ratings
   *  page: title and review). Must be stable. */
  getSearchText?: (item: T) => string | readonly string[];
  /**
   * Omit entirely for items with no movie/tv distinction (e.g. List, Person) — the type filter then becomes a no-op.
   * A page that renders the type select must pass it (`mediaTypeOf` for items with a `.type`), or the select
   * does nothing.
   */
  getType?: (item: T) => MediaType;
}

/** Stable `getType` for library items that carry their media type as `.type`. */
export const mediaTypeOf = (item: { type: MediaType }): MediaType => item.type;

/** Stable `getSearchText` for watchlist entries and list items (item-notes): title and note match separately. */
export const titleAndNote = (item: { title: string; note?: string }): readonly string[] =>
  item.note ? [item.title, item.note] : [item.title];

/**
 * Shared search/sort/type-filter state + sessionStorage persistence + the
 * filter-then-sort pipeline duplicated across WatchlistPage/WatchedPage.
 * keyPrefix must match each page's existing sessionStorage keys so no one's
 * persisted filters reset on upgrade.
 */
export function useLibraryFilters<T>({
  keyPrefix, items, sortFns, defaultSort, extraFilter, getTitle, getSearchText, getType,
}: Options<T>) {
  const ssSearch = `${keyPrefix}_search`;
  const ssSort = `${keyPrefix}_sort`;
  const ssTypeFilter = `${keyPrefix}_type_filter`;

  const [search, setSearch] = useState(() => sessionStorage.getItem(ssSearch) ?? "");
  // Only a sort the user picked is held; without one the default applies, so a
  // page whose default changes (a list switched to ranked) follows it. A saved
  // value the controls don't offer (an older build's key, a hand edit, a rank
  // sort on a list no longer ranked) reads as the default too.
  const [pickedSort, setPickedSort] = useState<string | null>(() => sessionStorage.getItem(ssSort));
  const sortKey = pickKey(pickedSort, Object.keys(sortFns), defaultSort);
  const setSortKey = useCallback((key: string) => setPickedSort(key === defaultSort ? null : key), [defaultSort]);
  const [typeFilter, setTypeFilter] = useState<LibraryTypeFilter>(
    () => pickKey(sessionStorage.getItem(ssTypeFilter), TYPE_FILTERS, "all")
  );

  useEffect(() => { sessionStorage.setItem(ssSearch, search); }, [ssSearch, search]);
  useEffect(() => {
    if (pickedSort === null) sessionStorage.removeItem(ssSort);
    else sessionStorage.setItem(ssSort, pickedSort);
  }, [ssSort, pickedSort]);
  useEffect(() => { sessionStorage.setItem(ssTypeFilter, typeFilter); }, [ssTypeFilter, typeFilter]);

  const filtered = useMemo(() => {
    const resolveTitle = getTitle ?? ((i: T) => (i as unknown as { title: string }).title);
    const searchText = getSearchText ?? resolveTitle;
    let result = [...items];
    if (getType && typeFilter !== "all") {
      result = result.filter((i) => getType(i) === typeFilter);
    }
    if (extraFilter) {
      result = result.filter(extraFilter);
    }
    if (search.trim()) {
      // Accents and case ignored (accent-insensitive-search).
      result = result.filter((i) => {
        const text = searchText(i);
        return typeof text === "string" ? matchesQuery(text, search) : text.some((t) => matchesQuery(t, search));
      });
    }
    const sortFn = sortFns[sortKey] ?? sortFns[defaultSort];
    result.sort(sortFn);
    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, search, sortKey, typeFilter, extraFilter, getTitle, getSearchText, getType, sortFns, defaultSort]);

  const isDefault = search.trim() === "" && sortKey === defaultSort && typeFilter === "all";

  const resetFilters = useCallback(() => {
    setSearch("");
    setPickedSort(null);
    setTypeFilter("all");
  }, []);

  return { search, setSearch, sortKey, setSortKey, typeFilter, setTypeFilter, filtered, isDefault, resetFilters };
}
