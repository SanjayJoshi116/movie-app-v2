import { renderHook, act } from "@testing-library/react";
import { useLibraryFilters, titleAndNote } from "../useLibraryFilters";
import type { WatchlistEntry } from "../../types";

const makeItem = (overrides: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
  id: 1,
  type: "movie",
  title: "Movie",
  posterPath: null,
  voteAverage: 5,
  addedAt: "2024-01-01T00:00:00Z",
  ...overrides,
});

const ITEMS: WatchlistEntry[] = [
  makeItem({ id: 1, title: "Batman Begins", type: "movie", voteAverage: 8, addedAt: "2024-01-01T00:00:00Z" }),
  makeItem({ id: 2, title: "The Wire", type: "tv", voteAverage: 9, addedAt: "2024-03-01T00:00:00Z" }),
  makeItem({ id: 3, title: "Batman Returns", type: "movie", voteAverage: 6, addedAt: "2024-02-01T00:00:00Z" }),
];

const SORT_FNS = {
  "added-desc": (a: WatchlistEntry, b: WatchlistEntry) => b.addedAt.localeCompare(a.addedAt),
  "title-asc": (a: WatchlistEntry, b: WatchlistEntry) => a.title.localeCompare(b.title),
  "rating-desc": (a: WatchlistEntry, b: WatchlistEntry) => b.voteAverage - a.voteAverage,
};

beforeEach(() => {
  sessionStorage.clear();
});

describe("useLibraryFilters", () => {
  it("returns all items sorted by default when untouched", () => {
    const { result } = renderHook(() =>
      useLibraryFilters({ keyPrefix: "test", items: ITEMS, sortFns: SORT_FNS, defaultSort: "added-desc" })
    );

    expect(result.current.isDefault).toBe(true);
    expect(result.current.filtered.map((i) => i.id)).toEqual([2, 3, 1]); // added-desc
  });

  it("filters by search substring, case-insensitive", () => {
    const { result } = renderHook(() =>
      useLibraryFilters({ keyPrefix: "test", items: ITEMS, sortFns: SORT_FNS, defaultSort: "added-desc" })
    );

    act(() => result.current.setSearch("batman"));

    expect(result.current.filtered.map((i) => i.id).sort()).toEqual([1, 3]);
    expect(result.current.isDefault).toBe(false);
  });

  it("ignores leading/trailing whitespace in the search", () => {
    const { result } = renderHook(() =>
      useLibraryFilters({ keyPrefix: "test", items: ITEMS, sortFns: SORT_FNS, defaultSort: "added-desc" })
    );

    act(() => result.current.setSearch("  batman "));

    expect(result.current.filtered.map((i) => i.id).sort()).toEqual([1, 3]);
  });

  it("ignores accents in titles and the query (accent-insensitive-search)", () => {
    const items = [
      makeItem({ id: 7, title: "Amélie" }),
      makeItem({ id: 8, title: "Søstrene" }),
      makeItem({ id: 9, title: "Amelia" }),
    ];
    const { result } = renderHook(() =>
      useLibraryFilters({ keyPrefix: "test", items, sortFns: SORT_FNS, defaultSort: "added-desc" })
    );

    act(() => result.current.setSearch("amelie"));
    expect(result.current.filtered.map((i) => i.id)).toEqual([7]);
    act(() => result.current.setSearch("sostrene"));
    expect(result.current.filtered.map((i) => i.id)).toEqual([8]);
    act(() => result.current.setSearch("Amélie"));
    expect(result.current.filtered.map((i) => i.id)).toEqual([7]);
  });

  it("filters by type", () => {
    // Type filtering needs a getType accessor; without one it's a deliberate no-op.
    const { result } = renderHook(() =>
      useLibraryFilters({
        keyPrefix: "test",
        items: ITEMS,
        sortFns: SORT_FNS,
        defaultSort: "added-desc",
        getType: (i) => i.type,
      })
    );

    act(() => result.current.setTypeFilter("tv"));

    expect(result.current.filtered.map((i) => i.id)).toEqual([2]);
  });

  it("applies the selected sort", () => {
    const { result } = renderHook(() =>
      useLibraryFilters({ keyPrefix: "test", items: ITEMS, sortFns: SORT_FNS, defaultSort: "added-desc" })
    );

    act(() => result.current.setSortKey("title-asc"));
    expect(result.current.filtered.map((i) => i.title)).toEqual(["Batman Begins", "Batman Returns", "The Wire"]);

    act(() => result.current.setSortKey("rating-desc"));
    expect(result.current.filtered.map((i) => i.id)).toEqual([2, 1, 3]);
  });

  it("applies an extraFilter predicate on top of type/search", () => {
    const { result } = renderHook(() =>
      useLibraryFilters({
        keyPrefix: "test",
        items: ITEMS,
        sortFns: SORT_FNS,
        defaultSort: "added-desc",
        extraFilter: (i) => i.voteAverage >= 8,
      })
    );

    expect(result.current.filtered.map((i) => i.id).sort()).toEqual([1, 2]);
  });

  it("resetFilters clears search/sort/type back to defaults", () => {
    const { result } = renderHook(() =>
      useLibraryFilters({ keyPrefix: "test", items: ITEMS, sortFns: SORT_FNS, defaultSort: "added-desc" })
    );

    act(() => {
      result.current.setSearch("batman");
      result.current.setSortKey("title-asc");
      result.current.setTypeFilter("movie");
    });
    expect(result.current.isDefault).toBe(false);

    act(() => result.current.resetFilters());

    expect(result.current.isDefault).toBe(true);
    expect(result.current.search).toBe("");
    expect(result.current.sortKey).toBe("added-desc");
    expect(result.current.typeFilter).toBe("all");
  });

  it("persists search/sort/type to sessionStorage under keyPrefix, restored on remount", () => {
    const { result, unmount } = renderHook(() =>
      useLibraryFilters({ keyPrefix: "mykey", items: ITEMS, sortFns: SORT_FNS, defaultSort: "added-desc" })
    );

    act(() => result.current.setSearch("wire"));
    unmount();

    expect(sessionStorage.getItem("mykey_search")).toBe("wire");

    const { result: result2 } = renderHook(() =>
      useLibraryFilters({ keyPrefix: "mykey", items: ITEMS, sortFns: SORT_FNS, defaultSort: "added-desc" })
    );
    expect(result2.current.search).toBe("wire");
  });

  // library-filters: "Restored filter choices are validated".
  it("falls back to the defaults for saved values the controls don't offer", () => {
    sessionStorage.setItem("mykey_sort", "nope-desc");
    sessionStorage.setItem("mykey_type_filter", "anime");
    const { result } = renderHook(() =>
      useLibraryFilters({ keyPrefix: "mykey", items: ITEMS, sortFns: SORT_FNS, defaultSort: "added-desc" })
    );
    expect(result.current.sortKey).toBe("added-desc");
    expect(result.current.typeFilter).toBe("all");
    expect(result.current.filtered).toHaveLength(3);
  });

  it("keeps saved values the controls offer", () => {
    sessionStorage.setItem("mykey_sort", "title-asc");
    sessionStorage.setItem("mykey_type_filter", "tv");
    const { result } = renderHook(() =>
      useLibraryFilters({ keyPrefix: "mykey", items: ITEMS, sortFns: SORT_FNS, defaultSort: "added-desc" })
    );
    expect(result.current.sortKey).toBe("title-asc");
    expect(result.current.typeFilter).toBe("tv");
  });

  // ranked-lists: a list's default sort changes when it is ranked.
  it("follows a changing default until a sort is picked, and drops one no longer offered", () => {
    const withRank = { ...SORT_FNS, rank: (a: WatchlistEntry, b: WatchlistEntry) => a.id - b.id };
    const { result, rerender } = renderHook(
      ({ ranked }: { ranked: boolean }) => useLibraryFilters({
        keyPrefix: "mykey", items: ITEMS, sortFns: ranked ? withRank : SORT_FNS, defaultSort: ranked ? "rank" : "added-desc",
      }),
      { initialProps: { ranked: false } },
    );
    expect(result.current.sortKey).toBe("added-desc");
    rerender({ ranked: true });
    expect([result.current.sortKey, result.current.isDefault]).toEqual(["rank", true]);
    act(() => result.current.setSortKey("title-asc"));
    expect(sessionStorage.getItem("mykey_sort")).toBe("title-asc");
    act(() => result.current.resetFilters());
    expect(result.current.sortKey).toBe("rank");
    rerender({ ranked: false });
    act(() => result.current.setSortKey("rank"));
    expect(result.current.sortKey).toBe("added-desc");
  });

  // ratings-page: a page can search more than the title.
  it("searches what getSearchText gives, the title by default", () => {
    sessionStorage.setItem("mykey_search", "diner scene");
    const notes: Record<string, string> = { "The Wire": "the diner scene", "Heat": "" };
    const getSearchText = (i: (typeof ITEMS)[number]) => [i.title, notes[i.title] ?? ""];
    const { result } = renderHook(() =>
      useLibraryFilters({ keyPrefix: "mykey", items: ITEMS, sortFns: SORT_FNS, defaultSort: "added-desc", getSearchText })
    );
    expect(result.current.filtered.map((i) => i.title)).toEqual(["The Wire"]);

    const { result: byTitle } = renderHook(() =>
      useLibraryFilters({ keyPrefix: "mykey", items: ITEMS, sortFns: SORT_FNS, defaultSort: "added-desc" })
    );
    expect(byTitle.current.filtered).toHaveLength(0);
  });

  // item-notes: Watchlist and list pages match the note too.
  it("matches a title's note through titleAndNote", () => {
    expect(titleAndNote({ title: "Heat", note: "watch with dad" })).toEqual(["Heat", "watch with dad"]);
    expect(titleAndNote({ title: "Heat", note: "" })).toEqual(["Heat"]);
    expect(titleAndNote({ title: "Heat" })).toEqual(["Heat"]);
  });
});
