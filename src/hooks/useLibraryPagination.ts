import { useCallback, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { parseIntParam } from "../utils/queryParams";

export const PAGE_SIZES = [12, 24, 48, 96] as const;
export const DEFAULT_PAGE_SIZE = 48;

interface Options {
  /** True once the list the pages are cut from has settled (loaded, and any
   *  data a filter reads loaded too). Until then a deep-linked page isn't
   *  clamped against a list that's still empty. */
  ready: boolean;
  /** The page's own path, for the `from` a detail page goes back to. */
  basePath: string;
}

/**
 * `?page` / `?pageSize` pagination shared by the library pages (Watched,
 * Watchlist, Ratings; ratings-page). A hand-edited value falls back to the
 * default; once `ready`, a page past the end moves to the last non-empty one
 * (unmarking the last titles of the last page would leave it blank). Callers
 * reset to page 1 on every filter change through `resetPage`.
 */
export function useLibraryPagination<T>(items: T[], { ready, basePath }: Options) {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = parseIntParam(searchParams.get("page"), { fallback: 1, min: 1 });
  const pageSize = parseIntParam(searchParams.get("pageSize"), { fallback: DEFAULT_PAGE_SIZE, allowed: PAGE_SIZES });

  const setPageState = useCallback((p: number, ps: number) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (p === 1) next.delete("page"); else next.set("page", String(p));
      if (ps === DEFAULT_PAGE_SIZE) next.delete("pageSize"); else next.set("pageSize", String(ps));
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const lastPage = Math.max(1, Math.ceil(items.length / pageSize));
  useEffect(() => {
    if (ready && page > lastPage) setPageState(lastPage, pageSize);
  }, [ready, page, lastPage, pageSize, setPageState]);

  const resetPage = useCallback(() => setPageState(1, pageSize), [setPageState, pageSize]);

  /** The Pagination control's change: a new page size starts at page 1. */
  const changePage = useCallback((p: number, ps: number) => {
    setPageState(ps !== pageSize ? 1 : p, ps);
  }, [setPageState, pageSize]);

  const paginated = useMemo(() => items.slice((page - 1) * pageSize, page * pageSize), [items, page, pageSize]);

  /** This page's address with its pagination, for a detail page's Back. */
  const fromUrl = useMemo(() => {
    const p = new URLSearchParams();
    if (page > 1) p.set("page", String(page));
    if (pageSize !== DEFAULT_PAGE_SIZE) p.set("pageSize", String(pageSize));
    const qs = p.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  }, [basePath, page, pageSize]);

  return { page, pageSize, paginated, resetPage, changePage, fromUrl };
}
