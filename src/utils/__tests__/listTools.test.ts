import { bulkAddListItems, emptyBulkResult, SessionEndedError, type SessionGuard } from "../../api/userApi";
import { allTitlesIn, collectionParts, isUpcomingPart, listToolSummary, saveTitlesAsList, type ListToolTitle } from "../listTools";
import type { UserList } from "../../types";

jest.mock("../../api/userApi", () => {
  const actual = jest.requireActual("../../api/userApi");
  return { ...actual, bulkAddListItems: jest.fn() };
});

const mockBulk = bulkAddListItems as jest.Mock;

const titles: ListToolTitle[] = [1, 2, 3].map((n) => ({
  id: n, type: "movie", title: `T${n}`, posterPath: null, voteAverage: 5, addedAt: `2026-01-0${n}T00:00:00Z`,
}));

const created: UserList = { id: 9, name: "New", description: "", createdAt: "x", items: [] };

function guardFor(current = () => true): SessionGuard {
  return {
    isCurrent: current,
    check() { if (!current()) throw new SessionEndedError(); },
  };
}

beforeEach(() => {
  mockBulk.mockReset();
  mockBulk.mockResolvedValue({ ...emptyBulkResult(), added: 3 });
});

describe("saveTitlesAsList", () => {
  it("creates the list and adds undated titles in reverse, so the list shows them in order", async () => {
    const create = jest.fn().mockResolvedValue(created);
    const { list, result } = await saveTitlesAsList({ target: { create }, titles, guard: guardFor() });
    expect(list).toEqual({ id: 9, name: "New" });
    expect(result.added).toBe(3);
    const [listId, entries] = mockBulk.mock.calls[0];
    expect(listId).toBe(9);
    expect(entries.map((e: { mediaId: number }) => e.mediaId)).toEqual([3, 2, 1]);
    expect(entries[0]).not.toHaveProperty("addedAt");
  });

  it("sends a ranked list's titles as given, stopping at a failed request", async () => {
    await saveTitlesAsList({ target: { id: 4, name: "Top", ranked: true }, titles, guard: guardFor() });
    const [, entries, options] = mockBulk.mock.calls[0];
    expect(entries.map((e: { mediaId: number }) => e.mediaId)).toEqual([1, 2, 3]);
    expect(options).toMatchObject({ inOrder: true });
  });

  it("keeps the source's dates for a duplicate", async () => {
    await saveTitlesAsList({ target: { create: async () => created }, titles, keepDates: true, guard: guardFor() });
    const entries = mockBulk.mock.calls[0][1];
    expect(entries.map((e: { addedAt: string }) => e.addedAt)).toEqual(titles.map((t) => t.addedAt));
  });

  it("copies notes only when asked (item-notes: Duplicate and Merge)", async () => {
    const noted = titles.map((t, i) => ({ ...t, note: i === 0 ? "first" : "" }));
    await saveTitlesAsList({ target: { id: 4, name: "Old" }, titles: noted, keepNotes: true, guard: guardFor() });
    const kept = mockBulk.mock.calls[0][1] as { mediaId: number; note?: string }[];
    expect(kept.find((e) => e.mediaId === 1)?.note).toBe("first");
    expect(kept.find((e) => e.mediaId === 2)).not.toHaveProperty("note");
    await saveTitlesAsList({ target: { id: 4, name: "Old" }, titles: noted, guard: guardFor() });
    expect(mockBulk.mock.calls[1][1].every((e: object) => !("note" in e))).toBe(true);
  });

  it("adds to an existing target without creating one", async () => {
    await saveTitlesAsList({ target: { id: 4, name: "Old" }, titles, guard: guardFor() });
    expect(mockBulk.mock.calls[0][0]).toBe(4);
  });

  it("adds nothing when the create fails", async () => {
    const create = jest.fn().mockRejectedValue(new Error("limit"));
    await expect(saveTitlesAsList({ target: { create }, titles, guard: guardFor() })).rejects.toThrow("limit");
    expect(mockBulk).not.toHaveBeenCalled();
  });

  it("ends without writing when the session ends during the create", async () => {
    let current = true;
    const create = jest.fn(async () => { current = false; return created; });
    await expect(saveTitlesAsList({ target: { create }, titles, guard: guardFor(() => current) }))
      .rejects.toBeInstanceOf(SessionEndedError);
    expect(mockBulk).not.toHaveBeenCalled();
  });

  it("passes the guard to the bulk add", async () => {
    const guard = guardFor();
    await saveTitlesAsList({ target: { id: 4, name: "Old" }, titles, guard });
    expect(mockBulk.mock.calls[0][2]).toEqual({ guard });
  });
});

describe("listToolSummary", () => {
  it("reports added and already-there titles", () => {
    expect(listToolSummary("Faves", { ...emptyBulkResult(), added: 6, skipped: 4 }))
      .toEqual({ kind: "success", text: "\"Faves\": 6 added, 4 already in the list." });
  });

  it("names the limit for titles that didn't fit", () => {
    expect(listToolSummary("Big", { ...emptyBulkResult(), added: 2000, overLimit: 500 }))
      .toEqual({ kind: "error", text: "\"Big\": 2000 added, 500 didn't fit the 2,000-title limit." });
  });

  it("names the kept list when adding failed after the create", () => {
    const s = listToolSummary("New", { ...emptyBulkResult(), failed: 3 });
    expect(s.kind).toBe("error");
    expect(s.text).toContain("\"New\" was saved, but 3 titles weren't added");
  });
});

describe("allTitlesIn", () => {
  it("is true only when every sent title is added or already there", () => {
    expect(allTitlesIn({ ...emptyBulkResult(), added: 6, skipped: 4 }, 10)).toBe(true);
    expect(allTitlesIn({ ...emptyBulkResult(), added: 6, overLimit: 4 }, 10)).toBe(false);
  });
});

describe("collectionParts titles", () => {
  it("orders parts by release date, undated last, and drops bad entries", () => {
    const parts = [
      { id: 3, title: "Third", release_date: "2010-01-01", poster_path: "/3.jpg", vote_average: 7 },
      { id: 4, title: "Upcoming", release_date: "" },
      { id: 1, title: "First", release_date: "1999-05-01", vote_average: "bad" },
      { id: "x", title: "No id" },
      null,
      { id: 2, title: " ", release_date: "2003-01-01" },
    ];
    expect(collectionParts(parts).map((p) => p.title)).toEqual([
      { id: 1, type: "movie", title: "First", posterPath: null, voteAverage: 0 },
      { id: 2, type: "movie", title: "Untitled (#2)", posterPath: null, voteAverage: 0 },
      { id: 3, type: "movie", title: "Third", posterPath: "/3.jpg", voteAverage: 7 },
      { id: 4, type: "movie", title: "Upcoming", posterPath: null, voteAverage: 0 },
    ]);
  });

  it("is empty for a missing parts list", () => {
    expect(collectionParts(undefined)).toEqual([]);
  });
});

// collection-pages: the page reads parts with their dates, in the list tool's order.
describe("collectionParts", () => {
  const parts = [
    { id: 3, title: "Third", release_date: "", poster_path: null, vote_average: 7 },
    { id: 2, title: "Second", release_date: "2027-05-01", poster_path: null, vote_average: 0 },
    { id: 1, title: "First", release_date: "1999-03-31", poster_path: "/p.jpg", vote_average: 8.7 },
    { id: "x", title: "Bad" },
  ];

  it("keeps release dates in the list tool's order, undated last", () => {
    expect(collectionParts(parts).map((p) => [p.title.id, p.releaseDate])).toEqual([[1, "1999-03-31"], [2, "2027-05-01"], [3, ""]]);
  });

  it("counts a part dated after today, or undated, as upcoming", () => {
    const [first, second, third] = collectionParts(parts);
    expect(isUpcomingPart(first!, "2026-12-11")).toBe(false);
    expect(isUpcomingPart(second!, "2026-12-11")).toBe(true);
    expect(isUpcomingPart(third!, "2026-12-11")).toBe(true);
    expect(isUpcomingPart(second!, "2027-05-01")).toBe(false);
  });
});
