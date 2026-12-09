import JSZip from "jszip";
import { buildBackupZip, readBackupZip } from "../backup";
import { parseBackupCSV } from "../csvParse";
import { notAddedParts } from "../importSummary";
import { addBulkResult, emptyBulkResult } from "../../api/userApi";
import type { WatchlistEntry } from "../../types";

// watchlist-pins: pins survive a backup round trip; older files import unpinned.

const entry = (id: number, pinnedAt: string | null): WatchlistEntry => ({
  id, type: "movie", title: `T${id}`, posterPath: "/p.jpg", voteAverage: 7, addedAt: "2024-01-01T00:00:00Z", pinnedAt,
});

it("restores each pin time from the backup's watchlist.csv", async () => {
  const pins = ["2024-03-04T10:00:00.000Z", "2024-03-02T10:00:00.000Z"];
  const zip = buildBackupZip([entry(1, pins[0]!), entry(2, null), entry(3, pins[1]!)], [], [], []);
  const data = await readBackupZip(await JSZip.loadAsync(await zip.generateAsync({ type: "uint8array" })));
  expect(data.watchlist.map((r) => [r.mediaId, r.pinnedAt])).toEqual([[1, pins[0]], [2, undefined], [3, pins[1]]]);
});

it("reads an older file without the column as unpinned", () => {
  const rows = parseBackupCSV("tmdb_id,title,type,vote_average,added_at,poster_path\n1,A,movie,7,,\n");
  expect(rows[0]!.pinnedAt).toBeUndefined();
});

it("drops a pin time that isn't a real moment or lies in the future, for that row only", () => {
  const future = new Date(Date.now() + 3600_000).toISOString();
  const rows = parseBackupCSV(
    `tmdb_id,title,pinned_at\n1,A,2024-02-30T10:00:00Z\n2,B,${future}\n3,C,2024-02-03T10:00:00Z\n`,
  );
  expect(rows.map((r) => r.pinnedAt)).toEqual([undefined, undefined, "2024-02-03T10:00:00Z"]);
});

it("says how many pins weren't restored", () => {
  const total = emptyBulkResult();
  addBulkResult(total, { added: 5, skipped: 0, ignored: 0, overLimit: 0, pinsDropped: 2 });
  addBulkResult(total, { added: 1, skipped: 0, ignored: 0, overLimit: 0, pinsDropped: 1 });
  expect(notAddedParts(total, "watchlist")).toEqual(["3 pins not restored: at most 50 titles can be pinned"]);
  expect(notAddedParts({ ignored: 0, overLimit: 0 }, "watchlist")).toEqual([]);
});
