import type { BackupContents } from "../backup";
import type { BackupRow } from "../csvParse";
import type { UserListDTO } from "../../types";
import {
  diffBackup, EMPTY_LIST_ROW, pairBackupLists, pickAll, pickedContents, pickedCount, restoredLists,
  type AccountSnapshot, type BackupDiff, type SectionKey,
} from "../backupDiff";

const row = (mediaId: number, extra: Partial<BackupRow> = {}): BackupRow => ({
  mediaId, title: `T${mediaId}`, type: "movie", voteAverage: 7, posterPath: `/p${mediaId}.jpg`, ...extra,
});

const contents = (extra: Partial<BackupContents> = {}): BackupContents => ({
  version: 3, watchlist: [], watched: [], ratings: [], didntFinish: [], lists: [], followed: [],
  episodeProgress: [], muted: [], dismissed: [], rewatches: [], hiddenPeople: [], followedStudios: [], services: [], ...extra,
});

const snapshot = (extra: Partial<AccountSnapshot> = {}): AccountSnapshot => ({
  watchlist: [], watched: [], ratings: [], didntFinish: [], lists: [], followed: [], episodeProgress: [],
  muted: [], dismissed: [], rewatches: [], hiddenPeople: [], followedStudios: [], services: [], ...extra,
});

const title = (mediaId: number, mediaType: "movie" | "tv" = "movie") => ({ mediaId, mediaType });

const list = (id: number, name: string, createdAt: string, items: number[] = []): UserListDTO => ({
  id, name, description: "", createdAt, ranked: false,
  items: items.map((m, i) => ({
    id: i + 1, mediaId: m, mediaType: "movie", title: `T${m}`, posterPath: null, voteAverage: 0, note: "", addedAt: createdAt, position: null,
  })),
});

const section = (diff: BackupDiff, key: SectionKey) => diff.sections.find((s) => s.key === key);

describe("diffBackup", () => {
  it("lists what the account lacks and counts what it added since", () => {
    const backup = contents({ watchlist: [row(1), row(2), row(3), row(4)] });
    const account = snapshot({ watchlist: [title(1), title(2), title(9), title(10), title(11)] });
    const s = section(diffBackup(backup, account), "watchlist")!;
    expect(s.missing.map((r) => r.mediaId)).toEqual([3, 4]);
    expect(s.missing[0]).toMatchObject({ id: "movie-3", label: "T3", posterPath: "/p3.jpg" });
    expect(s.addedSinceCount).toBe(3);
    expect(s.changed).toEqual([]);
  });

  it("matches on media type too", () => {
    const backup = contents({ watched: [row(5, { type: "tv" })] });
    const s = section(diffBackup(backup, snapshot({ watched: [title(5, "movie")] })), "watched")!;
    expect(s.missing.map((r) => r.id)).toEqual(["tv-5"]);
    expect(s.addedSinceCount).toBe(1);
  });

  it("shows a changed rating with both values and no restorable row", () => {
    const backup = contents({ ratings: [row(550, { userRating: 6 }), row(551, { userRating: 8 })] });
    const account = snapshot({ ratings: [{ ...title(550), userRating: 9, review: "" }] });
    const s = section(diffBackup(backup, account), "ratings")!;
    expect(s.changed).toEqual([{ id: "movie-550", label: "T550", backupValue: "6", accountValue: "9" }]);
    expect(s.missing.map((r) => r.mediaId)).toEqual([551]);
  });

  it("shows a changed review", () => {
    const backup = contents({ ratings: [row(1, { userRating: 7, review: "Loved it" })] });
    const account = snapshot({ ratings: [{ ...title(1), userRating: 7, review: "" }] });
    const [change] = section(diffBackup(backup, account), "ratings")!.changed;
    expect(change!.backupValue).toContain("Loved it");
    expect(change!.accountValue).toContain("no review");
  });

  it("leaves out rating rows without a rating", () => {
    const backup = contents({ ratings: [row(1)] });
    expect(section(diffBackup(backup, snapshot()), "ratings")).toBeUndefined();
  });

  it("shows changed episode progress", () => {
    const backup = contents({ episodeProgress: [{ showId: 7, season: 1, episode: 5 }, { showId: 8, season: 2, episode: 1 }] });
    const account = snapshot({ episodeProgress: [{ showId: 7, season: 2, episode: 3 }] });
    const s = section(diffBackup(backup, account), "episodeProgress")!;
    expect(s.changed).toEqual([{ id: "show:7", label: "Show #7", backupValue: "S1 E5", accountValue: "S2 E3" }]);
    expect(s.missing).toEqual([{ id: "show:8", label: "Show #8", detail: "S2 E1" }]);
  });

  it("compares follows, mutes and dismissals", () => {
    const backup = contents({
      followed: [{ personId: 1, name: "", profilePath: null }, { personId: 2, name: "Ann", profilePath: null }],
      muted: [{ mediaId: 3, mediaType: "tv", title: "M" }],
      dismissed: [{ mediaId: 4, mediaType: "movie", title: "" }],
    });
    const diff = diffBackup(backup, snapshot({ followed: [{ personId: 2 }], muted: [title(3, "tv")] }));
    expect(section(diff, "followed")!.missing).toEqual([{ id: "person:1", label: "Person 1" }]);
    expect(section(diff, "muted")!.missing).toEqual([]);
    expect(section(diff, "dismissed")!.missing[0]!.label).toBe("Untitled (#4)");
  });

  it("collapses duplicate keys in a backup section to the first", () => {
    const backup = contents({ ratings: [row(1, { userRating: 5 }), row(1, { userRating: 9 })] });
    const s = section(diffBackup(backup, snapshot()), "ratings")!;
    expect(s.missing).toHaveLength(1);
    expect(s.missing[0]!.detail).toBe("Rated 5");
  });

  it("shows no section for what an older backup doesn't carry", () => {
    const diff = diffBackup(contents({ watchlist: [row(1)] }), snapshot({ didntFinish: [title(2)] }));
    expect(diff.sections.map((s) => s.key)).toEqual(["watchlist"]);
  });

  it("doesn't offer shelf titles the server would skip as watched", () => {
    const backup = contents({ watched: [row(2)], didntFinish: [row(1), row(2), row(3)] });
    const s = section(diffBackup(backup, snapshot({ watched: [title(1)] })), "didntFinish")!;
    expect(s.missing.map((r) => r.mediaId)).toEqual([3]);
  });

  it("records the pairing the restore must use", () => {
    const backup = contents({ lists: [{ name: "Noir", description: "", entries: [row(1)] }, { name: "New", description: "", entries: [] }] });
    const diff = diffBackup(backup, snapshot({ lists: [list(10, "Noir", "2024-01-01T00:00:00Z")] }));
    expect(diff.listPairing).toEqual([10, undefined]);
  });

  it("shows a list deleted since as wholly missing, and an empty one as the list itself", () => {
    const backup = contents({
      lists: [
        { name: "Noir", description: "", entries: [row(1), row(2)] },
        { name: "Later", description: "", entries: [] },
      ],
    });
    const diff = diffBackup(backup, snapshot());
    expect(section(diff, "list:0")).toMatchObject({ title: "List: Noir", addedSinceCount: 0 });
    expect(section(diff, "list:0")!.missing.map((r) => r.mediaId)).toEqual([1, 2]);
    expect(section(diff, "list:1")!.missing).toEqual([{ id: EMPTY_LIST_ROW, label: "Later (empty list)" }]);
  });

  it("compares a list with the account list it pairs with", () => {
    const backup = contents({ lists: [{ name: "Noir", description: "", entries: [row(1), row(2)] }] });
    const diff = diffBackup(backup, snapshot({ lists: [list(10, "Noir", "2024-01-01T00:00:00Z", [1, 3])] }));
    expect(section(diff, "list:0")).toMatchObject({ addedSinceCount: 1 });
    expect(section(diff, "list:0")!.missing.map((r) => r.mediaId)).toEqual([2]);
  });
});

describe("pairBackupLists", () => {
  const existing = [
    { id: 1, name: "A", createdAt: "2024-01-01T00:00:00Z" },
    { id: 2, name: "A", createdAt: "2024-02-01T00:00:00Z" },
    { id: 3, name: "B", createdAt: "2024-01-01T00:00:00Z" },
  ];

  it("pairs by name, then creation time, each account list once", () => {
    const paired = pairBackupLists(
      [{ name: "A", createdAt: "2024-02-01T00:00:00.000Z" }, { name: "A", createdAt: "2023-01-01T00:00:00Z" },
        { name: "A", createdAt: "2022-01-01T00:00:00Z" }, { name: "C" }],
      existing,
    );
    expect(paired).toEqual([2, 1, undefined, undefined]);
  });

  it("gives undated backup lists the oldest unmatched list", () => {
    expect(pairBackupLists([{ name: "A" }, { name: "B" }], existing)).toEqual([1, 3]);
  });
});

describe("pickedContents", () => {
  const backup = contents({
    watchlist: [row(1, { addedAt: "2024-01-01T00:00:00Z" }), row(2), row(3)],
    ratings: [row(4, { userRating: 8 }), row(5, { userRating: 6 })],
    lists: [
      { name: "Noir", description: "", entries: [row(1), row(2)] },
      { name: "Later", description: "", entries: [] },
    ],
    followed: [{ personId: 9, name: "P", profilePath: null }],
  });

  it("with everything picked, keeps every row the account lacks and restores every list", () => {
    const diff = diffBackup(backup, snapshot());
    const picks = pickAll(diff);
    const picked = pickedContents(backup, picks);
    expect(picked).toEqual(backup);
    expect(restoredLists(picked, picks)).toEqual(new Set([0, 1]));
    expect(pickedCount(diff, picks)).toBe(9);
  });

  it("drops unpicked rows and rows the account has, keeping values", () => {
    const diff = diffBackup(backup, snapshot({ watchlist: [title(3)] }));
    const picks = pickAll(diff);
    picks.watchlist!.delete("movie-2");
    expect(pickedContents(backup, picks).watchlist).toEqual([backup.watchlist[0]]);
  });

  it("sends nothing for a section with none picked", () => {
    const diff = diffBackup(backup, snapshot());
    expect(pickedContents(backup, { ...pickAll(diff), ratings: new Set() }).ratings).toEqual([]);
  });

  it("restores an empty missing list only when picked", () => {
    const diff = diffBackup(backup, snapshot());
    const picks = { ...pickAll(diff), "list:1": new Set<string>() };
    expect(restoredLists(pickedContents(backup, picks), picks)).toEqual(new Set([0]));
  });

  it("keeps every list in place, so a restore pairs them as the comparison did", () => {
    const twins = contents({
      lists: [
        { name: "A", description: "", createdAt: "2024-01-01T00:00:00Z", entries: [row(1)] },
        { name: "A", description: "", createdAt: "2024-02-01T00:00:00Z", entries: [row(2)] },
      ],
    });
    const diff = diffBackup(twins, snapshot());
    const picks = { ...pickAll(diff), "list:0": new Set<string>() };
    const picked = pickedContents(twins, picks);
    expect(picked.lists.map((l) => [l.name, l.entries.length])).toEqual([["A", 0], ["A", 1]]);
    expect(restoredLists(picked, picks)).toEqual(new Set([1]));
  });
});
