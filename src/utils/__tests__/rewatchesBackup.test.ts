import JSZip from "jszip";
import { buildBackupZip, readBackupZip } from "../backup";
import { diffBackup, pickAll, pickedContents, type AccountSnapshot } from "../backupDiff";
import type { RewatchDTO } from "../../types/domain";
import type { WatchedEntry } from "../../types";

// rewatches: the backup carries later viewings in rewatches.csv.

const heat: WatchedEntry = {
  id: 949, type: "movie", title: "Heat", posterPath: null, voteAverage: 8, watchedAt: "2019-05-04T12:00:00Z", watchedTz: "",
};
const rewatch = (id: number, watchedAt: string, over: Partial<RewatchDTO> = {}): RewatchDTO => ({
  id, mediaId: 949, mediaType: "movie", watchedAt, watchedTz: "", runtimeMinutes: null, platform: null, ...over,
});
const rewatches = [
  rewatch(2, "2024-01-01T12:00:00.123456Z", { watchedTz: "Asia/Tokyo", runtimeMinutes: 170, platform: "Netflix" }),
  rewatch(1, "2022-01-01T12:00:00Z"),
];

const roundTrip = async (zip: JSZip) => readBackupZip(await JSZip.loadAsync(await zip.generateAsync({ type: "uint8array" })));
const backup = () => roundTrip(buildBackupZip([], [heat], [], [], undefined, { followed: [], episodeProgress: [], rewatches }));
const account = (over: Partial<AccountSnapshot> = {}): AccountSnapshot => ({
  watchlist: [], watched: [], ratings: [], didntFinish: [], lists: [], followed: [], episodeProgress: [],
  muted: [], dismissed: [], rewatches: [], hiddenPeople: [], followedStudios: [], services: [], ...over,
});

it("restores every viewing with its exact time, zone, runtime and platform", async () => {
  expect((await backup()).rewatches).toEqual([
    {
      mediaId: 949, mediaType: "movie", watchedAt: "2024-01-01T12:00:00.123456Z", watchedTz: "Asia/Tokyo",
      runtimeMinutes: 170, platform: "Netflix",
    },
    { mediaId: 949, mediaType: "movie", watchedAt: "2022-01-01T12:00:00Z" },
  ]);
});

it("reads a backup without the file as no rewatches", async () => {
  const zip = buildBackupZip([], [], [], []);
  zip.remove("rewatches.csv");
  expect((await roundTrip(zip)).rewatches).toEqual([]);
});

it("drops a row without a usable title or time, and only bad values elsewhere", async () => {
  const zip = buildBackupZip([], [], [], []);
  zip.file("rewatches.csv", [
    "tmdb_id,type,watched_at,watched_tz,runtime_minutes,platform",
    "x,movie,2024-01-01T12:00:00Z,,,", "949,book,2024-01-01T12:00:00Z,,,", "949,movie,,,,", "949,movie,2024-02-31,,,",
    "949,movie,2024-01-01T12:00:00Z,,-5,Cinema", "",
  ].join("\n"));
  expect((await roundTrip(zip)).rewatches).toEqual([
    { mediaId: 949, mediaType: "movie", watchedAt: "2024-01-01T12:00:00Z", platform: "Cinema" },
  ]);
});

it("offers only the viewings the account lacks, named after their title", async () => {
  const contents = await backup();
  const held = [{ mediaId: 949, mediaType: "movie" as const, watchedAt: "2022-01-01T12:00:00.000Z" }];
  const diff = diffBackup(contents, account({ rewatches: held }));
  const section = diff.sections.find((s) => s.key === "rewatches");
  expect(section?.missing.map((r) => [r.label, r.detail?.slice(0, 10)])).toEqual([["Heat", "01-01-2024"]]);
  expect(pickedContents(contents, pickAll(diff)).rewatches.map((r) => r.watchedAt)).toEqual(["2024-01-01T12:00:00.123456Z"]);
});

it("doesn't offer a rewatch whose title isn't watched in either", async () => {
  const contents = { ...(await backup()), watched: [] };
  expect(diffBackup(contents, account()).sections.find((s) => s.key === "rewatches")).toBeUndefined();
  const held = diffBackup(contents, account({ watched: [{ mediaId: 949, mediaType: "movie" }] }));
  expect(held.sections.find((s) => s.key === "rewatches")?.missing).toHaveLength(2);
});
